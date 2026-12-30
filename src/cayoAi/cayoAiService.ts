import { getSupabaseClient, isSupabaseConfigured } from '../services/supabaseClient';
import { AuthoritativeSpaceRole } from '../spaces/shared/roleAccess';
import {
  assertCayoAiProviderScope,
  CAYO_AI_TABLES,
  classifyCayoAiSupabaseError,
  createDefaultCayoAiProfile,
  createDefaultCayoAiSettings,
  isValidCayoAiUuid,
  mapCayoAiConversationSettingRow,
  mapCayoAiFeedbackRow,
  mapCayoAiGroupLinkRow,
  mapCayoAiGroupRow,
  mapCayoAiKnowledgeRow,
  mapCayoAiProfileRow,
  mapCayoAiRunRow,
  mapCayoAiSettingsRow,
  normalizeCayoAiResponseLanguage,
  normalizeCayoAiTone,
  validateCayoAiFeedbackInput,
  validateCayoAiGroupName,
  validateCayoAiKnowledgeInput,
  validateCayoAiProfileInput,
} from './cayoAiRules';
import {
  CayoAiActionResult,
  CayoAiConversationMode,
  CayoAiConversationSetting,
  CayoAiFeedbackItem,
  CayoAiFeedbackRating,
  CayoAiGroup,
  CayoAiKnowledgeCategory,
  CayoAiKnowledgeItem,
  CayoAiProfile,
  CayoAiSettings,
  CayoAiSnapshot,
  CayoAiTableIssue,
} from './cayoAiTypes';

export interface CayoAiSupabaseQueryBuilder {
  select: (columns: string) => CayoAiSupabaseQueryBuilder;
  insert: (payload: Record<string, unknown> | Record<string, unknown>[]) => CayoAiSupabaseQueryBuilder;
  update: (payload: Record<string, unknown>) => CayoAiSupabaseQueryBuilder;
  upsert: (
    payload: Record<string, unknown>,
    options?: { onConflict?: string },
  ) => CayoAiSupabaseQueryBuilder;
  delete: () => CayoAiSupabaseQueryBuilder;
  eq: (column: string, value: unknown) => CayoAiSupabaseQueryBuilder;
  in: (column: string, values: unknown[]) => CayoAiSupabaseQueryBuilder;
  order: (column: string, options?: { ascending?: boolean }) => CayoAiSupabaseQueryBuilder;
  limit: (count: number) => CayoAiSupabaseQueryBuilder;
  maybeSingle: () => Promise<{ data: unknown; error: { code?: string; message?: string } | null }>;
  single: () => Promise<{ data: unknown; error: { code?: string; message?: string } | null }>;
  then: PromiseLike<{ data: unknown; error: { code?: string; message?: string } | null }>['then'];
}

export interface CayoAiSupabaseClientLike {
  from: (table: string) => CayoAiSupabaseQueryBuilder;
}

export interface CayoAiServiceDeps {
  role: AuthoritativeSpaceRole | null;
  authUserId?: string | null;
  isVisitor?: boolean;
  clientOverride?: CayoAiSupabaseClientLike | null;
  isConfiguredOverride?: boolean;
}

function resolveClient(deps: CayoAiServiceDeps): {
  ok: boolean;
  client?: CayoAiSupabaseClientLike;
  providerId?: string;
  error?: string;
  errorCode?: CayoAiActionResult['errorCode'];
} {
  const scope = assertCayoAiProviderScope({
    role: deps.role,
    authUserId: deps.authUserId,
    isVisitor: deps.isVisitor,
  });
  if (!scope.allowed) {
    return {
      ok: false,
      error: scope.error,
      errorCode: scope.code,
    };
  }
  const configured = deps.isConfiguredOverride ?? isSupabaseConfigured();
  if (!configured && !deps.clientOverride) {
    return {
      ok: false,
      errorCode: 'unconfigured',
      error:
        'Backend Supabase non configuré dans cet environnement. Aucune clé secrète ni donnée simulée n’est utilisée.',
    };
  }
  const client =
    deps.clientOverride ??
    (getSupabaseClient() as unknown as CayoAiSupabaseClientLike | null);
  if (!client) {
    return {
      ok: false,
      errorCode: 'unconfigured',
      error: 'Client Supabase indisponible.',
    };
  }
  const providerId = String(deps.authUserId).trim();
  if (!deps.clientOverride && !isValidCayoAiUuid(providerId)) {
    return {
      ok: false,
      errorCode: 'unauthenticated',
      error:
        'Mode démonstration actif : connectez-vous avec un compte prestataire réel pour synchroniser Cayo AI.',
    };
  }
  return {
    ok: true,
    client,
    providerId,
  };
}

function asArrayOfRecords(data: unknown): Record<string, unknown>[] {
  if (!Array.isArray(data)) return [];
  return data.filter(
    (item): item is Record<string, unknown> =>
      Boolean(item && typeof item === 'object' && !Array.isArray(item)),
  );
}

function asRecord(data: unknown): Record<string, unknown> | null {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  return data as Record<string, unknown>;
}

/**
 * Charge l'ensemble des données Cayo AI du prestataire connecté.
 * Chaque requête filtre explicitement par `provider_id = authUserId`.
 * Aucune erreur backend/schema/RLS n'est masquée : elles sont remontées dans `issues`.
 */
export async function fetchCayoAiSnapshot(
  deps: CayoAiServiceDeps,
  targetProviderId?: string,
): Promise<CayoAiSnapshot> {
  const fallbackId = String(deps.authUserId ?? '').trim();
  const baseEmpty = (issue?: CayoAiTableIssue): CayoAiSnapshot => ({
    profile: createDefaultCayoAiProfile(fallbackId),
    settings: createDefaultCayoAiSettings(fallbackId),
    groups: [],
    groupLinks: [],
    conversationSettings: [],
    knowledge: [],
    feedback: [],
    runs: [],
    isRemoteConnected: false,
    issues: issue ? [issue] : [],
    loadedAt: null,
  });

  const scope = assertCayoAiProviderScope({
    role: deps.role,
    authUserId: deps.authUserId,
    targetProviderId,
    isVisitor: deps.isVisitor,
  });
  if (!scope.allowed) {
    return baseEmpty({
      table: CAYO_AI_TABLES.profiles,
      code: scope.code ?? 'forbidden_role',
      message: scope.error ?? 'Accès refusé.',
    });
  }

  const resolved = resolveClient(deps);
  if (!resolved.ok || !resolved.client || !resolved.providerId) {
    return baseEmpty({
      table: CAYO_AI_TABLES.profiles,
      code: resolved.errorCode ?? 'unconfigured',
      message: resolved.error ?? 'Client Supabase indisponible.',
    });
  }

  const { client, providerId } = resolved;
  const issues: CayoAiTableIssue[] = [];

  const [
    profileRes,
    settingsRes,
    groupsRes,
    linksRes,
    convSettingsRes,
    knowledgeRes,
    feedbackRes,
    runsRes,
  ] = await Promise.all([
    client
      .from(CAYO_AI_TABLES.profiles)
      .select('*')
      .eq('provider_id', providerId)
      .maybeSingle(),
    client
      .from(CAYO_AI_TABLES.settings)
      .select(
        'provider_id, default_new_conversations, default_new_conversations_since, created_at, updated_at',
      )
      .eq('provider_id', providerId)
      .maybeSingle(),
    client
      .from(CAYO_AI_TABLES.groups)
      .select('*')
      .eq('provider_id', providerId)
      .order('created_at', { ascending: true }),
    client
      .from(CAYO_AI_TABLES.groupConversations)
      .select('*')
      .eq('provider_id', providerId),
    client
      .from(CAYO_AI_TABLES.conversationSettings)
      .select('provider_id, conversation_id, is_enabled, created_at, updated_at')
      .eq('provider_id', providerId),
    client
      .from(CAYO_AI_TABLES.knowledge)
      .select('*')
      .eq('provider_id', providerId)
      .order('updated_at', { ascending: false }),
    client
      .from(CAYO_AI_TABLES.feedback)
      .select('*')
      .eq('provider_id', providerId)
      .order('created_at', { ascending: false })
      .limit(100),
    client
      .from(CAYO_AI_TABLES.runs)
      .select('*')
      .eq('provider_id', providerId)
      .order('created_at', { ascending: false })
      .limit(200),
  ]);

  const recordIssue = (
    table: string,
    err: { code?: string; message?: string } | null | undefined,
  ) => {
    if (!err) return;
    const classified = classifyCayoAiSupabaseError(err, table);
    issues.push({
      table,
      code: classified.code,
      message: classified.message,
      rawCode: classified.rawCode,
    });
  };

  recordIssue(CAYO_AI_TABLES.profiles, profileRes.error);
  recordIssue(CAYO_AI_TABLES.settings, settingsRes.error);
  recordIssue(CAYO_AI_TABLES.groups, groupsRes.error);
  recordIssue(CAYO_AI_TABLES.groupConversations, linksRes.error);
  recordIssue(CAYO_AI_TABLES.conversationSettings, convSettingsRes.error);
  recordIssue(CAYO_AI_TABLES.knowledge, knowledgeRes.error);
  recordIssue(CAYO_AI_TABLES.feedback, feedbackRes.error);
  recordIssue(CAYO_AI_TABLES.runs, runsRes.error);

  const profileRow = asRecord(profileRes.data);
  const settingsRow = asRecord(settingsRes.data);

  return {
    profile: profileRow
      ? mapCayoAiProfileRow(profileRow, providerId)
      : createDefaultCayoAiProfile(providerId),
    settings: settingsRow
      ? mapCayoAiSettingsRow(settingsRow, providerId)
      : createDefaultCayoAiSettings(providerId),
    groups: asArrayOfRecords(groupsRes.data).map((row) =>
      mapCayoAiGroupRow(row, providerId),
    ),
    groupLinks: asArrayOfRecords(linksRes.data).map((row) =>
      mapCayoAiGroupLinkRow(row, providerId),
    ),
    conversationSettings: asArrayOfRecords(convSettingsRes.data).map((row) =>
      mapCayoAiConversationSettingRow(row, providerId),
    ),
    knowledge: asArrayOfRecords(knowledgeRes.data).map((row) =>
      mapCayoAiKnowledgeRow(row, providerId),
    ),
    feedback: asArrayOfRecords(feedbackRes.data).map((row) =>
      mapCayoAiFeedbackRow(row, providerId),
    ),
    runs: asArrayOfRecords(runsRes.data).map((row) =>
      mapCayoAiRunRow(row, providerId),
    ),
    isRemoteConnected: true,
    issues,
    loadedAt: new Date().toISOString(),
  };
}

export async function saveCayoAiProfile(
  deps: CayoAiServiceDeps,
  input: Omit<CayoAiProfile, 'id' | 'providerId' | 'updatedAt'>,
): Promise<CayoAiActionResult<CayoAiProfile>> {
  const validationError = validateCayoAiProfileInput(input);
  if (validationError) {
    return { ok: false, error: validationError };
  }
  const resolved = resolveClient(deps);
  if (!resolved.ok || !resolved.client || !resolved.providerId) {
    return { ok: false, error: resolved.error, errorCode: resolved.errorCode };
  }
  const { client, providerId } = resolved;
  const normalizedTone = normalizeCayoAiTone(input.tone);
  const normalizedLanguage = normalizeCayoAiResponseLanguage(input.language);
  const payload = {
    provider_id: providerId,
    is_enabled: input.isActive,
    agent_name: input.agent_name.trim(),
    tone: normalizedTone,
    response_language: normalizedLanguage,
    custom_instructions: input.customInstructions.trim(),
    greeting: input.welcomeMessage.trim(),
    handoff_message: input.handoffMessage.trim(),
    updated_at: new Date().toISOString(),
  };
  const { data, error } = await client
    .from(CAYO_AI_TABLES.profiles)
    .upsert(payload, { onConflict: 'provider_id' })
    .select('*')
    .single();
  if (error) {
    const classified = classifyCayoAiSupabaseError(error, CAYO_AI_TABLES.profiles);
    return {
      ok: false,
      error: classified.message,
      errorCode: classified.code,
      rawCode: classified.rawCode,
    };
  }
  const rec = asRecord(data);
  return {
    ok: true,
    data: rec
      ? mapCayoAiProfileRow(rec, providerId)
      : {
          ...input,
          tone: normalizedTone,
          language: normalizedLanguage,
          providerId,
          updatedAt: payload.updated_at,
        },
  };
}

export async function saveCayoAiSettings(
  deps: CayoAiServiceDeps,
  input: {
    default_new_conversations: boolean;
    default_new_conversations_since?: string | null;
  },
): Promise<CayoAiActionResult<CayoAiSettings>> {
  const resolved = resolveClient(deps);
  if (!resolved.ok || !resolved.client || !resolved.providerId) {
    return { ok: false, error: resolved.error, errorCode: resolved.errorCode };
  }
  const { client, providerId } = resolved;
  const now = new Date().toISOString();
  const enabled = Boolean(input.default_new_conversations);
  const since = enabled
    ? typeof input.default_new_conversations_since === 'string' &&
      input.default_new_conversations_since.trim().length > 0
      ? input.default_new_conversations_since.trim()
      : now
    : null;
  const payload = {
    provider_id: providerId,
    default_new_conversations: enabled,
    default_new_conversations_since: since,
    updated_at: now,
  };
  const { data, error } = await client
    .from(CAYO_AI_TABLES.settings)
    .upsert(payload, { onConflict: 'provider_id' })
    .select(
      'provider_id, default_new_conversations, default_new_conversations_since, created_at, updated_at',
    )
    .single();
  if (error) {
    const classified = classifyCayoAiSupabaseError(error, CAYO_AI_TABLES.settings);
    return {
      ok: false,
      error: classified.message,
      errorCode: classified.code,
      rawCode: classified.rawCode,
    };
  }
  const rec = asRecord(data);
  return {
    ok: true,
    data: rec
      ? mapCayoAiSettingsRow(rec, providerId)
      : {
          providerId,
          default_new_conversations: enabled,
          default_new_conversations_since: since,
          createdAt: null,
          updatedAt: payload.updated_at,
        },
  };
}

export async function createCayoAiGroup(
  deps: CayoAiServiceDeps,
  input: { name: string; isEnabled: boolean },
): Promise<CayoAiActionResult<CayoAiGroup>> {
  const nameErr = validateCayoAiGroupName(input.name);
  if (nameErr) return { ok: false, error: nameErr };
  const resolved = resolveClient(deps);
  if (!resolved.ok || !resolved.client || !resolved.providerId) {
    return { ok: false, error: resolved.error, errorCode: resolved.errorCode };
  }
  const { client, providerId } = resolved;
  const { data, error } = await client
    .from(CAYO_AI_TABLES.groups)
    .insert({
      provider_id: providerId,
      name: input.name.trim(),
      is_enabled: input.isEnabled,
    })
    .select('*')
    .single();
  if (error) {
    const classified = classifyCayoAiSupabaseError(error, CAYO_AI_TABLES.groups);
    return {
      ok: false,
      error: classified.message,
      errorCode: classified.code,
      rawCode: classified.rawCode,
    };
  }
  const rec = asRecord(data);
  return {
    ok: true,
    data: rec ? mapCayoAiGroupRow(rec, providerId) : undefined,
  };
}

export async function updateCayoAiGroup(
  deps: CayoAiServiceDeps,
  groupId: string,
  patch: { name?: string; isEnabled?: boolean },
): Promise<CayoAiActionResult<CayoAiGroup>> {
  if (patch.name !== undefined) {
    const nameErr = validateCayoAiGroupName(patch.name);
    if (nameErr) return { ok: false, error: nameErr };
  }
  const resolved = resolveClient(deps);
  if (!resolved.ok || !resolved.client || !resolved.providerId) {
    return { ok: false, error: resolved.error, errorCode: resolved.errorCode };
  }
  const { client, providerId } = resolved;
  const payload: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };
  if (patch.name !== undefined) payload.name = patch.name.trim();
  if (patch.isEnabled !== undefined) payload.is_enabled = patch.isEnabled;

  const { data, error } = await client
    .from(CAYO_AI_TABLES.groups)
    .update(payload)
    .eq('id', groupId)
    .eq('provider_id', providerId)
    .select('*')
    .single();
  if (error) {
    const classified = classifyCayoAiSupabaseError(error, CAYO_AI_TABLES.groups);
    return {
      ok: false,
      error: classified.message,
      errorCode: classified.code,
      rawCode: classified.rawCode,
    };
  }
  const rec = asRecord(data);
  return {
    ok: true,
    data: rec ? mapCayoAiGroupRow(rec, providerId) : undefined,
  };
}

export async function deleteCayoAiGroup(
  deps: CayoAiServiceDeps,
  groupId: string,
): Promise<CayoAiActionResult> {
  const resolved = resolveClient(deps);
  if (!resolved.ok || !resolved.client || !resolved.providerId) {
    return { ok: false, error: resolved.error, errorCode: resolved.errorCode };
  }
  const { client, providerId } = resolved;
  await client
    .from(CAYO_AI_TABLES.groupConversations)
    .delete()
    .eq('group_id', groupId)
    .eq('provider_id', providerId);

  const { error } = await client
    .from(CAYO_AI_TABLES.groups)
    .delete()
    .eq('id', groupId)
    .eq('provider_id', providerId);
  if (error) {
    const classified = classifyCayoAiSupabaseError(error, CAYO_AI_TABLES.groups);
    return {
      ok: false,
      error: classified.message,
      errorCode: classified.code,
      rawCode: classified.rawCode,
    };
  }
  return { ok: true };
}

export async function setCayoAiGroupConversations(
  deps: CayoAiServiceDeps,
  groupId: string,
  conversationIds: readonly string[],
): Promise<CayoAiActionResult> {
  const resolved = resolveClient(deps);
  if (!resolved.ok || !resolved.client || !resolved.providerId) {
    return { ok: false, error: resolved.error, errorCode: resolved.errorCode };
  }
  const { client, providerId } = resolved;
  const uniqueIds = Array.from(new Set(conversationIds.map((id) => id.trim()).filter(Boolean)));

  const deleteRes = await client
    .from(CAYO_AI_TABLES.groupConversations)
    .delete()
    .eq('group_id', groupId)
    .eq('provider_id', providerId);
  if (deleteRes.error) {
    const classified = classifyCayoAiSupabaseError(
      deleteRes.error,
      CAYO_AI_TABLES.groupConversations,
    );
    return {
      ok: false,
      error: classified.message,
      errorCode: classified.code,
      rawCode: classified.rawCode,
    };
  }

  if (uniqueIds.length === 0) {
    return { ok: true };
  }

  const rows = uniqueIds.map((conversationId) => ({
    provider_id: providerId,
    group_id: groupId,
    conversation_id: conversationId,
  }));
  const insertRes = await client
    .from(CAYO_AI_TABLES.groupConversations)
    .insert(rows);
  if (insertRes.error) {
    const classified = classifyCayoAiSupabaseError(
      insertRes.error,
      CAYO_AI_TABLES.groupConversations,
    );
    return {
      ok: false,
      error: classified.message,
      errorCode: classified.code,
      rawCode: classified.rawCode,
    };
  }
  return { ok: true };
}

export async function toggleConversationInCayoAiGroup(
  deps: CayoAiServiceDeps,
  groupId: string,
  conversationId: string,
  assigned: boolean,
): Promise<CayoAiActionResult> {
  const resolved = resolveClient(deps);
  if (!resolved.ok || !resolved.client || !resolved.providerId) {
    return { ok: false, error: resolved.error, errorCode: resolved.errorCode };
  }
  const { client, providerId } = resolved;
  const res = assigned
    ? await client.from(CAYO_AI_TABLES.groupConversations).insert({
        provider_id: providerId,
        group_id: groupId,
        conversation_id: conversationId,
      })
    : await client
        .from(CAYO_AI_TABLES.groupConversations)
        .delete()
        .eq('provider_id', providerId)
        .eq('group_id', groupId)
        .eq('conversation_id', conversationId);
  if (res.error) {
    const classified = classifyCayoAiSupabaseError(
      res.error,
      CAYO_AI_TABLES.groupConversations,
    );
    return {
      ok: false,
      error: classified.message,
      errorCode: classified.code,
      rawCode: classified.rawCode,
    };
  }
  return { ok: true };
}

export async function upsertCayoAiConversationSetting(
  deps: CayoAiServiceDeps,
  conversationId: string,
  patch: {
    isEnabled?: boolean;
    mode?: CayoAiConversationMode;
    excludedFromGroup?: boolean;
    humanTakeover?: boolean;
    handoffRequired?: boolean;
    handoffReason?: string | null;
    handoffNote?: string | null;
  },
): Promise<CayoAiActionResult<CayoAiConversationSetting>> {
  const resolved = resolveClient(deps);
  if (!resolved.ok || !resolved.client || !resolved.providerId) {
    return { ok: false, error: resolved.error, errorCode: resolved.errorCode };
  }
  const { client, providerId } = resolved;

  if (patch.mode === 'auto' && typeof patch.isEnabled !== 'boolean') {
    const { error } = await client
      .from(CAYO_AI_TABLES.conversationSettings)
      .delete()
      .eq('provider_id', providerId)
      .eq('conversation_id', conversationId);
    if (error) {
      const classified = classifyCayoAiSupabaseError(
        error,
        CAYO_AI_TABLES.conversationSettings,
      );
      return {
        ok: false,
        error: classified.message,
        errorCode: classified.code,
        rawCode: classified.rawCode,
      };
    }
    return {
      ok: true,
      data: {
        providerId,
        conversationId,
        mode: 'auto',
        excludedFromGroup: Boolean(patch.excludedFromGroup),
        humanTakeover: Boolean(patch.humanTakeover),
        handoffRequired: Boolean(patch.handoffRequired),
        handoffReason: patch.handoffReason ?? null,
        handoffNote: patch.handoffNote ?? null,
        createdAt: null,
        updatedAt: new Date().toISOString(),
      },
    };
  }

  let resolvedEnabled: boolean;
  if (typeof patch.isEnabled === 'boolean') {
    resolvedEnabled = patch.isEnabled;
  } else if (patch.mode === 'enabled') {
    resolvedEnabled = true;
  } else if (patch.mode === 'disabled') {
    resolvedEnabled = false;
  } else if (patch.excludedFromGroup === true || patch.humanTakeover === true) {
    resolvedEnabled = false;
  } else {
    resolvedEnabled = true;
  }

  const now = new Date().toISOString();
  const payload = {
    provider_id: providerId,
    conversation_id: conversationId,
    is_enabled: resolvedEnabled,
    updated_at: now,
  };

  const { data, error } = await client
    .from(CAYO_AI_TABLES.conversationSettings)
    .upsert(payload, { onConflict: 'provider_id,conversation_id' })
    .select('provider_id, conversation_id, is_enabled, created_at, updated_at')
    .single();
  if (error) {
    const classified = classifyCayoAiSupabaseError(
      error,
      CAYO_AI_TABLES.conversationSettings,
    );
    return {
      ok: false,
      error: classified.message,
      errorCode: classified.code,
      rawCode: classified.rawCode,
    };
  }
  const rec = asRecord(data);
  const mapped = rec
    ? mapCayoAiConversationSettingRow(rec, providerId)
    : {
        providerId,
        conversationId,
        mode: (resolvedEnabled ? 'enabled' : 'disabled') as CayoAiConversationMode,
        isEnabled: resolvedEnabled,
        excludedFromGroup: false,
        humanTakeover: false,
        handoffRequired: false,
        handoffReason: null,
        handoffNote: null,
        createdAt: null,
        updatedAt: now,
      };

  return {
    ok: true,
    data: {
      ...mapped,
      excludedFromGroup: patch.excludedFromGroup ?? mapped.excludedFromGroup,
      humanTakeover: patch.humanTakeover ?? mapped.humanTakeover,
      handoffRequired: patch.handoffRequired ?? mapped.handoffRequired,
      handoffReason:
        patch.handoffReason !== undefined ? patch.handoffReason : mapped.handoffReason,
      handoffNote:
        patch.handoffNote !== undefined ? patch.handoffNote : mapped.handoffNote,
    },
  };
}

export async function createCayoAiKnowledgeItem(
  deps: CayoAiServiceDeps,
  input: {
    category: CayoAiKnowledgeCategory;
    title: string;
    content: string;
    isActive: boolean;
  },
): Promise<CayoAiActionResult<CayoAiKnowledgeItem>> {
  const errMsg = validateCayoAiKnowledgeInput(input);
  if (errMsg) return { ok: false, error: errMsg };
  const resolved = resolveClient(deps);
  if (!resolved.ok || !resolved.client || !resolved.providerId) {
    return { ok: false, error: resolved.error, errorCode: resolved.errorCode };
  }
  const { client, providerId } = resolved;
  const { data, error } = await client
    .from(CAYO_AI_TABLES.knowledge)
    .insert({
      provider_id: providerId,
      category: input.category,
      title: input.title.trim(),
      content: input.content.trim(),
      is_active: input.isActive,
    })
    .select('*')
    .single();
  if (error) {
    const classified = classifyCayoAiSupabaseError(error, CAYO_AI_TABLES.knowledge);
    return {
      ok: false,
      error: classified.message,
      errorCode: classified.code,
      rawCode: classified.rawCode,
    };
  }
  const rec = asRecord(data);
  return {
    ok: true,
    data: rec ? mapCayoAiKnowledgeRow(rec, providerId) : undefined,
  };
}

export async function updateCayoAiKnowledgeItem(
  deps: CayoAiServiceDeps,
  itemId: string,
  patch: {
    category?: CayoAiKnowledgeCategory;
    title?: string;
    content?: string;
    isActive?: boolean;
  },
): Promise<CayoAiActionResult<CayoAiKnowledgeItem>> {
  if (patch.title !== undefined && patch.content !== undefined) {
    const errMsg = validateCayoAiKnowledgeInput({
      title: patch.title,
      content: patch.content,
    });
    if (errMsg) return { ok: false, error: errMsg };
  }
  const resolved = resolveClient(deps);
  if (!resolved.ok || !resolved.client || !resolved.providerId) {
    return { ok: false, error: resolved.error, errorCode: resolved.errorCode };
  }
  const { client, providerId } = resolved;
  const payload: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };
  if (patch.category !== undefined) payload.category = patch.category;
  if (patch.title !== undefined) payload.title = patch.title.trim();
  if (patch.content !== undefined) payload.content = patch.content.trim();
  if (patch.isActive !== undefined) payload.is_active = patch.isActive;

  const { data, error } = await client
    .from(CAYO_AI_TABLES.knowledge)
    .update(payload)
    .eq('id', itemId)
    .eq('provider_id', providerId)
    .select('*')
    .single();
  if (error) {
    const classified = classifyCayoAiSupabaseError(error, CAYO_AI_TABLES.knowledge);
    return {
      ok: false,
      error: classified.message,
      errorCode: classified.code,
      rawCode: classified.rawCode,
    };
  }
  const rec = asRecord(data);
  return {
    ok: true,
    data: rec ? mapCayoAiKnowledgeRow(rec, providerId) : undefined,
  };
}

export async function deleteCayoAiKnowledgeItem(
  deps: CayoAiServiceDeps,
  itemId: string,
): Promise<CayoAiActionResult> {
  const resolved = resolveClient(deps);
  if (!resolved.ok || !resolved.client || !resolved.providerId) {
    return { ok: false, error: resolved.error, errorCode: resolved.errorCode };
  }
  const { client, providerId } = resolved;
  const { error } = await client
    .from(CAYO_AI_TABLES.knowledge)
    .delete()
    .eq('id', itemId)
    .eq('provider_id', providerId);
  if (error) {
    const classified = classifyCayoAiSupabaseError(error, CAYO_AI_TABLES.knowledge);
    return {
      ok: false,
      error: classified.message,
      errorCode: classified.code,
      rawCode: classified.rawCode,
    };
  }
  return { ok: true };
}

export async function submitCayoAiFeedback(
  deps: CayoAiServiceDeps,
  input: {
    conversationId: string | null;
    messageId: string | null;
    runId?: string | null;
    rating: CayoAiFeedbackRating;
    originalResponse?: string | null;
    correctedResponse?: string | null;
    explanation?: string | null;
  },
): Promise<CayoAiActionResult<CayoAiFeedbackItem>> {
  const errMsg = validateCayoAiFeedbackInput(input);
  if (errMsg) return { ok: false, error: errMsg };
  const resolved = resolveClient(deps);
  if (!resolved.ok || !resolved.client || !resolved.providerId) {
    return { ok: false, error: resolved.error, errorCode: resolved.errorCode };
  }
  const { client, providerId } = resolved;
  const { data, error } = await client
    .from(CAYO_AI_TABLES.feedback)
    .insert({
      provider_id: providerId,
      conversation_id: input.conversationId,
      message_id: input.messageId,
      run_id: input.runId ?? null,
      rating: input.rating,
      original_response: input.originalResponse?.trim() || null,
      corrected_response: input.correctedResponse?.trim() || null,
      explanation: input.explanation?.trim() || null,
    })
    .select('*')
    .single();
  if (error) {
    const classified = classifyCayoAiSupabaseError(error, CAYO_AI_TABLES.feedback);
    return {
      ok: false,
      error: classified.message,
      errorCode: classified.code,
      rawCode: classified.rawCode,
    };
  }
  const rec = asRecord(data);
  return {
    ok: true,
    data: rec ? mapCayoAiFeedbackRow(rec, providerId) : undefined,
  };
}
