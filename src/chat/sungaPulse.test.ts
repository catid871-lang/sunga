import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  SungaPulseActivityZone,
  SungaPulseDotsGlyph,
  SungaPulseHeaderStatus,
  SungaPulseListPreview,
  SungaPulseWaveGlyph,
} from '../components/chat/SungaPulseIndicator';
import { WebChatConversationView } from '../components/main/WebChatConversationView';
import { WebConversationItem } from '../components/main/WebConversationItem';
import { WebMessageBubble } from '../components/main/WebMessageBubble';
import { DemoConversation } from '../data/sungaMockData';
import { MissionProvider } from '../missions/MissionContext';
import { SystemStateProvider } from '../systemStates';
import {
  SUNGA_PULSE_PREPARING_TTL_MS,
  SUNGA_PULSE_TYPING_TTL_MS,
  SungaPulseChannelLike,
  SungaPulseClientLike,
  SungaPulsePayload,
  SungaPulsePeerState,
  createSungaPulseController,
  createSungaPulseRegistry,
  getSungaPulseChannelName,
  parseSungaPulsePayload,
} from './sungaPulse';

const CONV_A = '11111111-1111-4111-8111-111111111111';
const CONV_B = '22222222-2222-4222-8222-222222222222';
const USER_A = '33333333-3333-4333-8333-333333333333';
const USER_B = '44444444-4444-4444-8444-444444444444';
const INTRUDER = '55555555-5555-4555-8555-555555555555';

interface BrokerSubscriber {
  topic: string;
  presenceKey: string;
  selfBroadcast: boolean;
  broadcastHandlers: Map<string, (msg: { payload?: unknown }) => void>;
  presenceHandlers: Map<
    string,
    (event: {
      key?: string;
      newPresences?: readonly Record<string, unknown>[];
      leftPresences?: readonly Record<string, unknown>[];
    }) => void
  >;
  statusCallback?: (status: string, err?: Error) => void;
  tracked?: SungaPulsePayload;
  connected: boolean;
}

/**
 * Broker Supabase Realtime in-memory reproduisant fidelement Broadcast + Presence
 * (isolation par topic, sync/leave sur déconnexion, self: false).
 */
function createInMemoryRealtimeBroker() {
  const rooms = new Map<string, Set<BrokerSubscriber>>();
  const allSentPayloads: SungaPulsePayload[] = [];

  const getRoomPresenceState = (topic: string): Record<string, readonly Record<string, unknown>[]> => {
    const subs = rooms.get(topic);
    const out: Record<string, Record<string, unknown>[]> = {};
    if (!subs) return out;
    subs.forEach((sub) => {
      if (sub.connected && sub.tracked) {
        if (!out[sub.presenceKey]) out[sub.presenceKey] = [];
        out[sub.presenceKey].push({ ...sub.tracked });
      }
    });
    return out;
  };

  const notifyPresenceSync = (topic: string) => {
    const subs = rooms.get(topic);
    if (!subs) return;
    subs.forEach((sub) => {
      if (!sub.connected) return;
      sub.presenceHandlers.get('sync')?.({});
    });
  };

  const createClient = (): SungaPulseClientLike => {
    const subByChannel = new Map<SungaPulseChannelLike, BrokerSubscriber>();

    return {
      channel(topic, opts) {
        const sub: BrokerSubscriber = {
          topic,
          presenceKey: opts?.config?.presence?.key ?? 'anon',
          selfBroadcast: opts?.config?.broadcast?.self === true,
          broadcastHandlers: new Map(),
          presenceHandlers: new Map(),
          connected: false,
        };

        const ch: SungaPulseChannelLike = {
          on(type, filter, cb) {
            if (type === 'broadcast') {
              sub.broadcastHandlers.set(filter.event, cb);
            } else {
              sub.presenceHandlers.set(filter.event, cb);
            }
            return ch;
          },
          subscribe(cb) {
            sub.statusCallback = cb;
            sub.connected = true;
            if (!rooms.has(topic)) rooms.set(topic, new Set());
            rooms.get(topic)!.add(sub);
            cb?.('SUBSCRIBED');
            notifyPresenceSync(topic);
            return ch;
          },
          send(args) {
            allSentPayloads.push(args.payload);
            const subs = rooms.get(topic);
            if (!subs || !sub.connected) return Promise.resolve('error');
            subs.forEach((target) => {
              if (!target.connected) return;
              if (!sub.selfBroadcast && target === sub) return;
              target.broadcastHandlers.get(args.event)?.({ payload: args.payload });
            });
            return Promise.resolve('ok');
          },
          track(payload) {
            sub.tracked = payload;
            notifyPresenceSync(topic);
            return Promise.resolve('ok');
          },
          untrack() {
            const prev = sub.tracked;
            sub.tracked = undefined;
            if (prev) {
              const subs = rooms.get(topic);
              subs?.forEach((target) => {
                if (!target.connected || target === sub) return;
                target.presenceHandlers.get('leave')?.({
                  key: sub.presenceKey,
                  leftPresences: [{ ...prev }],
                });
              });
            }
            notifyPresenceSync(topic);
            return Promise.resolve('ok');
          },
          presenceState() {
            return getRoomPresenceState(topic);
          },
        };

        subByChannel.set(ch, sub);
        return ch;
      },
      removeChannel(ch) {
        const sub = subByChannel.get(ch);
        if (!sub) return Promise.resolve('ok');
        const prev = sub.tracked;
        sub.connected = false;
        sub.tracked = undefined;
        const subs = rooms.get(sub.topic);
        if (subs) {
          subs.delete(sub);
          if (prev) {
            subs.forEach((target) => {
              if (!target.connected) return;
              target.presenceHandlers.get('leave')?.({
                key: sub.presenceKey,
                leftPresences: [{ ...prev }],
              });
            });
          }
          notifyPresenceSync(sub.topic);
        }
        subByChannel.delete(ch);
        return Promise.resolve('ok');
      },
    };
  };

  return {
    createClient,
    allSentPayloads,
    simulateDisconnect(topic: string, userId: string) {
      const subs = rooms.get(topic);
      if (!subs) return;
      subs.forEach((sub) => {
        if (sub.presenceKey !== userId) return;
        const prev = sub.tracked;
        sub.connected = false;
        sub.tracked = undefined;
        sub.statusCallback?.('CHANNEL_ERROR', new Error('Socket disconnected'));
        subs.forEach((target) => {
          if (!target.connected || target === sub) return;
          target.presenceHandlers.get('leave')?.({
            key: userId,
            leftPresences: prev ? [{ ...prev }] : [{ userId }],
          });
        });
      });
    },
    simulateReconnect(topic: string, userId: string) {
      const subs = rooms.get(topic);
      if (!subs) return;
      subs.forEach((sub) => {
        if (sub.presenceKey !== userId) return;
        sub.connected = true;
        sub.statusCallback?.('SUBSCRIBED');
        notifyPresenceSync(topic);
      });
    },
  };
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe('SUNGA Pulse — validation, isolation & multi-user Realtime', () => {
  it('validates conversation scope, member authorization, TTL expiry, and strips unknown/draft fields', () => {
    const nowMs = 1_700_000_000_000;

    // Mauvaise conversation
    assert.equal(
      parseSungaPulsePayload(
        { conversationId: CONV_B, userId: USER_B, activity: 'typing', updatedAt: nowMs, seq: 1 },
        { conversationId: CONV_A, localUserId: USER_A, allowedParticipantIds: [USER_B], nowMs },
      ),
      null,
    );

    // Auto-echo interdit
    assert.equal(
      parseSungaPulsePayload(
        { conversationId: CONV_A, userId: USER_A, activity: 'typing', updatedAt: nowMs, seq: 1 },
        { conversationId: CONV_A, localUserId: USER_A, allowedParticipantIds: [USER_B], nowMs },
      ),
      null,
    );

    // Utilisateur non autorisé (hors membres de la conversation)
    assert.equal(
      parseSungaPulsePayload(
        { conversationId: CONV_A, userId: INTRUDER, activity: 'typing', updatedAt: nowMs, seq: 1 },
        { conversationId: CONV_A, localUserId: USER_A, allowedParticipantIds: [USER_B], nowMs },
      ),
      null,
    );

    // État typing expiré
    assert.equal(
      parseSungaPulsePayload(
        {
          conversationId: CONV_A,
          userId: USER_B,
          activity: 'typing',
          updatedAt: nowMs - SUNGA_PULSE_TYPING_TTL_MS - 50,
          seq: 1,
        },
        { conversationId: CONV_A, localUserId: USER_A, allowedParticipantIds: [USER_B], nowMs },
      ),
      null,
    );

    // État preparing expiré
    assert.equal(
      parseSungaPulsePayload(
        {
          conversationId: CONV_A,
          userId: USER_B,
          activity: 'preparing',
          reason: 'attachment',
          updatedAt: nowMs - SUNGA_PULSE_PREPARING_TTL_MS - 50,
          seq: 1,
        },
        { conversationId: CONV_A, localUserId: USER_A, allowedParticipantIds: [USER_B], nowMs },
      ),
      null,
    );

    // Aucun contenu de brouillon ne ressort même si un client tiers en injectait
    const parsed = parseSungaPulsePayload(
      {
        conversationId: CONV_A,
        userId: USER_B,
        activity: 'preparing',
        reason: 'reply',
        draftText: 'SECRET DRAFT',
        updatedAt: nowMs - 200,
        seq: 4,
      },
      { conversationId: CONV_A, localUserId: USER_A, allowedParticipantIds: [USER_B], nowMs },
    );
    assert.deepEqual(parsed, {
      conversationId: CONV_A,
      userId: USER_B,
      activity: 'preparing',
      reason: 'reply',
      updatedAt: nowMs - 200,
      seq: 4,
    });
    assert.equal('draftText' in (parsed as object), false);
  });

  it('delivers distinct typing and preparing states between two users and clears on stop/send', async () => {
    const broker = createInMemoryRealtimeBroker();
    const seenByB: Array<SungaPulsePeerState | null> = [];
    const seenByA: Array<SungaPulsePeerState | null> = [];

    const ctrlA = createSungaPulseController({
      conversationId: CONV_A,
      localUserId: USER_A,
      allowedParticipantIds: [USER_B],
      isRemote: true,
      clientOverride: broker.createClient(),
      isConfiguredOverride: true,
      attachNetworkListeners: false,
      typingStopDelayMs: 60,
      onPeerStateChange: (s) => seenByA.push(s),
    });

    const ctrlB = createSungaPulseController({
      conversationId: CONV_A,
      localUserId: USER_B,
      allowedParticipantIds: [USER_A],
      isRemote: true,
      clientOverride: broker.createClient(),
      isConfiguredOverride: true,
      attachNetworkListeners: false,
      typingStopDelayMs: 60,
      onPeerStateChange: (s) => seenByB.push(s),
    });

    // 1. User A écrit -> User B voit « typing » (jamais « preparing » inventé)
    ctrlA.notifyTyping(true);
    assert.equal(seenByB.at(-1)?.activity, 'typing');
    assert.equal(seenByB.at(-1)?.userId, USER_A);
    assert.equal(seenByA.at(-1) ?? null, null);

    // 2. Arrêt automatique de saisie
    await wait(95);
    assert.equal(seenByB.at(-1), null);

    // 3. Action distincte : User A sélectionne un message en réponse / joint un fichier -> « preparing »
    ctrlA.notifyPreparing(true, 'reply');
    assert.equal(seenByB.at(-1)?.activity, 'preparing');
    assert.equal(seenByB.at(-1)?.reason, 'reply');

    // 4. User A saisit du texte pendant la réponse -> passe à « typing »
    ctrlA.notifyTyping(true);
    assert.equal(seenByB.at(-1)?.activity, 'typing');

    // 5. Envoi du message -> tout est effacé immédiatement chez User B
    ctrlA.notifyMessageSent();
    assert.equal(seenByB.at(-1), null);

    // Vérifie qu'aucun payload transmis ne contient de champ de brouillon
    for (const payload of broker.allSentPayloads) {
      assert.equal('draft' in payload, false);
      assert.equal('text' in payload, false);
      assert.equal('body' in payload, false);
    }

    ctrlA.dispose();
    ctrlB.dispose();
  });

  it('isolates simultaneous conversations and handles disconnect, reconnect, and offline/online transitions', () => {
    const broker = createInMemoryRealtimeBroker();
    const registry = createSungaPulseRegistry();

    const ctrlAConv1 = createSungaPulseController({
      conversationId: CONV_A,
      localUserId: USER_A,
      allowedParticipantIds: [USER_B],
      isRemote: true,
      clientOverride: broker.createClient(),
      isConfiguredOverride: true,
      attachNetworkListeners: false,
      onPeerStateChange: (s) => registry.setConversationState(CONV_A, s),
    });

    const ctrlBConv1 = createSungaPulseController({
      conversationId: CONV_A,
      localUserId: USER_B,
      allowedParticipantIds: [USER_A],
      isRemote: true,
      clientOverride: broker.createClient(),
      isConfiguredOverride: true,
      attachNetworkListeners: false,
      onPeerStateChange: (s) => registry.setConversationState(CONV_A, s),
    });

    const ctrlAConv2 = createSungaPulseController({
      conversationId: CONV_B,
      localUserId: USER_A,
      allowedParticipantIds: [USER_B],
      isRemote: true,
      clientOverride: broker.createClient(),
      isConfiguredOverride: true,
      attachNetworkListeners: false,
      onPeerStateChange: (s) => registry.setConversationState(CONV_B, s),
    });

    const ctrlBConv2 = createSungaPulseController({
      conversationId: CONV_B,
      localUserId: USER_B,
      allowedParticipantIds: [USER_A],
      isRemote: true,
      clientOverride: broker.createClient(),
      isConfiguredOverride: true,
      attachNetworkListeners: false,
      onPeerStateChange: (s) => registry.setConversationState(CONV_B, s),
    });

    // Activité simultanée et distincte dans 2 conversations
    ctrlAConv1.notifyTyping(true);
    assert.equal(registry.getConversationActivity(CONV_A), 'typing');
    assert.equal(registry.getConversationActivity(CONV_B), 'idle');

    ctrlBConv2.notifyPreparing(true, 'attachment');
    assert.equal(registry.getConversationActivity(CONV_A), 'typing');
    assert.equal(registry.getConversationActivity(CONV_B), 'preparing');

    // Déconnexion brutale de USER_A sur CONV_A -> disparition immédiate via Presence leave
    broker.simulateDisconnect(getSungaPulseChannelName(CONV_A), USER_A);
    assert.equal(registry.getConversationActivity(CONV_A), 'idle');
    assert.equal(registry.getConversationActivity(CONV_B), 'preparing');

    // Reconnexion de USER_A sur CONV_A -> resynchronisation automatique de son état réel
    broker.simulateReconnect(getSungaPulseChannelName(CONV_A), USER_A);
    assert.equal(registry.getConversationActivity(CONV_A), 'typing');

    // Perte de réseau côté USER_A sur CONV_B -> effacement des états distants périmés
    ctrlAConv2.setNetworkOnline(false);
    assert.equal(ctrlAConv2.getConnectionState(), 'offline');
    assert.equal(registry.getConversationActivity(CONV_B), 'idle');

    // Retour du réseau -> resynchronisation depuis Presence
    ctrlAConv2.setNetworkOnline(true);
    assert.equal(ctrlAConv2.getConnectionState(), 'connected');
    assert.equal(registry.getConversationActivity(CONV_B), 'preparing');

    ctrlAConv1.dispose();
    ctrlBConv1.dispose();
    ctrlAConv2.dispose();
    ctrlBConv2.dispose();
  });

  it('renders Pulse Dots, Pulse Wave, Pulse Arrival, and respects SUNGA identity in CSS', () => {
    const conv: DemoConversation = {
      id: CONV_A,
      participantName: 'Sarah K.',
      participantUserId: USER_B,
      initials: 'SK',
      participantRole: 'Électricienne',
      participantAccountType: 'provider',
      lastMessage: 'Je vérifie le devis',
      lastTime: '14:15',
      unreadCount: 0,
      isOnline: true,
      availabilityKnown: true,
      messages: [
        { id: 'm1', sender: 'them', text: 'Bonjour !', timestamp: '14:14' },
      ],
    };

    const dotsHtml = renderToStaticMarkup(React.createElement(SungaPulseDotsGlyph));
    assert.equal((dotsHtml.match(/sunga-pulse-particle-/g) ?? []).length, 3);

    const waveHtml = renderToStaticMarkup(React.createElement(SungaPulseWaveGlyph));
    assert.equal((waveHtml.match(/sunga-pulse-wave-bar-/g) ?? []).length, 5);

    const headerTyping = renderToStaticMarkup(
      React.createElement(SungaPulseHeaderStatus, { activity: 'typing' }),
    );
    assert.match(headerTyping, /écrit…/);
    assert.match(headerTyping, /#FF7A00/);

    const headerPreparing = renderToStaticMarkup(
      React.createElement(SungaPulseHeaderStatus, { activity: 'preparing' }),
    );
    assert.match(headerPreparing, /prépare une réponse…/);
    assert.match(headerPreparing, /sunga-pulse-wave/);

    const zonePreparing = renderToStaticMarkup(
      React.createElement(SungaPulseActivityZone, {
        activity: 'preparing',
        participantName: 'Sarah K.',
      }),
    );
    assert.match(zonePreparing, /data-testid="sunga-pulse-activity-zone"/);
    assert.match(zonePreparing, /data-pulse-activity="preparing"/);
    assert.match(zonePreparing, /prépare une réponse…/);
    assert.match(zonePreparing, /Manrope/);
    assert.match(zonePreparing, /Inter/);

    const rowPreparing = renderToStaticMarkup(
      React.createElement(SungaPulseListPreview, { activity: 'preparing' }),
    );
    assert.match(rowPreparing, /prépare une réponse…/);

    const convRow = renderToStaticMarkup(
      React.createElement(WebConversationItem, {
        conversation: conv,
        pulseActivity: 'typing',
        onSelect: () => undefined,
      }),
    );
    assert.match(convRow, /sunga-pulse-list-preview/);
    assert.match(convRow, /écrit…/);

    const bubbleHistory = renderToStaticMarkup(
      React.createElement(WebMessageBubble, {
        message: conv.messages[0],
        isNewlyArrived: false,
      }),
    );
    assert.doesNotMatch(bubbleHistory, /sunga-pulse-arrival/);

    const bubbleFresh = renderToStaticMarkup(
      React.createElement(WebMessageBubble, {
        message: conv.messages[0],
        isNewlyArrived: true,
      }),
    );
    assert.match(bubbleFresh, /sunga-pulse-arrival/);
    assert.match(bubbleFresh, /data-pulse-arrival="true"/);

    const chatHtml = renderToStaticMarkup(
      React.createElement(
        SystemStateProvider,
        null,
        React.createElement(
          MissionProvider,
          null,
          React.createElement(WebChatConversationView, {
            conversation: conv,
            peerPulseActivity: 'preparing',
            onBack: () => undefined,
            onSendMessage: () => undefined,
            onMarkAsRead: () => undefined,
            onToggleArchive: () => undefined,
            onToggleMute: () => undefined,
          }),
        ),
      ),
    );
    assert.match(chatHtml, /data-testid="sunga-pulse-header-status"/);
    assert.match(chatHtml, /data-testid="sunga-pulse-activity-zone"/);
    assert.match(chatHtml, /prépare une réponse…/);

    // Vérification CSS : #FF7A00, ease-in-out, 300–700ms, prefers-reduced-motion
    const css = fs.readFileSync(path.join(process.cwd(), 'src/index.css'), 'utf8');
    assert.match(css, /\.sunga-pulse-particle-a/);
    assert.match(css, /\.sunga-pulse-particle-b/);
    assert.match(css, /\.sunga-pulse-particle-c/);
    assert.match(css, /background-color:\s*#FF7A00/i);
    assert.match(css, /sungaPulseEnter\s+360ms\s+ease-in-out/);
    assert.match(css, /sungaPulseArrival\s+420ms\s+ease-in-out/);
    assert.match(css, /@media\s*\(prefers-reduced-motion:\s*reduce\)[\s\S]*\.sunga-pulse-particle/);
  });
});
