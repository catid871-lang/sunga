import { getSupabaseClient, isSupabaseConfigured } from './supabaseClient';

export type EditorialContentType = 'announcement' | 'ad';
export type EditorialAudience = 'client' | 'provider' | 'both';
export type EditorialTargetAudience = 'client' | 'provider';
export type EditorialStatus = 'published' | 'suspended';
export type EditorialMediaType = 'image' | 'video';

export const EDITORIAL_MEDIA_BUCKET = 'sunga-editorial-media';

export interface EditorialItem {
  id: string;
  contentType: EditorialContentType;
  title: string;
  description?: string;
  mediaType: EditorialMediaType;
  mediaPath: string;
  thumbnailPath?: string;
  isBanner: boolean;
  isPriority: boolean;
  audience: EditorialAudience;
  status: EditorialStatus;
  startDate?: string;
  endDate?: string;
  ctaLabel?: string;
  ctaUrl?: string;
  sortOrder: number;
}

export interface EditorialFeedResult {
  banner: EditorialItem | null;
  circles: EditorialItem[];
  error: string | null;
}

export interface UpsertEditorialContentInput {
  contentType: EditorialContentType;
  title: string;
  description?: string;
  mediaType: EditorialMediaType;
  mediaPath: string;
  thumbnailPath?: string;
  isBanner: boolean;
  isPriority: boolean;
  audience: EditorialAudience;
  status: EditorialStatus;
  startDate?: string | null;
  endDate?: string | null;
  ctaLabel?: string;
  ctaUrl?: string;
  sortOrder?: number;
}

/**
 * Valide une URL de bouton d'action afin d'empêcher tout lien dangereux (javascript:, data:, etc.).
 * Autorise uniquement http(s):// ou un chemin interne commençant par "/".
 */
export function sanitizeEditorialUrl(rawUrl?: string | null): string | undefined {
  if (!rawUrl) return undefined;
  const trimmed = rawUrl.trim();
  if (!trimmed) return undefined;

  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return undefined;
  }

  return undefined;
}

/**
 * Indique si une URL est externe (http/https).
 */
export function isExternalEditorialUrl(url?: string): boolean {
  if (!url) return false;
  return url.startsWith('https://') || url.startsWith('http://');
}

/**
 * Convertit un chemin relatif du bucket public `sunga-editorial-media` en URL publique.
 * Laisse intactes les URL http(s) valides et rejette les schémas non sûrs.
 */
export function resolveEditorialMediaUrl(rawPath?: string | null): string | undefined {
  if (!rawPath) return undefined;
  const trimmed = rawPath.trim();
  if (!trimmed) return undefined;

  if (trimmed.startsWith('https://') || trimmed.startsWith('http://')) {
    return sanitizeEditorialUrl(trimmed);
  }

  if (trimmed.startsWith('data:') || trimmed.startsWith('javascript:')) {
    return undefined;
  }

  const client = isSupabaseConfigured() ? getSupabaseClient() : null;
  if (client) {
    const cleanPath = trimmed.replace(/^\/+/, '');
    const { data } = client.storage.from(EDITORIAL_MEDIA_BUCKET).getPublicUrl(cleanPath);
    if (data?.publicUrl) {
      return sanitizeEditorialUrl(data.publicUrl);
    }
  }

  return undefined;
}

function mapRowToEditorialItem(row: Record<string, unknown>): EditorialItem {
  const mediaType: EditorialMediaType = row.media_type === 'video' ? 'video' : 'image';
  const contentType: EditorialContentType = row.content_type === 'ad' ? 'ad' : 'announcement';
  const rawAudience = row.audience;
  const audience: EditorialAudience =
    rawAudience === 'client' || rawAudience === 'provider' || rawAudience === 'both'
      ? rawAudience
      : 'both';
  const status: EditorialStatus = row.status === 'suspended' ? 'suspended' : 'published';
  const rawMediaPath = String(row.media_path ?? '').trim();
  const rawThumbPath = row.thumbnail_path ? String(row.thumbnail_path).trim() : undefined;

  return {
    id: String(row.id ?? ''),
    contentType,
    title: String(row.title ?? '').trim(),
    description: row.description ? String(row.description).trim() || undefined : undefined,
    mediaType,
    mediaPath: resolveEditorialMediaUrl(rawMediaPath) ?? '',
    thumbnailPath: rawThumbPath ? resolveEditorialMediaUrl(rawThumbPath) : undefined,
    isBanner: Boolean(row.is_banner),
    isPriority: Boolean(row.is_priority),
    audience,
    status,
    startDate: row.start_date ? String(row.start_date) : undefined,
    endDate: row.end_date ? String(row.end_date) : undefined,
    ctaLabel: row.cta_label ? String(row.cta_label).trim() || undefined : undefined,
    ctaUrl: sanitizeEditorialUrl(row.cta_url ? String(row.cta_url) : undefined),
    sortOrder: typeof row.sort_order === 'number' && Number.isFinite(row.sort_order) ? row.sort_order : 0,
  };
}

/**
 * Filtrage déterministe d'un ensemble de contenus éditoriaux :
 * - statut strictement "published" (exclut "suspended")
 * - dates startDate <= now <= endDate (lorsque définies)
 * - ciblage audience : "both" ou correspondance exacte ('client' / 'provider')
 * - présence d'un titre et d'une URL média valide
 * - sélection de la grande bannière prioritaire, puis des cercles ordonnés
 */
export function selectActiveEditorialFeed(
  items: readonly EditorialItem[],
  audience: EditorialTargetAudience,
  now: Date = new Date(),
): { banner: EditorialItem | null; circles: EditorialItem[] } {
  const nowMs = now.getTime();

  const activeItems = items
    .filter((item) => {
      if (!item.id || !item.title || !item.mediaPath) return false;
      if (item.status !== 'published') return false;
      if (item.audience !== 'both' && item.audience !== audience) return false;

      if (item.startDate) {
        const startMs = Date.parse(item.startDate);
        if (Number.isNaN(startMs) || startMs > nowMs) return false;
      }
      if (item.endDate) {
        const endMs = Date.parse(item.endDate);
        if (Number.isNaN(endMs) || endMs < nowMs) return false;
      }
      return true;
    })
    .sort((a, b) => a.sortOrder - b.sortOrder);

  const banners = activeItems.filter((item) => item.isBanner);
  const banner = banners.find((item) => item.isPriority) ?? banners[0] ?? null;
  const circles = activeItems.filter((item) => item.id !== banner?.id);

  return { banner, circles };
}

function isMissingEditorialTableError(error: { code?: string; message?: string }): boolean {
  const msg = (error.message ?? '').toLowerCase();
  return (
    error.code === '42P01' ||
    error.code === 'PGRST204' ||
    error.code === 'PGRST205' ||
    msg.includes('does not exist') ||
    msg.includes('could not find the table')
  );
}

/**
 * Récupère les contenus éditoriaux actifs (bannière et cercles) pour l'audience spécifiée ('client' ou 'provider').
 * Si aucun contenu actif n'existe ou si la migration n'est pas encore déployée, renvoie null/vide (zéro donnée fictive).
 */
export async function fetchEditorialFeed(
  audience: EditorialTargetAudience,
): Promise<EditorialFeedResult> {
  if (!isSupabaseConfigured()) {
    return { banner: null, circles: [], error: null };
  }

  const client = getSupabaseClient();
  if (!client) {
    return { banner: null, circles: [], error: null };
  }

  try {
    const now = new Date();
    const { data, error } = await client
      .from('admin_editorial_contents')
      .select('*')
      .eq('status', 'published')
      .in('audience', ['both', audience])
      .order('sort_order', { ascending: true });

    if (error) {
      if (isMissingEditorialTableError(error)) {
        return { banner: null, circles: [], error: null };
      }
      return { banner: null, circles: [], error: error.message };
    }

    const mapped = (data ?? []).map((row) => mapRowToEditorialItem(row as Record<string, unknown>));
    const { banner, circles } = selectActiveEditorialFeed(mapped, audience, now);

    return {
      banner,
      circles,
      error: null,
    };
  } catch (err) {
    return {
      banner: null,
      circles: [],
      error: err instanceof Error ? err.message : 'Erreur de chargement éditorial',
    };
  }
}

/**
 * API d'administration : liste tous les contenus éditoriaux (protégé par RLS public.is_admin()).
 */
export async function fetchAllEditorialContents(): Promise<{
  items: EditorialItem[];
  error: string | null;
}> {
  if (!isSupabaseConfigured()) {
    return { items: [], error: 'Supabase non configuré' };
  }
  const client = getSupabaseClient();
  if (!client) {
    return { items: [], error: 'Client Supabase indisponible' };
  }

  try {
    const { data, error } = await client
      .from('admin_editorial_contents')
      .select('*')
      .order('is_priority', { ascending: false })
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: false });

    if (error) {
      return { items: [], error: error.message };
    }

    return {
      items: (data ?? []).map((row) => mapRowToEditorialItem(row as Record<string, unknown>)),
      error: null,
    };
  } catch (err) {
    return {
      items: [],
      error: err instanceof Error ? err.message : 'Erreur de chargement des contenus éditoriaux',
    };
  }
}

/**
 * API d'administration : crée une annonce ou publicité éditoriale.
 */
export async function createEditorialContent(
  input: UpsertEditorialContentInput,
): Promise<{ item: EditorialItem | null; error: string | null }> {
  const client = isSupabaseConfigured() ? getSupabaseClient() : null;
  if (!client) {
    return { item: null, error: 'Client Supabase indisponible' };
  }

  try {
    const payload = {
      content_type: input.contentType,
      title: input.title.trim(),
      description: input.description?.trim() || null,
      media_type: input.mediaType,
      media_path: input.mediaPath.trim(),
      thumbnail_path: input.thumbnailPath?.trim() || null,
      is_banner: input.isBanner,
      is_priority: input.isPriority,
      audience: input.audience,
      status: input.status,
      start_date: input.startDate ?? null,
      end_date: input.endDate ?? null,
      cta_label: input.ctaLabel?.trim() || null,
      cta_url: sanitizeEditorialUrl(input.ctaUrl) ?? null,
      sort_order: input.sortOrder ?? 0,
    };

    const { data, error } = await client
      .from('admin_editorial_contents')
      .insert(payload)
      .select('*')
      .single();

    if (error) {
      return { item: null, error: error.message };
    }

    return {
      item: data ? mapRowToEditorialItem(data as Record<string, unknown>) : null,
      error: null,
    };
  } catch (err) {
    return {
      item: null,
      error: err instanceof Error ? err.message : 'Erreur lors de la création du contenu',
    };
  }
}

/**
 * API d'administration : met à jour un contenu éditorial existant.
 */
export async function updateEditorialContent(
  id: string,
  input: Partial<UpsertEditorialContentInput>,
): Promise<{ item: EditorialItem | null; error: string | null }> {
  const client = isSupabaseConfigured() ? getSupabaseClient() : null;
  if (!client) {
    return { item: null, error: 'Client Supabase indisponible' };
  }

  try {
    const patch: Record<string, unknown> = {};
    if (input.contentType !== undefined) patch.content_type = input.contentType;
    if (input.title !== undefined) patch.title = input.title.trim();
    if (input.description !== undefined) patch.description = input.description?.trim() || null;
    if (input.mediaType !== undefined) patch.media_type = input.mediaType;
    if (input.mediaPath !== undefined) patch.media_path = input.mediaPath.trim();
    if (input.thumbnailPath !== undefined) patch.thumbnail_path = input.thumbnailPath?.trim() || null;
    if (input.isBanner !== undefined) patch.is_banner = input.isBanner;
    if (input.isPriority !== undefined) patch.is_priority = input.isPriority;
    if (input.audience !== undefined) patch.audience = input.audience;
    if (input.status !== undefined) patch.status = input.status;
    if (input.startDate !== undefined) patch.start_date = input.startDate ?? null;
    if (input.endDate !== undefined) patch.end_date = input.endDate ?? null;
    if (input.ctaLabel !== undefined) patch.cta_label = input.ctaLabel?.trim() || null;
    if (input.ctaUrl !== undefined) patch.cta_url = sanitizeEditorialUrl(input.ctaUrl) ?? null;
    if (input.sortOrder !== undefined) patch.sort_order = input.sortOrder;

    const { data, error } = await client
      .from('admin_editorial_contents')
      .update(patch)
      .eq('id', id)
      .select('*')
      .single();

    if (error) {
      return { item: null, error: error.message };
    }

    return {
      item: data ? mapRowToEditorialItem(data as Record<string, unknown>) : null,
      error: null,
    };
  } catch (err) {
    return {
      item: null,
      error: err instanceof Error ? err.message : 'Erreur lors de la mise à jour du contenu',
    };
  }
}

/**
 * API d'administration : publie ou suspend un contenu éditorial.
 */
export async function setEditorialContentStatus(
  id: string,
  status: EditorialStatus,
): Promise<{ error: string | null }> {
  const { error } = await updateEditorialContent(id, { status });
  return { error };
}

/**
 * API d'administration : supprime un contenu éditorial.
 */
export async function deleteEditorialContent(id: string): Promise<{ error: string | null }> {
  const client = isSupabaseConfigured() ? getSupabaseClient() : null;
  if (!client) {
    return { error: 'Client Supabase indisponible' };
  }

  try {
    const { error } = await client.from('admin_editorial_contents').delete().eq('id', id);
    return { error: error ? error.message : null };
  } catch (err) {
    return { error: err instanceof Error ? err.message : 'Erreur lors de la suppression du contenu' };
  }
}
