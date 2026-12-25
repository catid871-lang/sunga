import { getSupabaseClient, isSupabaseConfigured } from './supabaseClient';
import { ProviderPromotion } from '../data/sungaMockData';

export interface FetchPromotionsResult {
  promotions: ProviderPromotion[];
  isConfigured: boolean;
  error?: string;
}

export async function fetchActivePromotionsResult(): Promise<FetchPromotionsResult> {
  if (!isSupabaseConfigured()) {
    return { promotions: [], isConfigured: false };
  }
  const client = getSupabaseClient();
  if (!client) {
    return {
      promotions: [],
      isConfigured: false,
      error: 'Client Supabase indisponible.',
    };
  }

  try {
    const { data, error } = await client
      .from('promotions')
      .select('*')
      .eq('status', 'active');

    if (error) {
      return {
        promotions: [],
        isConfigured: true,
        error: error.message || 'Impossible de charger les publications mises en avant.',
      };
    }

    if (!data) {
      return { promotions: [], isConfigured: true };
    }

    const now = new Date();
    const promotions: ProviderPromotion[] = data
      .filter((p: Record<string, unknown>) => {
        const startStr = p.start_date ? String(p.start_date) : null;
        const endStr = p.end_date ? String(p.end_date) : null;
        if (!startStr || !endStr) return true;
        const startDate = new Date(startStr);
        const endDate = new Date(endStr);
        return (
          !isNaN(startDate.getTime()) &&
          !isNaN(endDate.getTime()) &&
          startDate <= now &&
          endDate >= now
        );
      })
      .map((p: Record<string, unknown>) => ({
        providerId: String(p.provider_id || p.user_id || ''),
        isPromoted: true,
        promotionStatus: 'active',
        promotionStartDate: String(p.start_date || ''),
        promotionEndDate: String(p.end_date || ''),
        mediaType: String(p.media_type) === 'video' ? 'video' : 'photo',
        mediaUrl: String(p.object_path || p.media_url || ''),
        posterUrl: p.poster_url ? String(p.poster_url) : undefined,
        mediaTitle: String(p.title || 'Mise en avant SUNGA ONE'),
        mediaCaption: String(p.caption || ''),
        durationLabel: p.duration_label ? String(p.duration_label) : undefined,
        cardAspect: (p.card_aspect as '3/4' | '4/5' | '9/14') || '3/4',
      }));

    return { promotions, isConfigured: true };
  } catch (err) {
    return {
      promotions: [],
      isConfigured: true,
      error:
        err instanceof Error
          ? err.message
          : 'Impossible de charger les publications mises en avant.',
    };
  }
}

export async function fetchActivePromotions(): Promise<ProviderPromotion[]> {
  const res = await fetchActivePromotionsResult();
  return res.promotions;
}
