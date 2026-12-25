import { getSupabaseClient, isSupabaseConfigured } from './supabaseClient';

export interface EditorialItem {
  id: string;
  title: string;
  description?: string;
  mediaType: 'image' | 'video';
  mediaPath: string;
  isBanner: boolean;
  isPriority: boolean;
  audience: 'client' | 'provider' | 'both';
  status: 'published' | 'suspended';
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

/**
 * Récupère les contenus éditoriaux actifs (bannière et cercles) pour l'audience spécifiée ('client' ou 'provider').
 * Si aucun contenu actif n'existe, renvoie null/vide (zéro donnée fictive, masquage propre).
 */
export async function fetchEditorialFeed(
  audience: 'client' | 'provider',
): Promise<EditorialFeedResult> {
  if (!isSupabaseConfigured()) {
    return { banner: null, circles: [], error: null };
  }

  const client = getSupabaseClient();
  if (!client) {
    return { banner: null, circles: [], error: null };
  }

  try {
    const nowIso = new Date().toISOString();
    const { data, error } = await client
      .from('admin_editorial_contents')
      .select('*')
      .eq('status', 'published')
      .or(`audience.eq.both,audience.eq.${audience}`)
      .or(`start_date.is.null,start_date.lte.${nowIso}`)
      .or(`end_date.is.null,end_date.gte.${nowIso}`)
      .order('sort_order', { ascending: true });

    if (error) {
      // Si la table n'existe pas encore dans la base distante, renvoyer vide proprement
      if (error.code === '42P01' || error.code === 'PGRST204' || error.message?.includes('does not exist')) {
        return { banner: null, circles: [], error: null };
      }
      return { banner: null, circles: [], error: error.message };
    }

    const items: EditorialItem[] = (data ?? []).map((row: Record<string, unknown>) => ({
      id: String(row.id ?? ''),
      title: String(row.title ?? ''),
      description: row.description ? String(row.description) : undefined,
      mediaType: row.media_type === 'video' ? 'video' : 'image',
      mediaPath: String(row.media_path ?? ''),
      isBanner: Boolean(row.is_banner),
      isPriority: Boolean(row.is_priority),
      audience: (row.audience as 'client' | 'provider' | 'both') ?? 'both',
      status: (row.status as 'published' | 'suspended') ?? 'published',
      startDate: row.start_date ? String(row.start_date) : undefined,
      endDate: row.end_date ? String(row.end_date) : undefined,
      ctaLabel: row.cta_label ? String(row.cta_label) : undefined,
      ctaUrl: row.cta_url ? String(row.cta_url) : undefined,
      sortOrder: typeof row.sort_order === 'number' ? row.sort_order : 0,
    }));

    // Trouver la bannière prioritaire (ou la première bannière)
    const banners = items.filter((i) => i.isBanner);
    const banner =
      banners.find((b) => b.isPriority) ?? banners[0] ?? null;

    // Les cercles sont les éléments non-bannière (ou tous les éléments si aucun badge bannière n'est spécifié, selon préférence admin)
    const circles = items.filter((i) => !i.isBanner || i.id !== banner?.id);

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
