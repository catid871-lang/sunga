import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  ALLOWED_CAYO_AI_LANGUAGES,
  ALLOWED_CAYO_AI_TONES,
  assertCayoAiProviderScope,
  CAYO_AI_FUTURE_FEATURES,
  CAYO_AI_LANGUAGES,
  CAYO_AI_TABLES,
  CAYO_AI_TONES,
  classifyCayoAiSupabaseError,
  computeCayoAiStats,
  createDefaultCayoAiProfile,
  createDefaultCayoAiSettings,
  getHandoffReasonLabel,
  isValidCayoAiUuid,
  mapCayoAiConversationSettingRow,
  mapCayoAiFeedbackRow,
  mapCayoAiGroupRow,
  mapCayoAiKnowledgeRow,
  mapCayoAiProfileRow,
  mapCayoAiRunRow,
  mapCayoAiSettingsRow,
  normalizeCayoAiResponseLanguage,
  normalizeCayoAiTone,
  resolveConversationCayoAiState,
  validateCayoAiFeedbackInput,
  validateCayoAiGroupName,
  validateCayoAiKnowledgeInput,
  validateCayoAiProfileInput,
} from './cayoAiRules';
import {
  CayoAiSupabaseClientLike,
  CayoAiSupabaseQueryBuilder,
  createCayoAiGroup,
  createCayoAiKnowledgeItem,
  deleteCayoAiGroup,
  fetchCayoAiSnapshot,
  saveCayoAiProfile,
  saveCayoAiSettings,
  setCayoAiGroupConversations,
  submitCayoAiFeedback,
  updateCayoAiGroup,
  upsertCayoAiConversationSetting,
} from './cayoAiService';
import { CayoAiControlCenter } from './components/CayoAiControlCenter';
import {
  CayoAiConversationSetting,
  CayoAiGroup,
  CayoAiGroupConversationLink,
} from './cayoAiTypes';
import { UseCayoAiReturn } from './useCayoAi';

interface RecordedCall {
  table: string;
  op: string;
  eqs: Array<[string, unknown]>;
  payload?: unknown;
  options?: unknown;
}

function createFakeSupabaseClient(options?: {
  responses?: Record<string, { data: unknown; error: { code?: string; message?: string } | null }>;
  recorded?: RecordedCall[];
}): CayoAiSupabaseClientLike {
  const recorded = options?.recorded ?? [];
  const responses = options?.responses ?? {};

  return {
    from(table: string): CayoAiSupabaseQueryBuilder {
      const call: RecordedCall = { table, op: 'select', eqs: [] };
      recorded.push(call);

      const getResult = () =>
        responses[table] ?? {
          data: [],
          error: null,
        };

      const builder: CayoAiSupabaseQueryBuilder = {
        select() {
          return builder;
        },
        insert(payload) {
          call.op = 'insert';
          call.payload = payload;
          return builder;
        },
        update(payload) {
          call.op = 'update';
          call.payload = payload;
          return builder;
        },
        upsert(payload, opts) {
          call.op = 'upsert';
          call.payload = payload;
          call.options = opts;
          return builder;
        },
        delete() {
          call.op = 'delete';
          return builder;
        },
        eq(column, value) {
          call.eqs.push([column, value]);
          return builder;
        },
        in() {
          return builder;
        },
        order() {
          return builder;
        },
        limit() {
          return builder;
        },
        async maybeSingle() {
          return getResult();
        },
        async single() {
          return getResult();
        },
        then(onfulfilled, onrejected) {
          return Promise.resolve(getResult()).then(onfulfilled, onrejected);
        },
      };
      return builder;
    },
  };
}

describe('Cayo AI — rules & priority resolution', () => {
  const providerId = 'prov-123';
  const activeProfile = { ...createDefaultCayoAiProfile(providerId), isActive: true };
  const inactiveProfile = createDefaultCayoAiProfile(providerId);
  const defaultSettingsOff = createDefaultCayoAiSettings(providerId);
  const defaultSettingsOn = {
    ...createDefaultCayoAiSettings(providerId),
    default_new_conversations: true,
    default_new_conversations_since: '2026-12-20T00:00:00.000Z',
  };

  const enabledGroup: CayoAiGroup = {
    id: 'grp-vip',
    providerId,
    name: 'VIP',
    isEnabled: true,
    createdAt: null,
    updatedAt: null,
  };
  const disabledGroup: CayoAiGroup = {
    id: 'grp-paused',
    providerId,
    name: 'Anciens',
    isEnabled: false,
    createdAt: null,
    updatedAt: null,
  };

  it('returns inactive when no rule applies', () => {
    const state = resolveConversationCayoAiState({
      conversationId: 'conv-1',
      profile: activeProfile,
      settings: defaultSettingsOff,
      groups: [],
      groupLinks: [],
      conversationSettings: [],
    });
    assert.equal(state.effectiveStatus, 'inactive');
    assert.equal(state.isAiActiveForConversation, false);
    assert.equal(state.source, 'none');
  });

  it('activates new conversations when default_new_conversations is enabled and respects since timestamp', () => {
    const state = resolveConversationCayoAiState({
      conversationId: 'conv-new',
      profile: activeProfile,
      settings: defaultSettingsOn,
      groups: [],
      groupLinks: [],
      conversationSettings: [],
      conversationCreatedAt: '2026-12-21T10:00:00.000Z',
    });
    assert.equal(state.effectiveStatus, 'active');
    assert.equal(state.isAiActiveForConversation, true);
    assert.equal(state.source, 'default_new');

    const olderConvState = resolveConversationCayoAiState({
      conversationId: 'conv-old',
      profile: activeProfile,
      settings: defaultSettingsOn,
      groups: [],
      groupLinks: [],
      conversationSettings: [],
      conversationCreatedAt: '2026-12-10T10:00:00.000Z',
    });
    assert.equal(olderConvState.effectiveStatus, 'inactive');
    assert.equal(olderConvState.isAiActiveForConversation, false);
    assert.equal(olderConvState.source, 'none');
  });

  it('activates via an enabled assigned group and deactivates when all assigned groups are disabled', () => {
    const links: CayoAiGroupConversationLink[] = [
      { providerId, groupId: 'grp-vip', conversationId: 'conv-a', createdAt: null },
      { providerId, groupId: 'grp-paused', conversationId: 'conv-b', createdAt: null },
    ];
    const activeState = resolveConversationCayoAiState({
      conversationId: 'conv-a',
      profile: activeProfile,
      settings: defaultSettingsOff,
      groups: [enabledGroup, disabledGroup],
      groupLinks: links,
      conversationSettings: [],
    });
    assert.equal(activeState.effectiveStatus, 'active');
    assert.equal(activeState.source, 'group');
    assert.deepEqual(activeState.enabledGroupNames, ['VIP']);

    const disabledState = resolveConversationCayoAiState({
      conversationId: 'conv-b',
      profile: activeProfile,
      settings: defaultSettingsOn,
      groups: [enabledGroup, disabledGroup],
      groupLinks: links,
      conversationSettings: [],
    });
    assert.equal(disabledState.effectiveStatus, 'inactive');
    assert.equal(disabledState.source, 'group');
  });

  it('lets individual exclusion override an enabled group', () => {
    const links: CayoAiGroupConversationLink[] = [
      { providerId, groupId: 'grp-vip', conversationId: 'conv-excl', createdAt: null },
    ];
    const convSettings: CayoAiConversationSetting[] = [
      {
        providerId,
        conversationId: 'conv-excl',
        mode: 'enabled',
        excludedFromGroup: true,
        humanTakeover: false,
        handoffRequired: false,
        handoffReason: null,
        handoffNote: null,
        updatedAt: null,
      },
    ];
    const state = resolveConversationCayoAiState({
      conversationId: 'conv-excl',
      profile: activeProfile,
      settings: defaultSettingsOn,
      groups: [enabledGroup],
      groupLinks: links,
      conversationSettings: convSettings,
    });
    assert.equal(state.effectiveStatus, 'excluded');
    assert.equal(state.isAiActiveForConversation, false);
    assert.equal(state.source, 'conversation_excluded');
  });

  it('respects global inactive before group or conversation overrides', () => {
    const state = resolveConversationCayoAiState({
      conversationId: 'conv-1',
      profile: inactiveProfile,
      settings: defaultSettingsOn,
      groups: [enabledGroup],
      groupLinks: [{ providerId, groupId: 'grp-vip', conversationId: 'conv-1', createdAt: null }],
      conversationSettings: [
        {
          providerId,
          conversationId: 'conv-1',
          mode: 'enabled',
          excludedFromGroup: false,
          humanTakeover: false,
          handoffRequired: false,
          handoffReason: null,
          handoffNote: null,
          updatedAt: null,
        },
      ],
    });
    assert.equal(state.effectiveStatus, 'inactive');
    assert.equal(state.source, 'global_inactive');
  });

  it('prioritizes handoff_required and manual_takeover above global active/inactive and overrides', () => {
    const takeoverState = resolveConversationCayoAiState({
      conversationId: 'conv-takeover',
      profile: inactiveProfile,
      settings: defaultSettingsOff,
      groups: [enabledGroup],
      groupLinks: [],
      conversationSettings: [
        {
          providerId,
          conversationId: 'conv-takeover',
          mode: 'enabled',
          excludedFromGroup: false,
          humanTakeover: true,
          handoffRequired: false,
          handoffReason: 'manual_request',
          handoffNote: null,
          updatedAt: null,
        },
      ],
    });
    assert.equal(takeoverState.effectiveStatus, 'manual_takeover');
    assert.equal(takeoverState.isAiActiveForConversation, false);

    const handoffState = resolveConversationCayoAiState({
      conversationId: 'conv-handoff',
      profile: activeProfile,
      settings: defaultSettingsOn,
      groups: [enabledGroup],
      groupLinks: [],
      conversationSettings: [
        {
          providerId,
          conversationId: 'conv-handoff',
          mode: 'enabled',
          excludedFromGroup: false,
          humanTakeover: true,
          handoffRequired: true,
          handoffReason: 'payment',
          handoffNote: 'Acompte contesté',
          updatedAt: null,
        },
      ],
    });
    assert.equal(handoffState.effectiveStatus, 'handoff_required');
    assert.equal(handoffState.isAiActiveForConversation, false);
    assert.equal(handoffState.detail, 'Paiement');
  });

  it('maps handoff reasons clearly in French', () => {
    assert.equal(getHandoffReasonLabel('dispute'), 'Litige');
    assert.equal(getHandoffReasonLabel('complaint'), 'Réclamation');
    assert.equal(getHandoffReasonLabel('urgent'), 'Situation urgente');
    assert.equal(getHandoffReasonLabel('unauthorized_commitment'), 'Négociation / engagement');
    assert.equal(getHandoffReasonLabel('manual_request'), 'Reprise manuelle');
  });
});

describe('Cayo AI — security scope & provider isolation', () => {
  it('blocks client, visitor, unauthenticated, and cross-provider access', () => {
    assert.equal(
      assertCayoAiProviderScope({ role: 'client', authUserId: 'u-1' }).code,
      'forbidden_role',
    );
    assert.equal(
      assertCayoAiProviderScope({ role: 'provider', authUserId: 'u-1', isVisitor: true }).code,
      'forbidden_role',
    );
    assert.equal(
      assertCayoAiProviderScope({ role: 'provider', authUserId: '' }).code,
      'unauthenticated',
    );
    assert.equal(
      assertCayoAiProviderScope({
        role: 'provider',
        authUserId: 'prov-1',
        targetProviderId: 'prov-2',
      }).code,
      'cross_provider_denied',
    );
    assert.equal(
      assertCayoAiProviderScope({
        role: 'provider',
        authUserId: 'prov-1',
        targetProviderId: 'prov-1',
      }).allowed,
      true,
    );
    assert.equal(isValidCayoAiUuid('demo-provider-id'), false);
    assert.equal(isValidCayoAiUuid('prov-1'), false);
    assert.equal(isValidCayoAiUuid('550e8400-e29b-41d4-a716-446655440000'), true);
  });

  it('rejects cross-provider snapshot fetches without querying Supabase', async () => {
    const recorded: RecordedCall[] = [];
    const client = createFakeSupabaseClient({ recorded });
    const snapshot = await fetchCayoAiSnapshot(
      { role: 'provider', authUserId: 'prov-1', clientOverride: client, isConfiguredOverride: true },
      'prov-other',
    );
    assert.equal(snapshot.isRemoteConnected, false);
    assert.equal(snapshot.issues[0]?.code, 'cross_provider_denied');
    assert.equal(recorded.length, 0);
  });

  it('scopes all snapshot queries explicitly to provider_id', async () => {
    const recorded: RecordedCall[] = [];
    const client = createFakeSupabaseClient({
      recorded,
      responses: {
        [CAYO_AI_TABLES.profiles]: {
          data: {
            provider_id: 'prov-1',
            is_enabled: true,
            agent_name: 'Atelier Cayo',
            tone: 'warm',
            response_language: 'fr',
            greeting: 'Bonjour !',
          },
          error: null,
        },
        [CAYO_AI_TABLES.settings]: {
          data: {
            provider_id: 'prov-1',
            default_new_conversations: true,
            default_new_conversations_since: '2026-12-29T10:00:00.000Z',
          },
          error: null,
        },
        [CAYO_AI_TABLES.runs]: {
          data: null,
          error: { code: '42P01', message: 'relation "cayo_ai_runs" does not exist' },
        },
      },
    });

    const snapshot = await fetchCayoAiSnapshot({
      role: 'provider',
      authUserId: 'prov-1',
      clientOverride: client,
      isConfiguredOverride: true,
    });

    assert.equal(snapshot.isRemoteConnected, true);
    assert.equal(snapshot.profile.isActive, true);
    assert.equal(snapshot.profile.agent_name, 'Atelier Cayo');
    assert.equal(snapshot.profile.tone, 'warm');
    assert.equal(snapshot.profile.language, 'fr');
    assert.equal(snapshot.profile.welcomeMessage, 'Bonjour !');
    assert.equal(snapshot.settings.default_new_conversations, true);
    assert.equal(
      snapshot.settings.default_new_conversations_since,
      '2026-12-29T10:00:00.000Z',
    );
    assert.equal(recorded.length, 8);
    for (const call of recorded) {
      assert.deepEqual(call.eqs, [['provider_id', 'prov-1']]);
    }
    assert.equal(snapshot.issues.length, 1);
    assert.equal(snapshot.issues[0]?.table, 'cayo_ai_runs');
    assert.equal(snapshot.issues[0]?.code, 'missing_table');
  });
});

describe('Cayo AI — honest statistics & error classification', () => {
  it('never invents stats when runs table is unavailable or empty', () => {
    const unavailable = computeCayoAiStats({
      runs: [],
      feedback: [],
      runsAvailable: false,
    });
    assert.equal(unavailable.hasData, false);
    assert.equal(unavailable.responsesGenerated, null);
    assert.equal(unavailable.conversationsHandled, null);
    assert.equal(unavailable.handoffsToProvider, null);
    assert.equal(unavailable.responsesEvaluated, null);
    assert.equal(unavailable.processingFailures, null);

    const empty = computeCayoAiStats({ runs: [], feedback: [], runsAvailable: true });
    assert.equal(empty.hasData, false);
    assert.equal(empty.responsesGenerated, null);
  });

  it('aggregates accurate counts from real runs and feedback rows', () => {
    const summary = computeCayoAiStats({
      runsAvailable: true,
      runs: [
        {
          id: 'r1',
          providerId: 'p1',
          conversationId: 'c1',
          messageId: 'm1',
          status: 'generated',
          handoffReason: null,
          responseText: 'Bonjour',
          errorMessage: null,
          createdAt: null,
        },
        {
          id: 'r2',
          providerId: 'p1',
          conversationId: 'c1',
          messageId: 'm2',
          status: 'handoff',
          handoffReason: 'payment',
          responseText: null,
          errorMessage: null,
          createdAt: null,
        },
        {
          id: 'r3',
          providerId: 'p1',
          conversationId: 'c2',
          messageId: null,
          status: 'failed',
          handoffReason: null,
          responseText: null,
          errorMessage: 'timeout',
          createdAt: null,
        },
      ],
      feedback: [
        {
          id: 'f1',
          providerId: 'p1',
          conversationId: 'c1',
          messageId: 'm1',
          runId: 'r1',
          rating: 'helpful',
          originalResponse: 'Bonjour',
          correctedResponse: null,
          explanation: null,
          createdAt: null,
        },
      ],
    });
    assert.equal(summary.hasData, true);
    assert.equal(summary.responsesGenerated, 1);
    assert.equal(summary.conversationsHandled, 2);
    assert.equal(summary.handoffsToProvider, 1);
    assert.equal(summary.responsesEvaluated, 1);
    assert.equal(summary.processingFailures, 1);
  });

  it('classifies PostgREST/Postgres schema and RLS errors accurately', () => {
    assert.equal(classifyCayoAiSupabaseError({ code: '42P01' }, 'cayo_ai_runs').code, 'missing_table');
    assert.equal(classifyCayoAiSupabaseError({ code: 'PGRST205' }, 'cayo_ai_runs').code, 'missing_table');
    assert.equal(classifyCayoAiSupabaseError({ code: '42703', message: 'column x does not exist' }, 'cayo_ai_profiles').code, 'missing_column');
    assert.equal(classifyCayoAiSupabaseError({ code: 'PGRST204', message: 'Could not find the y column' }, 'cayo_ai_profiles').code, 'missing_column');
    assert.equal(classifyCayoAiSupabaseError({ code: '42501', message: 'row-level security' }, 'cayo_ai_groups').code, 'rls_denied');
    assert.equal(classifyCayoAiSupabaseError({ message: 'Failed to fetch' }, 'cayo_ai_groups').code, 'network_error');
  });
});

describe('Cayo AI — validators, row mappers & CRUD adapters', () => {
  it('validates user inputs cleanly', () => {
    assert.ok(
      validateCayoAiProfileInput({
        agent_name: '',
        customInstructions: '',
        welcomeMessage: '',
        handoffMessage: '',
      }),
    );
    assert.equal(
      validateCayoAiProfileInput({
        agent_name: 'Cayo AI',
        customInstructions: 'Réponds brièvement.',
        welcomeMessage: 'Bonjour !',
        handoffMessage: 'Je vous passe le prestataire.',
      }),
      null,
    );
    assert.ok(validateCayoAiGroupName('a'));
    assert.equal(validateCayoAiGroupName('VIP Gombe'), null);
    assert.ok(validateCayoAiKnowledgeInput({ title: 'X', content: 'abc' }));
    assert.equal(
      validateCayoAiKnowledgeInput({ title: 'Horaires', content: 'Lundi au samedi 8h-18h' }),
      null,
    );
    assert.equal(validateCayoAiFeedbackInput({ rating: 'helpful' }), null);
  });

  it('enforces exact Supabase tone and response_language identifiers', () => {
    assert.deepEqual([...ALLOWED_CAYO_AI_TONES], [
      'professional_friendly',
      'formal',
      'warm',
      'concise',
    ]);
    assert.deepEqual([...ALLOWED_CAYO_AI_LANGUAGES], [
      'customer_language',
      'fr',
      'en',
      'ln',
      'sw',
      'kg',
      'lua',
    ]);
    assert.deepEqual(
      CAYO_AI_TONES.map((t) => t.id),
      ['professional_friendly', 'formal', 'warm', 'concise'],
    );
    assert.deepEqual(
      CAYO_AI_LANGUAGES.map((l) => l.id),
      ['customer_language', 'fr', 'en', 'ln', 'sw', 'kg', 'lua'],
    );

    const def = createDefaultCayoAiProfile('prov-1');
    assert.equal(def.tone, 'professional_friendly');
    assert.equal(def.language, 'fr');

    assert.equal(normalizeCayoAiTone('professionnel'), 'professional_friendly');
    assert.equal(normalizeCayoAiTone('chaleureux'), 'warm');
    assert.equal(normalizeCayoAiTone('concis'), 'concise');
    assert.equal(normalizeCayoAiTone('formal'), 'formal');
    assert.equal(normalizeCayoAiTone('unexpected_value'), 'professional_friendly');

    assert.equal(normalizeCayoAiResponseLanguage('customer_language'), 'customer_language');
    assert.equal(normalizeCayoAiResponseLanguage('ln'), 'ln');
    assert.equal(normalizeCayoAiResponseLanguage('fr-FR'), 'fr');
    assert.equal(normalizeCayoAiResponseLanguage('invalid'), 'fr');
  });

  it('defensively maps backend row variants', () => {
    const mappedProfile = mapCayoAiProfileRow(
      {
        provider_id: 'p1',
        is_enabled: true,
        agent_name: 'Bot Pro',
        tone: 'concise',
        response_language: 'customer_language',
        greeting: 'Mbote !',
      },
      'p1',
    );
    assert.equal(mappedProfile.isActive, true);
    assert.equal(mappedProfile.agent_name, 'Bot Pro');
    assert.equal(mappedProfile.tone, 'concise');
    assert.equal(mappedProfile.language, 'customer_language');
    assert.equal(mappedProfile.welcomeMessage, 'Mbote !');
    const mappedSettingsOn = mapCayoAiSettingsRow(
      {
        provider_id: 'p1',
        default_new_conversations: true,
        default_new_conversations_since: '2026-12-29T08:00:00.000Z',
        created_at: '2026-12-01T00:00:00.000Z',
        updated_at: '2026-12-29T08:00:00.000Z',
      },
      'p1',
    );
    assert.equal(mappedSettingsOn.default_new_conversations, true);
    assert.equal(mappedSettingsOn.default_new_conversations_since, '2026-12-29T08:00:00.000Z');
    assert.equal(mappedSettingsOn.createdAt, '2026-12-01T00:00:00.000Z');
    assert.equal(
      mapCayoAiSettingsRow(
        {
          provider_id: 'p1',
          default_new_conversations: false,
          default_new_conversations_since: '2026-12-29T08:00:00.000Z',
        },
        'p1',
      ).default_new_conversations_since,
      null,
    );
    assert.equal(mapCayoAiGroupRow({ id: 'g1', name: 'Clients', enabled: true }, 'p1').isEnabled, true);
    const mappedConvOn = mapCayoAiConversationSettingRow(
      {
        provider_id: 'p1',
        conversation_id: 'c1',
        is_enabled: true,
        created_at: '2026-12-01T00:00:00.000Z',
        updated_at: '2026-12-29T08:00:00.000Z',
      },
      'p1',
    );
    assert.equal(mappedConvOn.isEnabled, true);
    assert.equal(mappedConvOn.mode, 'enabled');
    assert.equal(mappedConvOn.createdAt, '2026-12-01T00:00:00.000Z');

    const mappedConvOff = mapCayoAiConversationSettingRow(
      { provider_id: 'p1', conversation_id: 'c1', is_enabled: false },
      'p1',
    );
    assert.equal(mappedConvOff.isEnabled, false);
    assert.equal(mappedConvOff.mode, 'disabled');

    const mappedConvAuto = mapCayoAiConversationSettingRow(
      { provider_id: 'p1', conversation_id: 'c1' },
      'p1',
    );
    assert.equal(mappedConvAuto.isEnabled, undefined);
    assert.equal(mappedConvAuto.mode, 'auto');
    assert.equal(mapCayoAiKnowledgeRow({ id: 'k1', category: 'faq', title: 'T', content: 'C' }, 'p1').category, 'faq');
    assert.equal(mapCayoAiFeedbackRow({ id: 'f1', is_helpful: true }, 'p1').rating, 'helpful');
    assert.equal(mapCayoAiRunRow({ id: 'r1', status: 'generated', output_text: 'Hi' }, 'p1').responseText, 'Hi');
  });

  it('performs provider-scoped CRUD mutations via Supabase adapter', async () => {
    const recorded: RecordedCall[] = [];
    const client = createFakeSupabaseClient({
      recorded,
      responses: {
        [CAYO_AI_TABLES.profiles]: {
          data: {
            provider_id: 'prov-1',
            is_enabled: true,
            agent_name: 'Cayo',
            tone: 'professional_friendly',
            response_language: 'customer_language',
            greeting: 'Bienvenue',
          },
          error: null,
        },
        [CAYO_AI_TABLES.settings]: {
          data: {
            provider_id: 'prov-1',
            default_new_conversations: true,
            default_new_conversations_since: '2026-12-29T10:00:00.000Z',
          },
          error: null,
        },
        [CAYO_AI_TABLES.groups]: {
          data: { id: 'g1', provider_id: 'prov-1', name: 'VIP', is_enabled: true },
          error: null,
        },
        [CAYO_AI_TABLES.groupConversations]: { data: [], error: null },
        [CAYO_AI_TABLES.conversationSettings]: {
          data: {
            provider_id: 'prov-1',
            conversation_id: 'c1',
            is_enabled: false,
            created_at: '2026-12-29T10:00:00.000Z',
            updated_at: '2026-12-29T10:00:00.000Z',
          },
          error: null,
        },
        [CAYO_AI_TABLES.knowledge]: {
          data: { id: 'k1', provider_id: 'prov-1', category: 'faq', title: 'Délai', content: '24h ouvrées', is_active: true },
          error: null,
        },
        [CAYO_AI_TABLES.feedback]: {
          data: { id: 'f1', provider_id: 'prov-1', rating: 'not_helpful', corrected_response: 'Tarif exact' },
          error: null,
        },
      },
    });
    const deps = {
      role: 'provider' as const,
      authUserId: 'prov-1',
      clientOverride: client,
      isConfiguredOverride: true,
    };

    const p = await saveCayoAiProfile(deps, {
      isActive: true,
      agent_name: 'Cayo',
      tone: 'professionnel' as unknown as 'professional_friendly',
      language: 'customer_language',
      customInstructions: '',
      welcomeMessage: 'Bienvenue',
      handoffMessage: '',
    });
    assert.equal(p.ok, true);
    const profileUpsert = recorded.find(
      (r) => r.table === CAYO_AI_TABLES.profiles && r.op === 'upsert',
    );
    assert.ok(profileUpsert);
    const upsertPayload = profileUpsert.payload as Record<string, unknown>;
    assert.equal(upsertPayload.agent_name, 'Cayo');
    assert.equal(upsertPayload.is_enabled, true);
    assert.equal(upsertPayload.tone, 'professional_friendly');
    assert.equal(upsertPayload.response_language, 'customer_language');
    assert.equal(upsertPayload.greeting, 'Bienvenue');
    assert.equal('assistant_name' in upsertPayload, false);
    assert.equal('is_active' in upsertPayload, false);
    assert.equal('language' in upsertPayload, false);
    assert.equal('welcome_message' in upsertPayload, false);

    const sOn = await saveCayoAiSettings(deps, { default_new_conversations: true });
    assert.equal(sOn.ok, true);
    const settingsUpsertOn = recorded.find(
      (r) =>
        r.table === CAYO_AI_TABLES.settings &&
        r.op === 'upsert' &&
        (r.payload as Record<string, unknown>).default_new_conversations === true,
    );
    assert.ok(settingsUpsertOn);
    const settingsOnPayload = settingsUpsertOn.payload as Record<string, unknown>;
    assert.equal(settingsOnPayload.default_new_conversations, true);
    assert.equal(typeof settingsOnPayload.default_new_conversations_since, 'string');
    assert.ok(!Number.isNaN(Date.parse(settingsOnPayload.default_new_conversations_since as string)));
    assert.equal('auto_enable_new_conversations' in settingsOnPayload, false);

    const sOff = await saveCayoAiSettings(deps, {
      default_new_conversations: false,
      default_new_conversations_since: '2026-12-29T10:00:00.000Z',
    });
    assert.equal(sOff.ok, true);
    const settingsUpsertOff = recorded.find(
      (r) =>
        r.table === CAYO_AI_TABLES.settings &&
        r.op === 'upsert' &&
        (r.payload as Record<string, unknown>).default_new_conversations === false,
    );
    assert.ok(settingsUpsertOff);
    const settingsOffPayload = settingsUpsertOff.payload as Record<string, unknown>;
    assert.equal(settingsOffPayload.default_new_conversations, false);
    assert.equal(settingsOffPayload.default_new_conversations_since, null);
    assert.equal('auto_enable_new_conversations' in settingsOffPayload, false);

    const g = await createCayoAiGroup(deps, { name: 'VIP', isEnabled: true });
    assert.equal(g.ok, true);
    assert.equal(g.data?.id, 'g1');

    const gu = await updateCayoAiGroup(deps, 'g1', { name: 'VIP+' });
    assert.equal(gu.ok, true);

    const assign = await setCayoAiGroupConversations(deps, 'g1', ['c1', 'c2', 'c1']);
    assert.equal(assign.ok, true);
    const insertCall = recorded.find(
      (r) => r.table === CAYO_AI_TABLES.groupConversations && r.op === 'insert',
    );
    assert.equal(Array.isArray(insertCall?.payload) ? insertCall.payload.length : 0, 2);

    const csDisable = await upsertCayoAiConversationSetting(deps, 'c1', {
      mode: 'disabled',
      excludedFromGroup: true,
    });
    assert.equal(csDisable.ok, true);
    assert.equal(csDisable.data?.isEnabled, false);
    assert.equal(csDisable.data?.mode, 'disabled');
    assert.equal(csDisable.data?.excludedFromGroup, true);
    const convUpsertOff = recorded.find(
      (r) => r.table === CAYO_AI_TABLES.conversationSettings && r.op === 'upsert',
    );
    assert.ok(convUpsertOff);
    const convOffPayload = convUpsertOff.payload as Record<string, unknown>;
    assert.equal(convOffPayload.provider_id, 'prov-1');
    assert.equal(convOffPayload.conversation_id, 'c1');
    assert.equal(convOffPayload.is_enabled, false);
    assert.equal('mode' in convOffPayload, false);
    assert.equal('excluded_from_group' in convOffPayload, false);
    assert.equal('human_takeover' in convOffPayload, false);
    assert.equal('handoff_required' in convOffPayload, false);

    const csEnable = await upsertCayoAiConversationSetting(deps, 'c2', {
      mode: 'enabled',
    });
    assert.equal(csEnable.ok, true);
    const convUpsertOn = recorded.find(
      (r) =>
        r.table === CAYO_AI_TABLES.conversationSettings &&
        r.op === 'upsert' &&
        (r.payload as Record<string, unknown>).conversation_id === 'c2',
    );
    assert.ok(convUpsertOn);
    const convOnPayload = convUpsertOn.payload as Record<string, unknown>;
    assert.equal(convOnPayload.is_enabled, true);
    assert.equal('mode' in convOnPayload, false);

    const csAuto = await upsertCayoAiConversationSetting(deps, 'c3', {
      mode: 'auto',
    });
    assert.equal(csAuto.ok, true);
    assert.equal(csAuto.data?.mode, 'auto');
    const convDeleteAuto = recorded.find(
      (r) => r.table === CAYO_AI_TABLES.conversationSettings && r.op === 'delete',
    );
    assert.ok(convDeleteAuto);
    assert.deepEqual(convDeleteAuto.eqs, [
      ['provider_id', 'prov-1'],
      ['conversation_id', 'c3'],
    ]);

    const kn = await createCayoAiKnowledgeItem(deps, {
      category: 'faq',
      title: 'Délai',
      content: '24h ouvrées',
      isActive: true,
    });
    assert.equal(kn.ok, true);

    const fb = await submitCayoAiFeedback(deps, {
      conversationId: 'c1',
      messageId: 'm1',
      rating: 'not_helpful',
      correctedResponse: 'Tarif exact',
    });
    assert.equal(fb.ok, true);

    const del = await deleteCayoAiGroup(deps, 'g1');
    assert.equal(del.ok, true);
  });
});

describe('Cayo AI — Control Center SSR smoke test', () => {
  const makeMockHook = (): UseCayoAiReturn => {
    const profile = createDefaultCayoAiProfile('prov-1');
    const settings = createDefaultCayoAiSettings('prov-1');
    return {
      profile,
      settings,
      groups: [],
      groupLinks: [],
      conversationSettings: [],
      knowledge: [],
      feedback: [],
      runs: [],
      issues: [],
      isLoading: false,
      isRemoteConnected: false,
      stats: computeCayoAiStats({ runs: [], feedback: [], runsAvailable: false }),
      runsByMessageId: {},
      feedbackByMessageId: {},
      handoffConversations: [],
      getConversationState: (conversationId) =>
        resolveConversationCayoAiState({
          conversationId,
          profile,
          settings,
          groups: [],
          groupLinks: [],
          conversationSettings: [],
        }),
      refresh: async () => undefined,
      saveProfile: async () => ({ ok: true }),
      toggleGlobalActive: async () => ({ ok: true }),
      saveSettings: async () => ({ ok: true }),
      createGroup: async () => ({ ok: true }),
      updateGroup: async () => ({ ok: true }),
      deleteGroup: async () => ({ ok: true }),
      replaceGroupConversations: async () => ({ ok: true }),
      toggleConversationInGroup: async () => ({ ok: true }),
      setConversationMode: async () => ({ ok: true }),
      setConversationExcluded: async () => ({ ok: true }),
      setConversationTakeover: async () => ({ ok: true }),
      clearConversationHandoff: async () => ({ ok: true }),
      createKnowledge: async () => ({ ok: true }),
      updateKnowledge: async () => ({ ok: true }),
      deleteKnowledge: async () => ({ ok: true }),
      submitFeedback: async () => ({ ok: true }),
    };
  };

  it('renders the roadmap tab with all 6 future features clearly marked as planned', () => {
    const html = renderToStaticMarkup(
      React.createElement(CayoAiControlCenter, {
        cayoAi: makeMockHook(),
        conversations: [],
        initialTab: 'roadmap',
        onBack: () => undefined,
        onOpenConversation: () => undefined,
      }),
    );
    assert.equal(CAYO_AI_FUTURE_FEATURES.length, 6);
    for (const feature of CAYO_AI_FUTURE_FEATURES) {
      assert.match(html, new RegExp(feature.title));
    }
    assert.match(html, /Bientôt/);
  });

  it('renders honest unavailable stats state instead of invented numbers', () => {
    const html = renderToStaticMarkup(
      React.createElement(CayoAiControlCenter, {
        cayoAi: makeMockHook(),
        conversations: [],
        initialTab: 'stats',
        onBack: () => undefined,
        onOpenConversation: () => undefined,
      }),
    );
    assert.match(html, /Statistiques/);
    assert.match(html, /cayo-ai-stats-empty/);
    assert.match(html, /Aucune statistique disponible pour le moment/i);
  });
});
