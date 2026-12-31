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
  SUNGA_PULSE_MAX_CLOCK_SKEW_MS,
  SUNGA_PULSE_MAX_PAYLOAD_BYTES,
  SUNGA_PULSE_MAX_SEQ,
  SUNGA_PULSE_PREPARING_TTL_MS,
  SUNGA_PULSE_TYPING_TTL_MS,
  SungaPulseAuthSessionLike,
  SungaPulseChannelLike,
  SungaPulseClientLike,
  SungaPulsePayload,
  SungaPulsePeerState,
  createSungaPulseController,
  createSungaPulseRegistry,
  getSungaPulseChannelConfig,
  getSungaPulseChannelName,
  isValidPulseAuthSession,
  isValidSungaPulseTopic,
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
  isPrivate: boolean;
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

interface ChannelOpenRecord {
  topic: string;
  opts?: {
    config?: {
      private?: boolean;
      broadcast?: { self?: boolean };
      presence?: { key?: string };
    };
  };
}

/**
 * Broker Supabase Realtime en mémoire pour tester le protocole client SUNGA Pulse
 * (Broadcast + Presence, configuration `private: true`, isolation par topic, sync/leave).
 * IMPORTANT : ceci ne remplace pas et ne prouve pas l'application réelle des politiques RLS Supabase.
 */
function createInMemoryRealtimeBroker() {
  const rooms = new Map<string, Set<BrokerSubscriber>>();
  const allSentPayloads: SungaPulsePayload[] = [];
  const channelOpens: ChannelOpenRecord[] = [];
  const authTokensSet: Array<string | null | undefined> = [];
  let removedChannelsCount = 0;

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

  const createClient = (options?: {
    session?: SungaPulseAuthSessionLike | null;
    sessionError?: { message: string } | null;
  }): {
    client: SungaPulseClientLike;
    emitAuthEvent: (event: string, session: SungaPulseAuthSessionLike | null) => void;
  } => {
    const subByChannel = new Map<SungaPulseChannelLike, BrokerSubscriber>();
    const authCallbacks = new Set<
      (event: string, session: SungaPulseAuthSessionLike | null) => void
    >();

    const client: SungaPulseClientLike = {
      realtime: {
        setAuth(token) {
          authTokensSet.push(token);
          return Promise.resolve();
        },
      },
      ...(options && 'session' in options
        ? {
            auth: {
              getSession() {
                if (options.sessionError) {
                  return Promise.resolve({
                    data: { session: null },
                    error: options.sessionError,
                  });
                }
                return Promise.resolve({
                  data: { session: options.session ?? null },
                  error: null,
                });
              },
              onAuthStateChange(cb) {
                authCallbacks.add(cb);
                return {
                  data: {
                    subscription: {
                      unsubscribe() {
                        authCallbacks.delete(cb);
                      },
                    },
                  },
                };
              },
            },
          }
        : {}),
      channel(topic, opts) {
        channelOpens.push({ topic, opts });
        const sub: BrokerSubscriber = {
          topic,
          presenceKey: opts?.config?.presence?.key ?? 'anon',
          isPrivate: opts?.config?.private === true,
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
        removedChannelsCount += 1;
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

    return {
      client,
      emitAuthEvent(event, session) {
        authCallbacks.forEach((cb) => cb(event, session));
      },
    };
  };

  return {
    createClient,
    allSentPayloads,
    channelOpens,
    authTokensSet,
    get removedChannelsCount() {
      return removedChannelsCount;
    },
    injectRawBroadcast(topic: string, rawPayload: unknown) {
      const subs = rooms.get(topic);
      if (!subs) return;
      subs.forEach((target) => {
        if (!target.connected) return;
        target.broadcastHandlers.get('pulse')?.({ payload: rawPayload });
      });
    },
    injectRawPresence(topic: string, presenceKey: string, payload: Record<string, unknown>) {
      const subs = rooms.get(topic);
      if (!subs) return;
      subs.forEach((sub) => {
        if (!sub.connected) return;
        const orig = sub.presenceHandlers.get('sync');
        if (!orig) return;
        // Inject via tracked-like spoofed subscriber temporarily
        const fakeSub: BrokerSubscriber = {
          topic,
          presenceKey,
          isPrivate: true,
          selfBroadcast: false,
          broadcastHandlers: new Map(),
          presenceHandlers: new Map(),
          tracked: payload as unknown as SungaPulsePayload,
          connected: true,
        };
        subs.add(fakeSub);
        orig({});
        subs.delete(fakeSub);
      });
    },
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
    simulateAuthChannelError(topic: string, userId: string) {
      const subs = rooms.get(topic);
      if (!subs) return;
      subs.forEach((sub) => {
        if (sub.presenceKey !== userId) return;
        sub.connected = false;
        sub.tracked = undefined;
        sub.statusCallback?.('CHANNEL_ERROR', new Error('403 Forbidden: RLS policy denied'));
      });
    },
  };
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const makeValidSession = (userId: string, token = 'jwt-token-valid'): SungaPulseAuthSessionLike => ({
  access_token: token,
  expires_at: Math.floor(Date.now() / 1000) + 3600,
  user: {
    id: userId,
    is_anonymous: false,
  },
});

describe('SUNGA Pulse Security V2 — client-side hardening & protocol tests', () => {
  it('1. configures every SUNGA Pulse channel with private: true, broadcast.self: false, and presence.key', async () => {
    const broker = createInMemoryRealtimeBroker();
    const { client: clientA } = broker.createClient({ session: makeValidSession(USER_A, 'jwt-a') });
    const { client: clientB } = broker.createClient({ session: makeValidSession(USER_B, 'jwt-b') });

    const cfg = getSungaPulseChannelConfig(USER_A.toUpperCase());
    assert.deepEqual(cfg, {
      config: {
        private: true,
        broadcast: { self: false },
        presence: { key: USER_A },
      },
    });
    assert.equal(isValidSungaPulseTopic(getSungaPulseChannelName(CONV_A)), true);

    const ctrlA = createSungaPulseController({
      conversationId: CONV_A,
      localUserId: USER_A,
      allowedParticipantIds: [USER_B],
      isRemote: true,
      clientOverride: clientA,
      isConfiguredOverride: true,
      attachNetworkListeners: false,
      onPeerStateChange: () => {},
    });

    const ctrlB = createSungaPulseController({
      conversationId: CONV_B,
      localUserId: USER_B,
      allowedParticipantIds: [USER_A],
      isRemote: true,
      clientOverride: clientB,
      isConfiguredOverride: true,
      attachNetworkListeners: false,
      onPeerStateChange: () => {},
    });

    await wait(20);
    assert.equal(broker.channelOpens.length, 2);
    for (const open of broker.channelOpens) {
      assert.equal(open.opts?.config?.private, true);
      assert.equal(open.opts?.config?.broadcast?.self, false);
      assert.equal(isValidSungaPulseTopic(open.topic), true);
    }
    assert.deepEqual(broker.authTokensSet.slice(0, 2), ['jwt-a', 'jwt-b']);

    // Vérifie qu'aucun chemin source dans sungaPulse.ts ne crée un canal non privé
    const source = fs.readFileSync(path.join(process.cwd(), 'src/chat/sungaPulse.ts'), 'utf8');
    assert.match(source, /private:\s*SUNGA_PULSE_CHANNEL_PRIVATE/);
    assert.doesNotMatch(source, /private:\s*false/);

    ctrlA.dispose();
    ctrlB.dispose();
  });

  it('2. rejects non-members, anonymous sessions, expired sessions, and mismatched session userIds (fail-closed)', async () => {
    const nowMs = 1_700_000_000_000;

    // Non-membre explicite
    assert.equal(
      parseSungaPulsePayload(
        { conversationId: CONV_A, userId: INTRUDER, activity: 'typing', updatedAt: nowMs, seq: 1 },
        { conversationId: CONV_A, localUserId: USER_A, allowedParticipantIds: [USER_B], nowMs },
      ),
      null,
    );

    // Liste de participants vide => fail-closed (rejet de tout événement)
    assert.equal(
      parseSungaPulsePayload(
        { conversationId: CONV_A, userId: USER_B, activity: 'typing', updatedAt: nowMs, seq: 1 },
        { conversationId: CONV_A, localUserId: USER_A, allowedParticipantIds: [], nowMs },
      ),
      null,
    );

    // Session anonyme, expirée ou sans token rejetée
    assert.equal(
      isValidPulseAuthSession(
        { access_token: 'tok', expires_at: Math.floor(nowMs / 1000) + 3600, user: { id: USER_A, is_anonymous: true } },
        USER_A,
        nowMs,
      ),
      false,
    );
    assert.equal(
      isValidPulseAuthSession(
        { access_token: 'tok', expires_at: Math.floor(nowMs / 1000) - 5, user: { id: USER_A, is_anonymous: false } },
        USER_A,
        nowMs,
      ),
      false,
    );
    assert.equal(
      isValidPulseAuthSession(
        { access_token: 'tok', expires_at: Math.floor(nowMs / 1000) + 3600, user: { id: INTRUDER, is_anonymous: false } },
        USER_A,
        nowMs,
      ),
      false,
    );

    // Contrôleur refusé en fail-closed si allowedParticipantIds est vide
    const broker = createInMemoryRealtimeBroker();
    const ctrlNoPeers = createSungaPulseController({
      conversationId: CONV_A,
      localUserId: USER_A,
      allowedParticipantIds: [],
      isRemote: true,
      clientOverride: broker.createClient({ session: makeValidSession(USER_A) }).client,
      isConfiguredOverride: true,
      attachNetworkListeners: false,
      onPeerStateChange: () => {},
    });
    assert.equal(ctrlNoPeers.isRemoteEnabled, false);
    assert.equal(ctrlNoPeers.getConnectionState(), 'disabled');
    assert.equal(broker.channelOpens.length, 0);

    // Contrôleur stoppé si la session retournée est anonyme
    const ctrlAnon = createSungaPulseController({
      conversationId: CONV_A,
      localUserId: USER_A,
      allowedParticipantIds: [USER_B],
      isRemote: true,
      clientOverride: broker.createClient({
        session: {
          access_token: 'anon-jwt',
          expires_at: Math.floor(Date.now() / 1000) + 3600,
          user: { id: USER_A, is_anonymous: true },
        },
      }).client,
      isConfiguredOverride: true,
      attachNetworkListeners: false,
      onPeerStateChange: () => {},
    });
    await wait(20);
    assert.equal(ctrlAnon.getConnectionState(), 'disabled');
    assert.equal(broker.channelOpens.length, 0);
    ctrlAnon.dispose();

    // Échec d'autorisation RLS sur subscribe => arrêt propre sans contournement
    const { client: rlsClient } = broker.createClient({ session: makeValidSession(USER_A) });
    const ctrlRlsDenied = createSungaPulseController({
      conversationId: CONV_A,
      localUserId: USER_A,
      allowedParticipantIds: [USER_B],
      isRemote: true,
      clientOverride: rlsClient,
      isConfiguredOverride: true,
      attachNetworkListeners: false,
      onPeerStateChange: () => {},
    });
    await wait(20);
    broker.simulateAuthChannelError(getSungaPulseChannelName(CONV_A), USER_A);
    assert.equal(ctrlRlsDenied.getConnectionState(), 'disabled');
    ctrlRlsDenied.dispose();
  });

  it('3 & 4. blocks identity spoofing, mismatched Presence keys, and self-activity echoes', () => {
    const nowMs = Date.now();
    const broker = createInMemoryRealtimeBroker();
    const seenByA: Array<SungaPulsePeerState | null> = [];

    const ctrlA = createSungaPulseController({
      conversationId: CONV_A,
      localUserId: USER_A,
      allowedParticipantIds: [USER_B],
      isRemote: true,
      clientOverride: broker.createClient().client,
      isConfiguredOverride: true,
      attachNetworkListeners: false,
      onPeerStateChange: (s) => seenByA.push(s),
    });

    // Tentative d'afficher l'activité au nom de USER_A (même avec majuscules)
    broker.injectRawBroadcast(getSungaPulseChannelName(CONV_A), {
      conversationId: CONV_A,
      userId: USER_A.toUpperCase(),
      activity: 'typing',
      updatedAt: nowMs,
      seq: 1,
    });
    assert.equal(seenByA.at(-1) ?? null, null);

    // Tentative d'usurpation via un identifiant inconnu
    broker.injectRawBroadcast(getSungaPulseChannelName(CONV_A), {
      conversationId: CONV_A,
      userId: INTRUDER,
      activity: 'preparing',
      reason: 'reply',
      updatedAt: nowMs,
      seq: 1,
    });
    assert.equal(seenByA.at(-1) ?? null, null);

    // Tentative d'usurpation via Presence avec une clé différente du userId du payload
    broker.injectRawPresence(getSungaPulseChannelName(CONV_A), INTRUDER, {
      conversationId: CONV_A,
      userId: USER_B,
      activity: 'typing',
      updatedAt: nowMs,
      seq: 1,
    });
    assert.equal(seenByA.at(-1) ?? null, null);

    // Test direct parseSungaPulsePayload avec presenceKey falsifié
    assert.equal(
      parseSungaPulsePayload(
        { conversationId: CONV_A, userId: USER_B, activity: 'typing', updatedAt: nowMs, seq: 1 },
        {
          conversationId: CONV_A,
          localUserId: USER_A,
          allowedParticipantIds: [USER_B],
          presenceKey: INTRUDER,
          nowMs,
        },
      ),
      null,
    );

    ctrlA.dispose();
  });

  it('5. rejects malformed conversation UUIDs and topics', () => {
    const nowMs = Date.now();
    assert.equal(isValidSungaPulseTopic('sunga-pulse:not-a-uuid'), false);
    assert.equal(isValidSungaPulseTopic(`wrong-prefix:${CONV_A}`), false);
    assert.equal(isValidSungaPulseTopic(`sunga-pulse:${CONV_A}:extra`), false);
    assert.equal(
      parseSungaPulsePayload(
        { conversationId: 'invalid-uuid', userId: USER_B, activity: 'typing', updatedAt: nowMs, seq: 1 },
        { conversationId: 'invalid-uuid', localUserId: USER_A, allowedParticipantIds: [USER_B], nowMs },
      ),
      null,
    );

    const broker = createInMemoryRealtimeBroker();
    const ctrlInvalid = createSungaPulseController({
      conversationId: 'bad-conv-id',
      localUserId: USER_A,
      allowedParticipantIds: [USER_B],
      isRemote: true,
      clientOverride: broker.createClient().client,
      isConfiguredOverride: true,
      attachNetworkListeners: false,
      onPeerStateChange: () => {},
    });
    assert.equal(ctrlInvalid.isRemoteEnabled, false);
    assert.equal(broker.channelOpens.length, 0);
  });

  it('6. ignores malformed, oversized, missing-timestamp, out-of-range-seq payloads and strips draft fields', () => {
    const nowMs = 1_700_000_000_000;

    // Malformés
    assert.equal(parseSungaPulsePayload(null, { conversationId: CONV_A, localUserId: USER_A, allowedParticipantIds: [USER_B], nowMs }), null);
    assert.equal(parseSungaPulsePayload([], { conversationId: CONV_A, localUserId: USER_A, allowedParticipantIds: [USER_B], nowMs }), null);
    assert.equal(
      parseSungaPulsePayload(
        { conversationId: CONV_A, userId: USER_B, activity: 'flying', updatedAt: nowMs, seq: 1 },
        { conversationId: CONV_A, localUserId: USER_A, allowedParticipantIds: [USER_B], nowMs },
      ),
      null,
    );

    // Timestamp absent (ne doit plus être remplacé par nowMs)
    assert.equal(
      parseSungaPulsePayload(
        { conversationId: CONV_A, userId: USER_B, activity: 'typing', seq: 1 },
        { conversationId: CONV_A, localUserId: USER_A, allowedParticipantIds: [USER_B], nowMs },
      ),
      null,
    );

    // Séquence invalide (0, négative, décimale ou hors borne)
    for (const badSeq of [0, -1, 1.5, SUNGA_PULSE_MAX_SEQ + 1, Number.NaN, Number.POSITIVE_INFINITY]) {
      assert.equal(
        parseSungaPulsePayload(
          { conversationId: CONV_A, userId: USER_B, activity: 'typing', updatedAt: nowMs, seq: badSeq },
          { conversationId: CONV_A, localUserId: USER_A, allowedParticipantIds: [USER_B], nowMs },
        ),
        null,
      );
    }

    // Payload excessivement volumineux (> SUNGA_PULSE_MAX_PAYLOAD_BYTES)
    assert.equal(
      parseSungaPulsePayload(
        {
          conversationId: CONV_A,
          userId: USER_B,
          activity: 'typing',
          updatedAt: nowMs,
          seq: 1,
          junk: 'x'.repeat(SUNGA_PULSE_MAX_PAYLOAD_BYTES + 20),
        },
        { conversationId: CONV_A, localUserId: USER_A, allowedParticipantIds: [USER_B], nowMs },
      ),
      null,
    );

    // Trop de clés
    assert.equal(
      parseSungaPulsePayload(
        {
          conversationId: CONV_A,
          userId: USER_B,
          activity: 'typing',
          updatedAt: nowMs,
          seq: 1,
          a: 1,
          b: 2,
          c: 3,
          d: 4,
        },
        { conversationId: CONV_A, localUserId: USER_A, allowedParticipantIds: [USER_B], nowMs },
      ),
      null,
    );

    // Champ brouillon inconnu dans un payload de taille acceptable -> supprimé
    const parsed = parseSungaPulsePayload(
      {
        conversationId: CONV_A,
        userId: USER_B,
        activity: 'preparing',
        reason: 'reply',
        draftText: 'SECRET DRAFT',
        senderName: 'Fake Name',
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
    assert.equal('senderName' in (parsed as object), false);
  });

  it('7 & 8. rejects abnormal future timestamps, clamps small skew to avoid TTL extension, and rejects expired events', () => {
    const nowMs = 1_700_000_000_000;

    // Horodatage futur anormalement éloigné -> rejeté
    assert.equal(
      parseSungaPulsePayload(
        {
          conversationId: CONV_A,
          userId: USER_B,
          activity: 'typing',
          updatedAt: nowMs + SUNGA_PULSE_MAX_CLOCK_SKEW_MS + 1,
          seq: 1,
        },
        { conversationId: CONV_A, localUserId: USER_A, allowedParticipantIds: [USER_B], nowMs },
      ),
      null,
    );

    // Petite avance d'horloge tolérée -> bornée à nowMs pour ne pas allonger le TTL
    const clamped = parseSungaPulsePayload(
      {
        conversationId: CONV_A,
        userId: USER_B,
        activity: 'typing',
        updatedAt: nowMs + 1500,
        seq: 2,
      },
      { conversationId: CONV_A, localUserId: USER_A, allowedParticipantIds: [USER_B], nowMs },
    );
    assert.equal(clamped?.updatedAt, nowMs);

    // Expiré (typing 5,5s / preparing 12s) -> ne réactive pas l'indicateur
    assert.equal(SUNGA_PULSE_TYPING_TTL_MS, 5500);
    assert.equal(SUNGA_PULSE_PREPARING_TTL_MS, 12000);
    assert.equal(
      parseSungaPulsePayload(
        {
          conversationId: CONV_A,
          userId: USER_B,
          activity: 'typing',
          updatedAt: nowMs - SUNGA_PULSE_TYPING_TTL_MS - 50,
          seq: 3,
        },
        { conversationId: CONV_A, localUserId: USER_A, allowedParticipantIds: [USER_B], nowMs },
      ),
      null,
    );
    assert.equal(
      parseSungaPulsePayload(
        {
          conversationId: CONV_A,
          userId: USER_B,
          activity: 'preparing',
          reason: 'attachment',
          updatedAt: nowMs - SUNGA_PULSE_PREPARING_TTL_MS - 50,
          seq: 4,
        },
        { conversationId: CONV_A, localUserId: USER_A, allowedParticipantIds: [USER_B], nowMs },
      ),
      null,
    );
  });

  it('9. prevents older or replayed events from overwriting newer state or extending TTL', () => {
    const broker = createInMemoryRealtimeBroker();
    let clock = 1_700_000_000_000;
    const seen: Array<SungaPulsePeerState | null> = [];

    const ctrlA = createSungaPulseController({
      conversationId: CONV_A,
      localUserId: USER_A,
      allowedParticipantIds: [USER_B],
      isRemote: true,
      clientOverride: broker.createClient().client,
      isConfiguredOverride: true,
      attachNetworkListeners: false,
      now: () => clock,
      onPeerStateChange: (s) => seen.push(s),
    });

    // Événement récent (seq 5, preparing)
    broker.injectRawBroadcast(getSungaPulseChannelName(CONV_A), {
      conversationId: CONV_A,
      userId: USER_B,
      activity: 'preparing',
      reason: 'upload',
      updatedAt: clock,
      seq: 5,
    });
    assert.equal(seen.at(-1)?.activity, 'preparing');
    assert.equal(seen.at(-1)?.seq, 5);

    // Événement plus ancien (seq 4, typing) -> ignoré
    clock += 500;
    broker.injectRawBroadcast(getSungaPulseChannelName(CONV_A), {
      conversationId: CONV_A,
      userId: USER_B,
      activity: 'typing',
      updatedAt: clock,
      seq: 4,
    });
    assert.equal(seen.at(-1)?.activity, 'preparing');
    assert.equal(seen.at(-1)?.seq, 5);

    // Rejeu identique (seq 5) -> ignoré (ne rafraîchit pas updatedAt)
    const countBeforeReplay = seen.length;
    clock += 1000;
    broker.injectRawBroadcast(getSungaPulseChannelName(CONV_A), {
      conversationId: CONV_A,
      userId: USER_B,
      activity: 'preparing',
      reason: 'upload',
      updatedAt: clock,
      seq: 5,
    });
    assert.equal(seen.length, countBeforeReplay);

    ctrlA.dispose();
  });

  it('10. cleans up private channels and peer state immediately on sign-out / auth loss', async () => {
    const broker = createInMemoryRealtimeBroker();
    const { client: clientA, emitAuthEvent } = broker.createClient({
      session: makeValidSession(USER_A, 'jwt-a-1'),
    });
    const { client: clientB } = broker.createClient({
      session: makeValidSession(USER_B, 'jwt-b-1'),
    });

    const seenByA: Array<SungaPulsePeerState | null> = [];
    const statesA: string[] = [];

    const ctrlA = createSungaPulseController({
      conversationId: CONV_A,
      localUserId: USER_A,
      allowedParticipantIds: [USER_B],
      isRemote: true,
      clientOverride: clientA,
      isConfiguredOverride: true,
      attachNetworkListeners: false,
      onPeerStateChange: (s) => seenByA.push(s),
      onConnectionStateChange: (st) => statesA.push(st),
    });
    const ctrlB = createSungaPulseController({
      conversationId: CONV_A,
      localUserId: USER_B,
      allowedParticipantIds: [USER_A],
      isRemote: true,
      clientOverride: clientB,
      isConfiguredOverride: true,
      attachNetworkListeners: false,
      onPeerStateChange: () => {},
    });

    await wait(25);
    ctrlB.notifyTyping(true);
    assert.equal(seenByA.at(-1)?.activity, 'typing');

    // Déconnexion -> canal retiré, token effacé, état distant vidé
    const removedBefore = broker.removedChannelsCount;
    emitAuthEvent('SIGNED_OUT', null);

    assert.equal(ctrlA.getConnectionState(), 'disabled');
    assert.equal(seenByA.at(-1), null);
    assert.equal(broker.removedChannelsCount, removedBefore + 1);
    assert.equal(broker.authTokensSet.at(-1), null);

    ctrlA.dispose();
    ctrlB.dispose();
  });

  it('11 & 12. strictly isolates simultaneous conversations and handles disconnect/reconnect/offline/online', async () => {
    const broker = createInMemoryRealtimeBroker();
    const registry = createSungaPulseRegistry();

    const ctrlAConv1 = createSungaPulseController({
      conversationId: CONV_A,
      localUserId: USER_A,
      allowedParticipantIds: [USER_B],
      isRemote: true,
      clientOverride: broker.createClient().client,
      isConfiguredOverride: true,
      attachNetworkListeners: false,
      onPeerStateChange: (s) => registry.setConversationState(CONV_A, s),
    });

    const ctrlBConv1 = createSungaPulseController({
      conversationId: CONV_A,
      localUserId: USER_B,
      allowedParticipantIds: [USER_A],
      isRemote: true,
      clientOverride: broker.createClient().client,
      isConfiguredOverride: true,
      attachNetworkListeners: false,
      onPeerStateChange: (s) => registry.setConversationState(CONV_A, s),
    });

    const ctrlAConv2 = createSungaPulseController({
      conversationId: CONV_B,
      localUserId: USER_A,
      allowedParticipantIds: [USER_B],
      isRemote: true,
      clientOverride: broker.createClient().client,
      isConfiguredOverride: true,
      attachNetworkListeners: false,
      onPeerStateChange: (s) => registry.setConversationState(CONV_B, s),
    });

    const ctrlBConv2 = createSungaPulseController({
      conversationId: CONV_B,
      localUserId: USER_B,
      allowedParticipantIds: [USER_A],
      isRemote: true,
      clientOverride: broker.createClient().client,
      isConfiguredOverride: true,
      attachNetworkListeners: false,
      onPeerStateChange: (s) => registry.setConversationState(CONV_B, s),
    });

    // Un événement de CONV_B injecté sur le canal CONV_A est strictement rejeté
    broker.injectRawBroadcast(getSungaPulseChannelName(CONV_A), {
      conversationId: CONV_B,
      userId: USER_B,
      activity: 'typing',
      updatedAt: Date.now(),
      seq: 1,
    });
    assert.equal(registry.getConversationActivity(CONV_A), 'idle');
    assert.equal(registry.getConversationActivity(CONV_B), 'idle');

    // Activité simultanée et distincte
    ctrlAConv1.notifyTyping(true);
    assert.equal(registry.getConversationActivity(CONV_A), 'typing');
    assert.equal(registry.getConversationActivity(CONV_B), 'idle');

    ctrlBConv2.notifyPreparing(true, 'attachment');
    assert.equal(registry.getConversationActivity(CONV_A), 'typing');
    assert.equal(registry.getConversationActivity(CONV_B), 'preparing');

    // Tentative de pollution du registre partagé avec mauvaise conversationId
    registry.setConversationState(CONV_A, {
      conversationId: CONV_B,
      userId: USER_B,
      activity: 'preparing',
      reason: 'reply',
      updatedAt: Date.now(),
      seq: 99,
    });
    assert.equal(registry.getConversationActivity(CONV_A), 'typing');

    // Déconnexion / reconnexion
    broker.simulateDisconnect(getSungaPulseChannelName(CONV_A), USER_A);
    assert.equal(registry.getConversationActivity(CONV_A), 'idle');
    assert.equal(registry.getConversationActivity(CONV_B), 'preparing');

    broker.simulateReconnect(getSungaPulseChannelName(CONV_A), USER_A);
    assert.equal(registry.getConversationActivity(CONV_A), 'typing');

    // Offline / online
    ctrlAConv2.setNetworkOnline(false);
    assert.equal(ctrlAConv2.getConnectionState(), 'offline');
    assert.equal(registry.getConversationActivity(CONV_B), 'idle');

    ctrlAConv2.setNetworkOnline(true);
    assert.equal(ctrlAConv2.getConnectionState(), 'connected');
    assert.equal(registry.getConversationActivity(CONV_B), 'preparing');

    await wait(5);
    ctrlAConv1.dispose();
    ctrlBConv1.dispose();
    ctrlAConv2.dispose();
    ctrlBConv2.dispose();
  });

  it('delivers distinct typing and preparing states and preserves Pulse Dots / Wave / Arrival UI & CSS', async () => {
    const broker = createInMemoryRealtimeBroker();
    const seenByB: Array<SungaPulsePeerState | null> = [];
    const seenByA: Array<SungaPulsePeerState | null> = [];

    const ctrlA = createSungaPulseController({
      conversationId: CONV_A,
      localUserId: USER_A,
      allowedParticipantIds: [USER_B],
      isRemote: true,
      clientOverride: broker.createClient().client,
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
      clientOverride: broker.createClient().client,
      isConfiguredOverride: true,
      attachNetworkListeners: false,
      typingStopDelayMs: 60,
      onPeerStateChange: (s) => seenByB.push(s),
    });

    ctrlA.notifyTyping(true);
    assert.equal(seenByB.at(-1)?.activity, 'typing');
    assert.equal(seenByB.at(-1)?.userId, USER_A);
    assert.equal(seenByA.at(-1) ?? null, null);

    await wait(95);
    assert.equal(seenByB.at(-1), null);

    ctrlA.notifyPreparing(true, 'reply');
    assert.equal(seenByB.at(-1)?.activity, 'preparing');
    assert.equal(seenByB.at(-1)?.reason, 'reply');

    ctrlA.notifyTyping(true);
    assert.equal(seenByB.at(-1)?.activity, 'typing');

    ctrlA.notifyMessageSent();
    assert.equal(seenByB.at(-1), null);

    for (const payload of broker.allSentPayloads) {
      assert.equal('draft' in payload, false);
      assert.equal('text' in payload, false);
      assert.equal('body' in payload, false);
    }

    ctrlA.dispose();
    ctrlB.dispose();

    // Rendu SSR + CSS SUNGA Pulse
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

    const zonePreparing = renderToStaticMarkup(
      React.createElement(SungaPulseActivityZone, {
        activity: 'preparing',
        participantName: 'Sarah K.',
      }),
    );
    assert.match(zonePreparing, /prépare une réponse…/);
    assert.match(zonePreparing, /Manrope/);
    assert.match(zonePreparing, /Inter/);

    const convRow = renderToStaticMarkup(
      React.createElement(WebConversationItem, {
        conversation: conv,
        pulseActivity: 'typing',
        onSelect: () => undefined,
      }),
    );
    assert.match(convRow, /sunga-pulse-list-preview/);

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

    const css = fs.readFileSync(path.join(process.cwd(), 'src/index.css'), 'utf8');
    assert.match(css, /\.sunga-pulse-particle-a/);
    assert.match(css, /background-color:\s*#FF7A00/i);
    assert.match(css, /sungaPulseEnter\s+360ms\s+ease-in-out/);
    assert.match(css, /sungaPulseArrival\s+420ms\s+ease-in-out/);
    assert.match(css, /@media\s*\(prefers-reduced-motion:\s*reduce\)[\s\S]*\.sunga-pulse-particle/);
  });

  it('11) fixes: async removeChannel race, seq reset after TTL, Broadcast grace, INITIAL_SESSION null & UUIDv7', async () => {
    // (a) UUIDv7 accepted by topic validator and controller
    const convV7 = '018f0f30-7a1b-7000-8000-000000000001';
    const userV7A = '018f0f30-7a1b-7000-8000-000000000002';
    const userV7B = '018f0f30-7a1b-7000-8000-000000000003';
    assert.equal(isValidSungaPulseTopic(getSungaPulseChannelName(convV7)), true);

    // (b) Peer reload seq reset after > 12s without presence leave
    let clock = 1_700_000_000_000;
    const received: Array<SungaPulsePeerState | null> = [];
    let broadcastHandler: ((msg: { payload?: unknown }) => void) | undefined;
    let presenceSyncHandler: ((ev: { key?: string }) => void) | undefined;
    const seqClient: SungaPulseClientLike = {
      channel() {
        const ch: SungaPulseChannelLike = {
          on(type, filter, cb) {
            if (type === 'broadcast' && filter.event === 'pulse') {
              broadcastHandler = cb;
            } else if (type === 'presence' && filter.event === 'sync') {
              presenceSyncHandler = cb;
            }
            return ch;
          },
          subscribe(cb) {
            cb?.('SUBSCRIBED');
            return ch;
          },
          send: async () => undefined,
          presenceState: () => ({}),
        };
        return ch;
      },
      removeChannel: async () => undefined,
    };
    const ctrlA = createSungaPulseController({
      conversationId: convV7,
      localUserId: userV7A,
      allowedParticipantIds: [userV7B],
      isRemote: true,
      clientOverride: seqClient,
      isConfiguredOverride: true,
      attachNetworkListeners: false,
      now: () => clock,
      onPeerStateChange: (s) => received.push(s),
    });

    assert.ok(broadcastHandler);
    const sendBroadcast = (payload: SungaPulsePayload) => {
      broadcastHandler?.({ payload });
    };

    // High seq from peer before reload
    sendBroadcast({
      conversationId: convV7,
      userId: userV7B,
      activity: 'typing',
      updatedAt: clock,
      seq: 50,
    });
    assert.equal(received[received.length - 1]?.seq, 50);

    // Replay within TTL window is still rejected
    clock += 500;
    sendBroadcast({
      conversationId: convV7,
      userId: userV7B,
      activity: 'typing',
      updatedAt: clock,
      seq: 1,
    });
    assert.equal(received[received.length - 1]?.seq, 50);

    // (c) Empty presence sync within 2.5s grace window does NOT wipe Broadcast indicator
    presenceSyncHandler?.({});
    assert.equal(received[received.length - 1]?.activity, 'typing');
    assert.equal(received[received.length - 1]?.seq, 50);

    // After > 12s (peer reloaded without presence leave), seq=1 is accepted again
    clock += SUNGA_PULSE_PREPARING_TTL_MS + 1000;
    sendBroadcast({
      conversationId: convV7,
      userId: userV7B,
      activity: 'preparing',
      reason: 'reply',
      updatedAt: clock,
      seq: 1,
    });
    assert.equal(received[received.length - 1]?.activity, 'preparing');
    assert.equal(received[received.length - 1]?.seq, 1);
    ctrlA.dispose();

    // (d) Registry also allows seq reset after > 12s
    const registryNow = Date.now();
    const registry = createSungaPulseRegistry();
    registry.setConversationState(convV7, {
      conversationId: convV7,
      userId: userV7B,
      activity: 'typing',
      updatedAt: registryNow,
      seq: 42,
    });
    registry.setConversationState(convV7, {
      conversationId: convV7,
      userId: userV7B,
      activity: 'preparing',
      reason: 'attachment',
      updatedAt: registryNow + SUNGA_PULSE_PREPARING_TTL_MS + 1000,
      seq: 1,
    });
    assert.equal(
      registry.getConversationActivity(
        convV7,
        registryNow + SUNGA_PULSE_PREPARING_TTL_MS + 1200,
      ),
      'preparing',
    );

    // (e) INITIAL_SESSION null does NOT kill controller permanently before getSession() resolves
    let authCb: ((event: string, session: SungaPulseAuthSessionLike | null) => void) | null = null;
    let initSessionSubscribed = false;
    const initClient: SungaPulseClientLike = {
      auth: {
        async getSession() {
          // Simulate transient null emitted before getSession resolves with a valid session
          authCb?.('INITIAL_SESSION', null);
          return {
            data: {
              session: {
                access_token: 'valid-token-after-init',
                expires_at: Math.floor((Date.now() + 60_000) / 1000),
                user: { id: userV7A, is_anonymous: false },
              },
            },
            error: null,
          };
        },
        onAuthStateChange(cb) {
          authCb = cb;
          return { data: { subscription: { unsubscribe: () => {} } } };
        },
      },
      realtime: { setAuth: async () => undefined },
      channel() {
        const ch: SungaPulseChannelLike = {
          on: () => ch,
          subscribe: (cb) => {
            initSessionSubscribed = true;
            cb?.('SUBSCRIBED');
            return ch;
          },
          send: async () => undefined,
        };
        return ch;
      },
      removeChannel: async () => undefined,
    };
    const initCtrl = createSungaPulseController({
      conversationId: convV7,
      localUserId: userV7A,
      allowedParticipantIds: [userV7B],
      isRemote: true,
      clientOverride: initClient,
      isConfiguredOverride: true,
      attachNetworkListeners: false,
      onPeerStateChange: () => undefined,
    });
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.equal(initSessionSubscribed, true);
    assert.equal(initCtrl.getConnectionState(), 'connected');
    initCtrl.dispose();

    // (f) Async removeChannel teardown is awaited before creating the next channel on same topic
    const events: string[] = [];
    let releaseRemove!: () => void;
    const removePromise = new Promise<void>((resolve) => {
      releaseRemove = resolve;
    });
    let channelCallIndex = 0;
    const raceClient: SungaPulseClientLike = {
      channel() {
        channelCallIndex += 1;
        events.push(`channel:${channelCallIndex}`);
        const ch: SungaPulseChannelLike = {
          on: () => ch,
          subscribe: (cb) => {
            cb?.('SUBSCRIBED');
            return ch;
          },
          send: async () => undefined,
        };
        return ch;
      },
      removeChannel() {
        events.push('remove:start');
        return removePromise.then(() => {
          events.push('remove:done');
        });
      },
    };
    const first = createSungaPulseController({
      conversationId: convV7,
      localUserId: userV7A,
      allowedParticipantIds: [userV7B],
      isRemote: true,
      clientOverride: raceClient,
      isConfiguredOverride: true,
      attachNetworkListeners: false,
      onPeerStateChange: () => undefined,
    });
    first.dispose();
    const second = createSungaPulseController({
      conversationId: convV7,
      localUserId: userV7A,
      allowedParticipantIds: [userV7B],
      isRemote: true,
      clientOverride: raceClient,
      isConfiguredOverride: true,
      attachNetworkListeners: false,
      onPeerStateChange: () => undefined,
    });
    // Must not call channel:2 while remove:start hasn't resolved
    assert.deepEqual(events, ['channel:1', 'remove:start']);
    releaseRemove();
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.deepEqual(events, ['channel:1', 'remove:start', 'remove:done', 'channel:2']);
    second.dispose();
  });
});
