import { getSupabaseClient, isSupabaseConfigured } from '../services/supabaseClient';
import {
  MAX_HASHTAGS_PER_PUBLICATION,
  normalizeHashtag,
  normalizeHashtagList,
  validateHashtag,
} from './hashtagUtils';

export const HASHTAGS_TABLE = 'sunga_hashtags';
export const MEDIA_HASHTAGS_TABLE = 'provider_media_hashtags';

export interface SungaHashtagRecord {
  id: string;
  tag: string;
  usageCount: number;
}

export interface HashtagQueryError {
  message: string;
  code?: string;
}

/**
 * Interface minimale injectable compatible avec @supabase/supabase-js pour
 * les tests unitaires sans accès distant.
 */
export interface HashtagSupabaseClientLike {
  auth?: {
    getSession: () => Promise<{
      data: { session: { user: { id: string } } | null };
      error: HashtagQueryError | null;
    }>;
  };
  from: (table: string) => unknown;
}

interface SelectQueryChain<T> {
  select: (columns: string) => SelectQueryChain<T>;
  eq: (col: string, val: string | boolean | number) => SelectQueryChain<T>;
  in: (col: string, vals: readonly string[]) => SelectQueryChain<T>;
  ilike: (col: string, pattern: string) => SelectQueryChain<T>;
  order: (
    col: string,
    opts?: { ascending?: boolean },
  ) => SelectQueryChain<T>;
  limit: (count: number) => Promise<{ data: T[] | null; error: HashtagQueryError | null }>;
}

interface WriteQueryChain<T> {
  upsert: (
    payload: Record<string, unknown> | readonly Record<string, unknown>[],
    opts?: { onConflict?: string },
  ) => {
    select: (columns: string) => Promise<{ data: T[] | null; error: HashtagQueryError | null }>;
  };
  delete: () => {
    eq: (col: string, val: string) => {
      in: (
        col2: string,
        vals: readonly string[],
      ) => Promise<{ error: HashtagQueryError | null }>;
      then?: PromiseLike<{ error: HashtagQueryError | null }>['then'];
    };
  };
}

function getClient(override?: HashtagSupabaseClientLike | null): HashtagSupabaseClientLike | null {
  if (override !== undefined) return override;
  if (!isSupabaseConfigured()) return null;
  return getSupabaseClient() as unknown as HashtagSupabaseClientLike | null;
}

function isMissingTableOrColumn(err: HashtagQueryError | null | undefined): boolean {
  if (!err) return false;
  const code = String(err.code ?? '').toUpperCase();
  const msg = String(err.message ?? '').toLowerCase();
  return (
    code === '42P01' ||
    code === '42703' ||
    code === 'PGRST204' ||
    code === 'PGRST205' ||
    msg.includes('does not exist') ||
    msg.includes('schema cache')
  );
}

function mapHashtagRow(raw: Record<string, unknown>): SungaHashtagRecord | null {
  const id = typeof raw.id === 'string' ? raw.id.trim() : '';
  const rawTag =
    typeof raw.tag === 'string'
      ? raw.tag
      : typeof raw.slug === 'string'
        ? raw.slug
        : typeof raw.name === 'string'
          ? raw.name
          : '';
  const tag = normalizeHashtag(rawTag);
  if (!id || !tag) return null;
  const usageCount = Number(raw.usage_count ?? raw.media_count ?? 0);
  return {
    id,
    tag,
    usageCount: Number.isFinite(usageCount) && usageCount > 0 ? usageCount : 0,
  };
}

/**
 * Charge les hashtags associés à une liste de publications (`provider_media_hashtags` -> `sunga_hashtags`).
 * Retourne une Map vide proprement si la table n'est pas encore déployée ou en cas d'erreur réseau.
 */
export async function fetchMediaHashtagsMap(
  mediaIds: readonly string[],
  clientOverride?: HashtagSupabaseClientLike | null,
): Promise<Map<string, string[]>> {
  const result = new Map<string, string[]>();
  const uniqueMediaIds = Array.from(new Set(mediaIds.map((id) => id.trim()).filter(Boolean)));
  if (uniqueMediaIds.length === 0) return result;

  const client = getClient(clientOverride);
  if (!client) return result;

  try {
    const linkChain = client.from(MEDIA_HASHTAGS_TABLE) as SelectQueryChain<{
      media_id: string;
      hashtag_id: string;
    }>;
    const linkRes = await linkChain
      .select('media_id, hashtag_id')
      .in('media_id', uniqueMediaIds)
      .limit(Math.max(100, uniqueMediaIds.length * MAX_HASHTAGS_PER_PUBLICATION));

    if (linkRes.error || !Array.isArray(linkRes.data) || linkRes.data.length === 0) {
      return result;
    }

    const hashtagIds = Array.from(
      new Set(linkRes.data.map((r) => r.hashtag_id).filter(Boolean)),
    );
    if (hashtagIds.length === 0) return result;

    const tagChain = client.from(HASHTAGS_TABLE) as SelectQueryChain<Record<string, unknown>>;
    const tagRes = await tagChain
      .select('id, tag, usage_count')
      .in('id', hashtagIds)
      .limit(Math.max(100, hashtagIds.length));

    if (tagRes.error || !Array.isArray(tagRes.data)) {
      return result;
    }

    const tagById = new Map<string, string>();
    for (const row of tagRes.data) {
      const mapped = mapHashtagRow(row);
      if (mapped) tagById.set(mapped.id, mapped.tag);
    }

    for (const link of linkRes.data) {
      const tag = tagById.get(link.hashtag_id);
      if (!tag) continue;
      const list = result.get(link.media_id) ?? [];
      if (!list.includes(tag) && list.length < MAX_HASHTAGS_PER_PUBLICATION) {
        list.push(tag);
        result.set(link.media_id, list);
      }
    }
  } catch {
    return result;
  }

  return result;
}

/**
 * Liste les hashtags populaires depuis `public.sunga_hashtags` (aucune donnée fictive).
 */
export async function fetchPopularHashtags(
  limit: number = 12,
  clientOverride?: HashtagSupabaseClientLike | null,
): Promise<{ success: boolean; data: SungaHashtagRecord[]; error?: string; tableMissing?: boolean }> {
  const client = getClient(clientOverride);
  if (!client) {
    return { success: false, data: [], error: 'Supabase non configuré.' };
  }

  const safeLimit = Math.max(1, Math.min(30, limit));
  try {
    const chain = client.from(HASHTAGS_TABLE) as SelectQueryChain<Record<string, unknown>>;
    const res = await chain
      .select('id, tag, usage_count')
      .order('usage_count', { ascending: false })
      .limit(safeLimit);

    if (res.error) {
      return {
        success: false,
        data: [],
        error: res.error.message,
        tableMissing: isMissingTableOrColumn(res.error),
      };
    }

    const data = (Array.isArray(res.data) ? res.data : [])
      .map(mapHashtagRow)
      .filter((r): r is SungaHashtagRecord => Boolean(r));
    return { success: true, data };
  } catch {
    return {
      success: false,
      data: [],
      error: 'Impossible de charger les hashtags populaires.',
    };
  }
}

/**
 * Recherche des hashtags par préfixe ou sous-chaîne sécurisée dans `public.sunga_hashtags`.
 */
export async function searchHashtags(
  rawQuery: string,
  limit: number = 12,
  clientOverride?: HashtagSupabaseClientLike | null,
): Promise<{ success: boolean; data: SungaHashtagRecord[]; error?: string; tableMissing?: boolean }> {
  const normalized = normalizeHashtag(rawQuery);
  if (!normalized) {
    return fetchPopularHashtags(limit, clientOverride);
  }
  const check = validateHashtag(rawQuery);
  if (!check.valid && normalized.length < 1) {
    return { success: false, data: [], error: check.error };
  }

  const client = getClient(clientOverride);
  if (!client) {
    return { success: false, data: [], error: 'Supabase non configuré.' };
  }

  const safeLimit = Math.max(1, Math.min(30, limit));
  try {
    const chain = client.from(HASHTAGS_TABLE) as SelectQueryChain<Record<string, unknown>>;
    const res = await chain
      .select('id, tag, usage_count')
      .ilike('tag', `%${normalized}%`)
      .order('usage_count', { ascending: false })
      .limit(safeLimit);

    if (res.error) {
      return {
        success: false,
        data: [],
        error: res.error.message,
        tableMissing: isMissingTableOrColumn(res.error),
      };
    }

    const data = (Array.isArray(res.data) ? res.data : [])
      .map(mapHashtagRow)
      .filter((r): r is SungaHashtagRecord => Boolean(r));
    return { success: true, data };
  } catch {
    return {
      success: false,
      data: [],
      error: 'Erreur réseau lors de la recherche de hashtags.',
    };
  }
}

/**
 * Retourne les identifiants de publications associées à un hashtag donné.
 * Le filtrage strict `moderation_status = 'approved'` et `is_visible = true` reste
 * toujours appliqué côté requête `provider_media`.
 */
export async function fetchMediaIdsByHashtag(
  rawTag: string,
  limit: number = 60,
  clientOverride?: HashtagSupabaseClientLike | null,
): Promise<{ success: boolean; mediaIds: string[]; error?: string; tableMissing?: boolean }> {
  const check = validateHashtag(rawTag);
  if (!check.valid || !check.normalized) {
    return { success: false, mediaIds: [], error: check.error };
  }

  const client = getClient(clientOverride);
  if (!client) {
    return { success: false, mediaIds: [], error: 'Supabase non configuré.' };
  }

  try {
    const tagChain = client.from(HASHTAGS_TABLE) as SelectQueryChain<Record<string, unknown>>;
    const tagRes = await tagChain
      .select('id, tag, usage_count')
      .eq('tag', check.normalized)
      .limit(1);

    if (tagRes.error) {
      return {
        success: false,
        mediaIds: [],
        error: tagRes.error.message,
        tableMissing: isMissingTableOrColumn(tagRes.error),
      };
    }

    const tagRow = Array.isArray(tagRes.data) && tagRes.data.length > 0
      ? mapHashtagRow(tagRes.data[0])
      : null;
    if (!tagRow) {
      return { success: true, mediaIds: [] };
    }

    const linkChain = client.from(MEDIA_HASHTAGS_TABLE) as SelectQueryChain<{
      media_id: string;
    }>;
    const linkRes = await linkChain
      .select('media_id')
      .eq('hashtag_id', tagRow.id)
      .limit(Math.max(1, Math.min(200, limit)));

    if (linkRes.error) {
      return {
        success: false,
        mediaIds: [],
        error: linkRes.error.message,
        tableMissing: isMissingTableOrColumn(linkRes.error),
      };
    }

    const mediaIds = Array.from(
      new Set((Array.isArray(linkRes.data) ? linkRes.data : []).map((r) => r.media_id).filter(Boolean)),
    );
    return { success: true, mediaIds };
  } catch {
    return {
      success: false,
      mediaIds: [],
      error: 'Erreur réseau lors de la recherche par hashtag.',
    };
  }
}

/**
 * Synchronise l'ensemble des hashtags d'une publication (association + retrait).
 * Normalise en minuscules, déduplique, limite à 8 hashtags maximum.
 */
export async function syncMediaHashtags(params: {
  mediaId: string;
  hashtags: readonly string[];
  client?: HashtagSupabaseClientLike | null;
}): Promise<{
  success: boolean;
  tags: string[];
  error?: string;
  tableMissing?: boolean;
}> {
  const mediaId = params.mediaId.trim();
  if (!mediaId) {
    return { success: false, tags: [], error: 'Identifiant de publication manquant.' };
  }

  const { tags } = normalizeHashtagList(params.hashtags, MAX_HASHTAGS_PER_PUBLICATION);
  const client = getClient(params.client);
  if (!client) {
    return { success: false, tags: [], error: 'Supabase non configuré.' };
  }

  try {
    // 1. Lire les associations existantes
    const existingLinksRes = await (
      client.from(MEDIA_HASHTAGS_TABLE) as SelectQueryChain<{
        media_id: string;
        hashtag_id: string;
      }>
    )
      .select('media_id, hashtag_id')
      .eq('media_id', mediaId)
      .limit(50);

    if (existingLinksRes.error) {
      return {
        success: false,
        tags: [],
        error: existingLinksRes.error.message,
        tableMissing: isMissingTableOrColumn(existingLinksRes.error),
      };
    }

    const existingHashtagIds = Array.from(
      new Set((existingLinksRes.data ?? []).map((r) => r.hashtag_id).filter(Boolean)),
    );

    // 2. Upsert des hashtags demandés dans `sunga_hashtags`
    let targetHashtagIds: string[] = [];
    if (tags.length > 0) {
      const upsertRes = await (
        client.from(HASHTAGS_TABLE) as WriteQueryChain<Record<string, unknown>>
      )
        .upsert(
          tags.map((tag) => ({ tag })),
          { onConflict: 'tag' },
        )
        .select('id, tag, usage_count');

      if (upsertRes.error) {
        return {
          success: false,
          tags: [],
          error: upsertRes.error.message,
          tableMissing: isMissingTableOrColumn(upsertRes.error),
        };
      }

      const resolvedRecords = (upsertRes.data ?? [])
        .map(mapHashtagRow)
        .filter((r): r is SungaHashtagRecord => Boolean(r));
      targetHashtagIds = resolvedRecords.map((r) => r.id);

      // Si l'upsert n'a pas renvoyé tous les IDs (ex. RLS/RETURNING partiel), les relire.
      if (targetHashtagIds.length < tags.length) {
        const readBack = await (
          client.from(HASHTAGS_TABLE) as SelectQueryChain<Record<string, unknown>>
        )
          .select('id, tag, usage_count')
          .in('tag', tags)
          .limit(tags.length);
        if (!readBack.error && Array.isArray(readBack.data)) {
          targetHashtagIds = readBack.data
            .map(mapHashtagRow)
            .filter((r): r is SungaHashtagRecord => Boolean(r))
            .map((r) => r.id);
        }
      }
    }

    const targetIdSet = new Set(targetHashtagIds);
    const existingIdSet = new Set(existingHashtagIds);

    // 3. Supprimer les liens retirés
    const toRemove = existingHashtagIds.filter((id) => !targetIdSet.has(id));
    if (toRemove.length > 0) {
      const delRes = await (
        client.from(MEDIA_HASHTAGS_TABLE) as WriteQueryChain<Record<string, unknown>>
      )
        .delete()
        .eq('media_id', mediaId)
        .in('hashtag_id', toRemove);

      if (delRes.error) {
        return {
          success: false,
          tags: [],
          error: delRes.error.message,
          tableMissing: isMissingTableOrColumn(delRes.error),
        };
      }
    }

    // 4. Ajouter les nouveaux liens
    const toAdd = targetHashtagIds.filter((id) => !existingIdSet.has(id));
    if (toAdd.length > 0) {
      const linkUpsertRes = await (
        client.from(MEDIA_HASHTAGS_TABLE) as WriteQueryChain<Record<string, unknown>>
      )
        .upsert(
          toAdd.map((hashtagId) => ({
            media_id: mediaId,
            hashtag_id: hashtagId,
          })),
          { onConflict: 'media_id,hashtag_id' },
        )
        .select('media_id, hashtag_id');

      if (linkUpsertRes.error) {
        return {
          success: false,
          tags: [],
          error: linkUpsertRes.error.message,
          tableMissing: isMissingTableOrColumn(linkUpsertRes.error),
        };
      }
    }

    return { success: true, tags };
  } catch {
    return {
      success: false,
      tags: [],
      error: 'Erreur réseau lors de la synchronisation des hashtags.',
    };
  }
}
