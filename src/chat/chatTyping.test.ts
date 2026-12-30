import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { WebChatConversationView } from '../components/main/WebChatConversationView';
import { WebConversationItem } from '../components/main/WebConversationItem';
import { DemoConversation } from '../data/sungaMockData';
import { MissionProvider } from '../missions/MissionContext';
import { SystemStateProvider } from '../systemStates';
import {
  CHAT_TYPING_PEER_TTL_MS,
  CHAT_TYPING_THROTTLE_MS,
  ChatTypingBroadcastPayload,
  ChatTypingChannelLike,
  ChatTypingClientLike,
  createConversationTypingController,
  parseTypingBroadcastPayload,
} from './chatTyping';

const CONV_ID = '11111111-1111-4111-8111-111111111111';
const OTHER_CONV_ID = '22222222-2222-4222-8222-222222222222';
const ME_ID = '33333333-3333-4333-8333-333333333333';
const PEER_ID = '44444444-4444-4444-8444-444444444444';

function createFakeTypingClient() {
  let broadcastListener: ((msg: { payload?: unknown }) => void) | null = null;
  let subscribeListener: ((status: string, err?: Error) => void) | null = null;
  const sentPayloads: ChatTypingBroadcastPayload[] = [];
  let removedCount = 0;

  const channel: ChatTypingChannelLike = {
    on(_type, _filter, cb) {
      broadcastListener = cb;
      return channel;
    },
    subscribe(cb) {
      subscribeListener = cb ?? null;
      subscribeListener?.('SUBSCRIBED');
      return channel;
    },
    send(args) {
      sentPayloads.push(args.payload);
      return Promise.resolve('ok');
    },
  };

  const client: ChatTypingClientLike = {
    channel: () => channel,
    removeChannel: () => {
      removedCount += 1;
      return Promise.resolve('ok');
    },
  };

  return {
    client,
    sentPayloads,
    get removedCount() {
      return removedCount;
    },
    emitIncoming(payload: unknown) {
      broadcastListener?.({ payload });
    },
  };
}

describe('Chat typing — payload validation & Realtime Broadcast controller', () => {
  it('filters invalid, stale, self, and cross-conversation typing payloads', () => {
    const nowMs = 1_700_000_000_000;
    assert.equal(
      parseTypingBroadcastPayload(null, { conversationId: CONV_ID, localUserId: ME_ID, nowMs }),
      null,
    );
    assert.equal(
      parseTypingBroadcastPayload(
        { conversationId: OTHER_CONV_ID, userId: PEER_ID, isTyping: true, sentAt: nowMs },
        { conversationId: CONV_ID, localUserId: ME_ID, nowMs },
      ),
      null,
    );
    assert.equal(
      parseTypingBroadcastPayload(
        { conversationId: CONV_ID, userId: ME_ID, isTyping: true, sentAt: nowMs },
        { conversationId: CONV_ID, localUserId: ME_ID, nowMs },
      ),
      null,
    );
    assert.equal(
      parseTypingBroadcastPayload(
        {
          conversationId: CONV_ID,
          userId: PEER_ID,
          isTyping: true,
          sentAt: nowMs - CHAT_TYPING_PEER_TTL_MS - 10,
        },
        { conversationId: CONV_ID, localUserId: ME_ID, nowMs },
      ),
      null,
    );

    const valid = parseTypingBroadcastPayload(
      {
        conversationId: CONV_ID,
        userId: PEER_ID,
        isTyping: true,
        senderName: 'Grace',
        sentAt: nowMs - 100,
      },
      { conversationId: CONV_ID, localUserId: ME_ID, nowMs },
    );
    assert.deepEqual(valid, {
      userId: PEER_ID,
      isTyping: true,
      senderName: 'Grace',
      sentAt: nowMs - 100,
    });
  });

  it('throttles outbound typing signals, stops when draft clears/sends, and toggles peer typing', () => {
    const fake = createFakeTypingClient();
    let currentTime = 1_700_000_000_000;
    const peerEvents: Array<{ isTyping: boolean; senderName?: string }> = [];

    const controller = createConversationTypingController({
      conversationId: CONV_ID,
      localUserId: ME_ID,
      localSenderName: 'Jean',
      isRemote: true,
      clientOverride: fake.client,
      isConfiguredOverride: true,
      now: () => currentTime,
      onPeerTypingChange: (isTyping, senderName) => {
        peerEvents.push({ isTyping, senderName });
      },
    });

    assert.equal(controller.isRemoteEnabled, true);

    controller.notifyLocalInput(true);
    controller.notifyLocalInput(true);
    assert.equal(fake.sentPayloads.length, 1);
    assert.equal(fake.sentPayloads[0]?.isTyping, true);

    currentTime += CHAT_TYPING_THROTTLE_MS + 10;
    controller.notifyLocalInput(true);
    assert.equal(fake.sentPayloads.length, 2);
    assert.equal(fake.sentPayloads[1]?.isTyping, true);

    controller.notifyMessageSent();
    assert.equal(fake.sentPayloads.length, 3);
    assert.equal(fake.sentPayloads[2]?.isTyping, false);

    fake.emitIncoming({
      conversationId: CONV_ID,
      userId: PEER_ID,
      isTyping: true,
      senderName: 'Grace',
      sentAt: currentTime,
    });
    assert.deepEqual(peerEvents.at(-1), { isTyping: true, senderName: 'Grace' });

    controller.clearPeerTyping();
    assert.deepEqual(peerEvents.at(-1), { isTyping: false, senderName: undefined });

    controller.dispose();
    assert.equal(fake.removedCount, 1);
  });

  it('returns an inert controller in demo/non-remote mode without throwing', () => {
    const controller = createConversationTypingController({
      conversationId: 'demo-conv-1',
      localUserId: null,
      isRemote: false,
      onPeerTypingChange: () => {},
    });
    assert.equal(controller.isRemoteEnabled, false);
    controller.notifyLocalInput(true);
    controller.notifyMessageSent();
    controller.clearPeerTyping();
    controller.dispose();
  });

  it('renders WhatsApp-style typing animation in both conversation view and list item', () => {
    const conv: DemoConversation = {
      id: CONV_ID,
      participantName: 'Sarah K.',
      initials: 'SK',
      participantRole: 'Électricienne',
      participantAccountType: 'provider',
      lastMessage: 'J’arrive dans 10 minutes',
      lastTime: '14:15',
      unreadCount: 0,
      isOnline: true,
      availabilityKnown: true,
      messages: [
        {
          id: 'm1',
          sender: 'them',
          text: 'Bonjour !',
          timestamp: '14:14',
        },
      ],
    };

    const rowIdle = renderToStaticMarkup(
      React.createElement(WebConversationItem, {
        conversation: conv,
        isTyping: false,
        onSelect: () => undefined,
      }),
    );
    assert.doesNotMatch(rowIdle, /En train d’écrire/);

    const rowTyping = renderToStaticMarkup(
      React.createElement(WebConversationItem, {
        conversation: conv,
        isTyping: true,
        onSelect: () => undefined,
      }),
    );
    assert.match(rowTyping, /écrit…/);
    assert.match(rowTyping, /sunga-pulse-dots/);
    assert.match(rowTyping, /sunga-pulse-particle/);

    const chatIdle = renderToStaticMarkup(
      React.createElement(
        SystemStateProvider,
        null,
        React.createElement(
          MissionProvider,
          null,
          React.createElement(WebChatConversationView, {
            conversation: conv,
            isPeerTyping: false,
            onBack: () => undefined,
            onSendMessage: () => undefined,
            onMarkAsRead: () => undefined,
            onToggleArchive: () => undefined,
            onToggleMute: () => undefined,
          }),
        ),
      ),
    );
    assert.doesNotMatch(chatIdle, /sunga-pulse-activity-zone/);

    const chatTyping = renderToStaticMarkup(
      React.createElement(
        SystemStateProvider,
        null,
        React.createElement(
          MissionProvider,
          null,
          React.createElement(WebChatConversationView, {
            conversation: conv,
            isPeerTyping: true,
            onBack: () => undefined,
            onSendMessage: () => undefined,
            onMarkAsRead: () => undefined,
            onToggleArchive: () => undefined,
            onToggleMute: () => undefined,
          }),
        ),
      ),
    );
    assert.match(chatTyping, /data-testid="sunga-pulse-header-status"/);
    assert.match(chatTyping, /écrit…/);
    assert.match(chatTyping, /data-testid="sunga-pulse-activity-zone"/);
    assert.match(chatTyping, /Sarah K\. écrit…/);
    assert.equal((chatTyping.match(/sunga-pulse-particle-/g) ?? []).length >= 3, true);
  });
});
