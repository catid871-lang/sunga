import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  formatDeliveryStatusLabel,
  formatMessageBubbleTime,
  formatParticipantRoleLabel,
  isUnresolvedParticipantPlaceholder,
  resolveMessageStatusFromReadReceipt,
  shouldShowConfirmedReadReceipt,
} from '../chat/chatRules';
import {
  createSupabaseChatAdapter,
  mapSupabaseConversationToUi,
  SupabaseChatClientLike,
} from '../chat/supabaseChatAdapter';

const ME = '11111111-1111-4111-8111-111111111111';
const OTHER_CLIENT = '22222222-2222-4222-8222-222222222222';
const CONV_ID = 'aaaaaaa1-1111-4111-8111-111111111111';

test('Read receipt "Lu" only triggers when server last_read_at >= message.created_at', () => {
  const sentAt = '2026-12-27T09:12:00.000Z';

  // No read receipt from peer
  const stNull = resolveMessageStatusFromReadReceipt({
    senderId: ME,
    currentUserId: ME,
    messageCreatedAt: sentAt,
    otherMemberLastReadAt: null,
  });
  assert.equal(stNull, 'sent_server');
  assert.equal(shouldShowConfirmedReadReceipt(stNull), false);

  // Peer read earlier message
  const stEarlier = resolveMessageStatusFromReadReceipt({
    senderId: ME,
    currentUserId: ME,
    messageCreatedAt: sentAt,
    otherMemberLastReadAt: '2026-12-27T09:11:59.000Z',
  });
  assert.equal(stEarlier, 'sent_server');
  assert.equal(shouldShowConfirmedReadReceipt(stEarlier), false);

  // Peer read exact or later timestamp -> confirmed read!
  const stConfirmed = resolveMessageStatusFromReadReceipt({
    senderId: ME,
    currentUserId: ME,
    messageCreatedAt: sentAt,
    otherMemberLastReadAt: '2026-12-27T09:12:00.000Z',
  });
  assert.equal(stConfirmed, 'read_by_peer');
  assert.equal(shouldShowConfirmedReadReceipt(stConfirmed), true);

  // Local read status must NOT pretend peer confirmed reading
  assert.equal(shouldShowConfirmedReadReceipt('read_local'), false);
  assert.equal(shouldShowConfirmedReadReceipt('sent_local'), false);
  assert.equal(shouldShowConfirmedReadReceipt('sending'), false);
  assert.equal(shouldShowConfirmedReadReceipt('failed'), false);
});

test('Delivery status labels match SUNGA discussion UI strictly', () => {
  assert.equal(formatDeliveryStatusLabel('sending'), 'Envoi…');
  assert.equal(formatDeliveryStatusLabel('read_by_peer'), 'Lu');
  assert.equal(formatDeliveryStatusLabel('failed'), 'Échec · Réessayer');
});

test('Role label formatter normalizes provider/client roles cleanly', () => {
  assert.equal(formatParticipantRoleLabel('Prestataire SUNGA'), 'Prestataire');
  assert.equal(formatParticipantRoleLabel('Client SUNGA'), 'Client');
  assert.equal(formatParticipantRoleLabel('provider'), 'Prestataire');
  assert.equal(formatParticipantRoleLabel('client'), 'Client');
  assert.equal(formatParticipantRoleLabel('Électricien'), 'Électricien');
  assert.equal(formatParticipantRoleLabel(''), '');
});

test('Message bubble time formats ISO dates cleanly as HH:MM', () => {
  const iso = new Date(2026, 11, 27, 9, 12, 0).toISOString();
  assert.equal(formatMessageBubbleTime({ createdAt: iso, timestamp: 'Hier' }), '09:12');
  assert.equal(formatMessageBubbleTime({ createdAt: undefined, timestamp: '14:30' }), '14:30');
});

test('mapSupabaseConversationToUi never outputs "Utilisateur SUNGA" and picks ONLY the other participant', () => {
  const conv = mapSupabaseConversationToUi({
    conversation: {
      id: CONV_ID,
      created_by: ME,
      conversation_type: 'direct',
      title: null,
      created_at: '2026-12-27T08:00:00.000Z',
      last_message_at: '2026-12-27T09:00:00.000Z',
    },
    members: [
      { conversation_id: CONV_ID, user_id: ME, joined_at: '2026-12-27T08:00:00.000Z', last_read_at: null, is_muted: false },
      { conversation_id: CONV_ID, user_id: OTHER_CLIENT, joined_at: '2026-12-27T08:00:00.000Z', last_read_at: null, is_muted: false },
    ],
    currentUserId: ME,
    userSummaries: new Map([
      [
        ME,
        {
          id: ME,
          fullName: 'Mon Propre Nom',
          initials: 'MN',
          roleLabel: 'Prestataire SUNGA',
          isVerified: true,
        },
      ],
    ]),
  });

  assert.equal(conv.participantUserId, OTHER_CLIENT);
  assert.notEqual(conv.participantName, 'Mon Propre Nom');
  assert.notEqual(conv.participantName, 'Utilisateur SUNGA');
  assert.equal(conv.participantName, 'Contact');
  assert.equal(isUnresolvedParticipantPlaceholder(conv.participantName), true);
});

test('Adapter ignores current user row if RPC erroneously returns self, and never emits "Utilisateur SUNGA"', async () => {
  const buildSelect = (table: string) => {
    const source: Record<string, unknown>[] =
      table === 'conversations'
        ? [
            {
              id: CONV_ID,
              created_by: ME,
              conversation_type: 'direct',
              title: null,
              created_at: '2026-12-27T08:00:00.000Z',
              last_message_at: '2026-12-27T09:00:00.000Z',
            },
          ]
        : table === 'conversation_members'
          ? [
              { conversation_id: CONV_ID, user_id: ME, joined_at: '2026-12-27T08:00:00.000Z', last_read_at: null, is_muted: false },
              { conversation_id: CONV_ID, user_id: OTHER_CLIENT, joined_at: '2026-12-27T08:00:00.000Z', last_read_at: null, is_muted: false },
            ]
          : [];
    const chain = {
      select: () => chain,
      eq: () => chain,
      in: () => chain,
      is: () => chain,
      lt: () => chain,
      order: () => chain,
      async limit() {
        return { data: source, error: null };
      },
    };
    return chain;
  };

  const client: SupabaseChatClientLike = {
    auth: {
      getSession: async () => ({
        data: { session: { user: { id: ME } } },
        error: null,
      }),
    },
    from: (table: string) => buildSelect(table),
    async rpc() {
      return {
        data: [
          {
            conversation_id: CONV_ID,
            user_id: ME,
            account_type: 'provider',
            first_name: 'Moi',
            last_name: 'Même',
            display_name: 'Mon Atelier',
            avatar_path: null,
            commune: 'Gombe',
            neighborhood: null,
            is_verified: true,
          },
          {
            conversation_id: CONV_ID,
            user_id: OTHER_CLIENT,
            account_type: 'client',
            first_name: 'Céline',
            last_name: 'Tshisekedi',
            display_name: null,
            avatar_path: `${OTHER_CLIENT}/photo.webp`,
            commune: 'Ngaliema',
            neighborhood: null,
            is_verified: false,
          },
        ],
        error: null,
      };
    },
    storage: {
      from: () => ({
        upload: async () => ({ data: null, error: null }),
        createSignedUrl: async () => ({ data: { signedUrl: null }, error: null }),
        remove: async () => ({ data: null, error: null }),
      }),
    },
  };

  const adapter = createSupabaseChatAdapter(() => client);
  const res = await adapter.loadConversations({ currentUserId: ME });
  assert.equal(res.success, true);
  assert.equal(res.data?.length, 1);
  assert.equal(res.data?.[0].participantUserId, OTHER_CLIENT);
  assert.equal(res.data?.[0].participantName, 'Céline Tshisekedi');
  assert.equal(res.data?.[0].participantRole, 'Client SUNGA');
  assert.equal(formatParticipantRoleLabel(res.data?.[0].participantRole), 'Client');
  assert.match(res.data?.[0].avatarUrl ?? '', new RegExp(`${OTHER_CLIENT}/photo\\.webp$`));
});

test('SQL RPC migration draft for chat participants never selects or returns email or phone', () => {
  const migrationPath = path.join(
    process.cwd(),
    'supabase/migrations/20261226_chat_participants_and_verification_valid_until_draft.sql',
  );
  const sql = fs.readFileSync(migrationPath, 'utf8');
  const fnStart = sql.indexOf('CREATE OR REPLACE FUNCTION public.get_conversation_participants');
  assert.ok(fnStart !== -1, 'get_conversation_participants RPC missing');
  const fnEnd = sql.indexOf('$$;', fnStart);
  const fnBody = sql.slice(fnStart, fnEnd);

  assert.match(fnBody, /cm\.user_id\s*<>\s*v_uid/);
  assert.match(fnBody, /FROM public\.conversation_members self_cm/);
  assert.doesNotMatch(fnBody, /\bemail\b/i);
  assert.doesNotMatch(fnBody, /\bphone/i);
});

test('Discussion UI source files never contain "Utilisateur SUNGA"', () => {
  const filesToCheck = [
    'src/chat/supabaseChatAdapter.ts',
    'src/components/main/WebChatConversationView.tsx',
    'src/components/main/WebMessageBubble.tsx',
    'src/components/main/WebConversationItem.tsx',
    'src/components/main/WebChatScreen.tsx',
    'src/components/main/ChatCorrespondentPanel.tsx',
  ];

  for (const rel of filesToCheck) {
    const content = fs.readFileSync(path.join(process.cwd(), rel), 'utf8');
    assert.equal(
      content.includes('Utilisateur SUNGA'),
      false,
      `${rel} must not display "Utilisateur SUNGA"`,
    );
  }
});
