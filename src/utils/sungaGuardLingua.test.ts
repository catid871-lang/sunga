import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyMessageTranslationRealtimeEvent,
  ChatRealtimeChannelLike,
  ChatRealtimeClientLike,
  createClientRequestId,
  createSupabaseChatAdapter,
  createSupabaseChatRealtimeAdapter,
  explainGuardRuleCodes,
  formatHumanSuspensionDuration,
  formatSuspensionRemaining,
  formatViolationCountLabel,
  getGuardBlockedUserMessage,
  getGuardNetworkErrorMessage,
  getGuardNoticeLines,
  getGuardSuspendedLines,
  getGuardSuspendedUserMessage,
  getSuspensionRemainingMs,
  isMessagingSuspended,
  isValidUuid,
  mergeMessageTranslations,
  parseSubmitGuardedMessageResponse,
  resolveDisplayedMessageText,
  SupabaseChatClientLike,
  SupabaseMessageTranslationRow,
} from '../chat';
import { CHAT_STORAGE_BUCKET } from '../chat/chatAttachmentUtils';

const USER_A = '11111111-1111-4111-8111-111111111111';
const USER_B = '22222222-2222-4222-8222-222222222222';
const CONV_1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const MSG_1 = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const MSG_2 = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const REQ_1 = '99999999-9999-4999-8999-999999999999';

function createGuardMockClient(options: {
  rpcImpl: (
    fnName: string,
    args?: Record<string, unknown>,
  ) => Promise<{ data: unknown; error: { message: string; code?: string } | null }>;
  translations?: SupabaseMessageTranslationRow[];
}) {
  const rpcCalls: Array<{ fnName: string; args?: Record<string, unknown> }> = [];
  const forbiddenOps: string[] = [];

  const client: SupabaseChatClientLike = {
    auth: {
      async getSession() {
        return { data: { session: { user: { id: USER_A } } }, error: null };
      },
    },
    from(table: string) {
      const filters: Array<(row: Record<string, unknown>) => boolean> = [];
      const chain = {
        select() {
          return chain;
        },
        eq(col: string, val: unknown) {
          filters.push((row) => row[col] === val);
          return chain;
        },
        in(col: string, vals: readonly unknown[]) {
          const set = new Set(vals);
          filters.push((row) => set.has(row[col]));
          return chain;
        },
        async limit(count: number) {
          if (table === 'message_translations') {
            const source = (options.translations ?? []) as unknown as Record<string, unknown>[];
            const rows = source.filter((row) => filters.every((fn) => fn(row)));
            return { data: rows.slice(0, count), error: null };
          }
          return { data: [], error: null };
        },
        insert() {
          forbiddenOps.push(`INSERT:${table}`);
          throw new Error(`Forbidden direct INSERT on ${table}`);
        },
        update() {
          forbiddenOps.push(`UPDATE:${table}`);
          throw new Error(`Forbidden direct UPDATE on ${table}`);
        },
      };
      return chain;
    },
    async rpc(fnName: string, args?: Record<string, unknown>) {
      rpcCalls.push({ fnName, args });
      return options.rpcImpl(fnName, args);
    },
    storage: {
      from(bucket: string) {
        return {
          async upload() {
            forbiddenOps.push(`UPLOAD:${bucket}`);
            throw new Error(`Forbidden direct upload to ${bucket}`);
          },
          async createSignedUrl(path: string) {
            return {
              data: {
                signedUrl: `https://example.supabase.co/storage/v1/object/sign/${CHAT_STORAGE_BUCKET}/${path}?token=ok`,
              },
              error: null,
            };
          },
          async remove() {
            return { data: [], error: null };
          },
        };
      },
    },
  };

  return { client, rpcCalls, forbiddenOps };
}

test('SUNGA GUARD 1: envoi autorisé (sent) via submit_guarded_message sans INSERT direct', async () => {
  const mock = createGuardMockClient({
    rpcImpl: async () => ({
      data: {
        status: 'sent',
        message_id: MSG_1,
        conversation_id: CONV_1,
        sender_id: USER_A,
        body: 'Bonjour, je suis disponible demain matin.',
        created_at: '2026-12-25T10:00:00.000Z',
        reply_to: null,
      },
      error: null,
    }),
  });
  const adapter = createSupabaseChatAdapter(() => mock.client);
  const res = await adapter.sendMessage({
    conversationId: CONV_1,
    senderId: USER_A,
    body: 'Bonjour, je suis disponible demain matin.',
    clientRequestId: REQ_1,
  });

  assert.equal(res.success, true);
  assert.equal(res.data?.id, MSG_1);
  assert.equal(res.data?.deliveryStatus, 'sent_server');
  assert.equal(mock.forbiddenOps.length, 0);
  assert.deepEqual(mock.rpcCalls, [
    {
      fnName: 'submit_guarded_message',
      args: {
        p_conversation_id: CONV_1,
        p_body: 'Bonjour, je suis disponible demain matin.',
        p_client_request_id: REQ_1,
        p_reply_to: null,
      },
    },
  ]);
});

test('SUNGA GUARD 2: message bloqué avec texte humain sans jargon ni code technique', async () => {
  const mock = createGuardMockClient({
    rpcImpl: async () => ({
      data: {
        status: 'blocked_by_guard',
        rule_codes: ['external_contact_sharing_not_allowed'],
        violations_30d: 1,
        message: 'blocked_by_guard: external_contact_sharing_not_allowed (rule_codes)',
      },
      error: null,
    }),
  });
  const adapter = createSupabaseChatAdapter(() => mock.client);
  const res = await adapter.sendMessage({
    conversationId: CONV_1,
    senderId: USER_A,
    body: 'Regarde ici https://exemple.com',
  });

  assert.equal(res.success, false);
  assert.equal(res.errorCode, 'GUARD_BLOCKED');
  assert.equal(res.data, undefined);
  const userMsg = res.guardBlock?.message ?? '';
  assert.equal(
    userMsg,
    'Ce message contient des coordonnées ou des informations permettant de contacter quelqu’un en dehors de SUNGA.\nPour ta sécurité, les échanges doivent rester sur SUNGA.\nTon message a été conservé. Tu peux le modifier et réessayer.',
  );
  assert.doesNotMatch(userMsg, /external_contact_sharing_not_allowed|blocked_by_guard|rule_codes|infraction|GUARD/i);
  // Les métadonnées techniques restent uniquement en interne.
  assert.deepEqual(res.guardBlock?.ruleCodes, ['external_contact_sharing_not_allowed']);
  assert.equal(res.guardBlock?.violations30d, 1);
});

test('SUNGA GUARD 3: numéro de téléphone bloqué avec message humain conservant le brouillon', async () => {
  const mock = createGuardMockClient({
    rpcImpl: async () => ({
      data: {
        status: 'blocked_by_guard',
        rule_codes: ['phone_number'],
        violations_30d: 2,
      },
      error: null,
    }),
  });
  const adapter = createSupabaseChatAdapter(() => mock.client);
  const res = await adapter.sendMessage({
    conversationId: CONV_1,
    senderId: USER_A,
    body: 'Appelle-moi au +243 81 000 0000',
  });

  assert.equal(res.success, false);
  assert.equal(res.errorCode, 'GUARD_BLOCKED');
  const userMsg = res.guardBlock?.message ?? '';
  assert.equal(
    userMsg,
    'Nous avons remarqué plusieurs tentatives de partage de coordonnées ou de contacts externes.\nMerci de respecter cette règle. Si cela continue, tu ne pourras temporairement plus envoyer de messages.',
  );
  assert.doesNotMatch(userMsg, /phone_number|blocked_by_guard|rule_codes|infraction|30 derniers jours/i);
  assert.equal(res.guardBlock?.violations30d, 2);
});

test('SUNGA GUARD 4: mention de plateforme externe bloquée (code interne conservé, UX humaine)', async () => {
  const explanation = explainGuardRuleCodes(['whatsapp', 'external_platform']);
  assert.match(explanation, /WhatsApp/i);
  assert.match(explanation, /plateforme externe/i);

  const mock = createGuardMockClient({
    rpcImpl: async () => ({
      data: {
        status: 'blocked_by_guard',
        rule_codes: ['whatsapp'],
        violations_30d: 3,
      },
      error: null,
    }),
  });
  const adapter = createSupabaseChatAdapter(() => mock.client);
  const res = await adapter.sendMessage({
    conversationId: CONV_1,
    senderId: USER_A,
    body: 'Écris-moi sur WhatsApp',
  });

  assert.equal(res.success, false);
  assert.equal(res.errorCode, 'GUARD_BLOCKED');
  assert.deepEqual(res.guardBlock?.ruleCodes, ['whatsapp']);
  assert.doesNotMatch(res.guardBlock?.message ?? '', /whatsapp|rule_codes|blocked_by_guard|infraction/i);
});

test('SUNGA GUARD 5: avertissements localisés sans jargon ni compteur technique', () => {
  // Helper interne préservé pour la logique interne uniquement
  assert.equal(formatViolationCountLabel(4), '4 infractions sur les 30 derniers jours');
  assert.equal(formatViolationCountLabel(null), null);

  // UX utilisateur : aucune mention de compteur ni code interne dans aucune langue
  for (const lang of ['fr', 'en', 'ln', 'kg', 'sw', 'lua', 'es', 'pt', 'de', 'ar']) {
    const blocked = getGuardBlockedUserMessage(lang, 1);
    const warning = getGuardBlockedUserMessage(lang, 4);
    const netErr = getGuardNetworkErrorMessage(lang);
    assert.ok(blocked.length > 10);
    assert.ok(warning.length > 10);
    assert.doesNotMatch(
      `${blocked}\n${warning}\n${netErr}`,
      /external_contact_sharing_not_allowed|blocked_by_guard|rule_codes|messaging_suspended|infraction|\bGUARD\b/i,
    );
  }
  assert.equal(getGuardNoticeLines('fr', 1).length, 3);
  assert.equal(getGuardNoticeLines('fr', 4).length, 2);
});

test('SUNGA GUARD 6: cinquième violation et suspension respectant la durée réelle de Supabase', async () => {
  const nowMs = Date.now();
  const oneHourIso = new Date(nowMs + 60 * 60 * 1000).toISOString();
  const twoHoursIso = new Date(nowMs + 2 * 3600 * 1000).toISOString();

  assert.equal(formatHumanSuspensionDuration(oneHourIso, 'fr', nowMs), 'une heure');
  assert.equal(
    getGuardSuspendedUserMessage(oneHourIso, 'fr', nowMs),
    'Tu as envoyé plusieurs messages qui ne respectent pas les règles de SUNGA.\nTu pourras reprendre tes conversations dans une heure.',
  );
  // Si la durée backend manque, aucune durée inventée
  assert.equal(formatHumanSuspensionDuration('', 'fr', nowMs), null);
  assert.doesNotMatch(getGuardSuspendedLines('', 'fr', nowMs)[1], /une heure|minute|heure/i);

  const mock = createGuardMockClient({
    rpcImpl: async () => ({
      data: {
        status: 'messaging_suspended',
        rule_codes: ['phone_number'],
        violations_30d: 5,
        suspended_until: twoHoursIso,
      },
      error: null,
    }),
  });
  const adapter = createSupabaseChatAdapter(() => mock.client);
  const res = await adapter.sendMessage({
    conversationId: CONV_1,
    senderId: USER_A,
    body: 'Contact hors plateforme',
  });

  assert.equal(res.success, false);
  assert.equal(res.errorCode, 'MESSAGING_SUSPENDED');
  assert.equal(res.guardSuspension?.suspendedUntil, twoHoursIso);
  assert.equal(res.guardSuspension?.violations30d, 5);
  assert.match(res.guardSuspension?.message ?? '', /2 heures/);
  assert.doesNotMatch(res.guardSuspension?.message ?? '', /messaging_suspended|rule_codes|infraction|GUARD/i);
  assert.equal(isMessagingSuspended(twoHoursIso), true);
  assert.ok(formatSuspensionRemaining(getSuspensionRemainingMs(twoHoursIso)).includes('h'));
});

test('SUNGA GUARD 7: message non transmis après blocage (aucun INSERT ni donnée retournée)', async () => {
  const mock = createGuardMockClient({
    rpcImpl: async () => ({
      data: {
        status: 'blocked_by_guard',
        rule_codes: ['external_link'],
        violations_30d: 1,
      },
      error: null,
    }),
  });
  const adapter = createSupabaseChatAdapter(() => mock.client);
  const res = await adapter.sendMessage({
    conversationId: CONV_1,
    senderId: USER_A,
    body: 'https://hors-sunga.example',
  });

  assert.equal(res.success, false);
  assert.equal(res.data, undefined);
  assert.equal(mock.forbiddenOps.length, 0);
});

test('SUNGA GUARD 8: erreur réseau traitée séparément sans sanction ni mot infraction', async () => {
  const mock = createGuardMockClient({
    rpcImpl: async () => ({
      data: null,
      error: { message: 'Failed to fetch' },
    }),
  });
  const adapter = createSupabaseChatAdapter(() => mock.client);
  const res = await adapter.sendMessage({
    conversationId: CONV_1,
    senderId: USER_A,
    body: 'Bonjour',
    clientRequestId: REQ_1,
  });

  assert.equal(res.success, false);
  assert.equal(res.errorCode, 'NETWORK_ERROR');
  assert.equal(res.guardBlock, undefined);
  assert.equal(res.guardSuspension, undefined);
  assert.equal(res.clientRequestId, REQ_1);
  assert.doesNotMatch(getGuardNetworkErrorMessage('fr'), /infraction|rule_codes|GUARD/i);
  // Une réponse RPC invalide ne doit jamais fabriquer une sanction
  assert.equal(parseSubmitGuardedMessageResponse({ unexpected: true }), null);
});

test('SUNGA GUARD 9: récupération après expiration de la suspension', async () => {
  const pastIso = new Date(Date.now() - 5000).toISOString();
  assert.equal(isMessagingSuspended(pastIso), false);
  assert.equal(getSuspensionRemainingMs(pastIso), 0);

  const mock = createGuardMockClient({
    rpcImpl: async () => ({
      data: {
        status: 'sent',
        message_id: MSG_2,
        conversation_id: CONV_1,
        sender_id: USER_A,
        body: 'Message conforme après reprise',
        created_at: '2026-12-25T12:00:00.000Z',
      },
      error: null,
    }),
  });
  const adapter = createSupabaseChatAdapter(() => mock.client);
  const res = await adapter.sendMessage({
    conversationId: CONV_1,
    senderId: USER_A,
    body: 'Message conforme après reprise',
  });
  assert.equal(res.success, true);
  assert.equal(res.data?.id, MSG_2);
});

test('SUNGA LINGUA 10, 11 & 12: traduction disponible, absente, et bascule original/traduction', async () => {
  const rows: SupabaseMessageTranslationRow[] = [
    {
      message_id: MSG_1,
      recipient_id: USER_A,
      target_language: 'fr',
      translated_body: 'Bonjour, je suis disponible.',
      provider: 'sunga-lingua',
      created_at: '2026-12-25T10:01:00.000Z',
    },
    {
      // Traduction appartenant à un autre destinataire : doit être ignorée
      message_id: MSG_2,
      recipient_id: USER_B,
      target_language: 'fr',
      translated_body: 'Ne doit pas apparaître',
      provider: 'sunga-lingua',
      created_at: '2026-12-25T10:02:00.000Z',
    },
  ];
  const mock = createGuardMockClient({
    rpcImpl: async () => ({ data: null, error: null }),
    translations: rows,
  });
  const adapter = createSupabaseChatAdapter(() => mock.client);
  const loaded = await adapter.loadMessageTranslations!({
    messageIds: [MSG_1, MSG_2],
    currentUserId: USER_A,
    targetLanguage: 'fr',
  });

  assert.equal(loaded.success, true);
  assert.ok(loaded.data?.[MSG_1]);
  assert.equal(loaded.data?.[MSG_2], undefined);

  // 10. Traduction disponible affichée par défaut
  const translatedView = resolveDisplayedMessageText({
    originalText: 'Mbote, nazali disponible.',
    translation: loaded.data![MSG_1],
    showOriginal: false,
  });
  assert.equal(translatedView.text, 'Bonjour, je suis disponible.');
  assert.equal(translatedView.isTranslated, true);
  assert.equal(translatedView.canToggleOriginal, true);

  // 12. Consultation du texte original puis retour à la traduction
  const originalView = resolveDisplayedMessageText({
    originalText: 'Mbote, nazali disponible.',
    translation: loaded.data![MSG_1],
    showOriginal: true,
  });
  assert.equal(originalView.text, 'Mbote, nazali disponible.');
  assert.equal(originalView.isTranslated, false);
  assert.equal(originalView.canToggleOriginal, true);

  // 11. Traduction absente : texte original intact sans simulation ni bouton
  const absentView = resolveDisplayedMessageText({
    originalText: 'Message sans traduction',
    translation: null,
    showOriginal: false,
  });
  assert.equal(absentView.text, 'Message sans traduction');
  assert.equal(absentView.isTranslated, false);
  assert.equal(absentView.canToggleOriginal, false);

  // Filtrage strict par langue du destinataire
  const wrongLang = mergeMessageTranslations({}, rows, USER_A, 'en');
  assert.deepEqual(wrongLang, {});
});

test('SUNGA LINGUA 13: reconnexion Realtime et réconciliation des traductions', async () => {
  let forceError = true;
  let capturedCallback:
    | ((payload: {
        eventType: 'INSERT' | 'UPDATE' | 'DELETE';
        new?: Record<string, unknown>;
        old?: Record<string, unknown>;
      }) => void)
    | undefined;

  const fakeChannel: ChatRealtimeChannelLike = {
    on(_type, filter, cb) {
      if (filter.table === 'message_translations') {
        assert.equal(filter.filter, `recipient_id=eq.${USER_A}`);
        capturedCallback = cb;
      }
      return fakeChannel;
    },
    subscribe(cb) {
      if (forceError) {
        forceError = false;
        cb?.('CHANNEL_ERROR', new Error('Network lost'));
      } else {
        cb?.('SUBSCRIBED');
      }
      return fakeChannel;
    },
  };
  const fakeClient: ChatRealtimeClientLike = {
    channel: () => fakeChannel,
    removeChannel: () => {},
  };

  const rt = createSupabaseChatRealtimeAdapter(() => fakeClient);
  const statuses: string[] = [];
  let map = {};

  const handle = rt.subscribeToMessageTranslations!({
    recipientId: USER_A,
    reconnectBaseDelayMs: 5,
    maxReconnectAttempts: 1,
    onStatusChange: (status) => statuses.push(status),
    onEvent: (ev) => {
      map = applyMessageTranslationRealtimeEvent(
        map,
        ev.eventType,
        ev.record,
        USER_A,
        'fr',
      );
    },
  });

  await new Promise((r) => setTimeout(r, 30));
  assert.ok(statuses.includes('reconnecting'));
  assert.ok(statuses.includes('subscribed'));

  capturedCallback?.({
    eventType: 'INSERT',
    new: {
      message_id: MSG_1,
      recipient_id: USER_A,
      target_language: 'fr',
      translated_body: 'Oui.',
      provider: 'sunga-lingua',
      created_at: '2026-12-25T10:05:00.000Z',
    },
  });
  assert.equal((map as Record<string, { translatedBody: string }>)[MSG_1]?.translatedBody, 'Oui.');

  // Mise à jour de même longueur : ne doit pas être ignorée par la déduplication
  capturedCallback?.({
    eventType: 'UPDATE',
    new: {
      message_id: MSG_1,
      recipient_id: USER_A,
      target_language: 'fr',
      translated_body: 'Non.',
      provider: 'sunga-lingua',
      created_at: '2026-12-25T10:05:00.000Z',
    },
  });
  assert.equal((map as Record<string, { translatedBody: string }>)[MSG_1]?.translatedBody, 'Non.');

  // Doublon exact ignoré sans erreur
  capturedCallback?.({
    eventType: 'UPDATE',
    new: {
      message_id: MSG_1,
      recipient_id: USER_A,
      target_language: 'fr',
      translated_body: 'Non.',
      provider: 'sunga-lingua',
      created_at: '2026-12-25T10:05:00.000Z',
    },
  });
  assert.equal((map as Record<string, { translatedBody: string }>)[MSG_1]?.translatedBody, 'Non.');

  capturedCallback?.({
    eventType: 'DELETE',
    old: {
      message_id: MSG_1,
      recipient_id: USER_A,
    },
  });
  assert.equal((map as Record<string, unknown>)[MSG_1], undefined);

  handle.unsubscribe();
});

test('SUNGA GUARD 14: protection contre le double envoi (idempotence p_client_request_id)', async () => {
  const generated = createClientRequestId();
  assert.equal(isValidUuid(generated), true);

  let attempt = 0;
  const mock = createGuardMockClient({
    rpcImpl: async () => {
      attempt += 1;
      if (attempt === 1) {
        return { data: null, error: { message: 'Failed to fetch' } };
      }
      return {
        data: {
          status: 'sent',
          message_id: MSG_1,
          conversation_id: CONV_1,
          sender_id: USER_A,
          body: 'Confirmation de rendez-vous',
          created_at: '2026-12-25T10:10:00.000Z',
        },
        error: null,
      };
    },
  });
  const adapter = createSupabaseChatAdapter(() => mock.client);

  // Première tentative échoue sur erreur réseau
  const first = await adapter.sendMessage({
    conversationId: CONV_1,
    senderId: USER_A,
    body: 'Confirmation de rendez-vous',
    clientRequestId: generated,
  });
  assert.equal(first.success, false);
  assert.equal(first.errorCode, 'NETWORK_ERROR');

  // Reprise technique avec EXACTEMENT le même p_client_request_id
  const retry = await adapter.sendMessage({
    conversationId: CONV_1,
    senderId: USER_A,
    body: 'Confirmation de rendez-vous',
    clientRequestId: first.clientRequestId,
  });
  assert.equal(retry.success, true);
  assert.equal(
    mock.rpcCalls[0]?.args?.p_client_request_id,
    mock.rpcCalls[1]?.args?.p_client_request_id,
  );
  assert.equal(mock.rpcCalls[0]?.args?.p_client_request_id, generated);
});
