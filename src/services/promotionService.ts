import { getSupabaseClient, isSupabaseConfigured } from './supabaseClient';
import { ProviderPromotion } from '../data/sungaMockData';

export async function fetchActivePromotions(): Promise<ProviderPromotion[]> {
  if (!isSupabaseConfigured()) {
    return [];
  }
  const client = getSupabaseClient();
  if (!client) return [];

  try {
    const { data, error } = await client
      .from('promotions')
      .select('*')
      .eq('status', 'active');

    if (error || !data) return [];

    const now = new Date();
    return data
      .filter((p: Record<string, unknown>) => {
        const startStr = p.start_date ? String(p.start_date) : null;
        const endStr = p.end_date ? String(p.end_date) : null;
        if (!startStr || !endStr) return true; // Si pas de date, respecter le statut actif
        const startDate = new Date(startStr);
        const endDate = new Date(endStr);
        return !isNaN(startDate.getTime()) && !isNaN(endDate.getTime()) && startDate <= now && endDate >= now;
      })
      .map((p: Record<string, unknown>) => ({
        providerId: String(p.provider_id || p.user_id || ''),
        isPromoted: true,
        promotionStatus: 'active',
        promotionStartDate: String(p.start_date || ''),
        promotionEndDate: String(p.end_date || ''),
        mediaType: String(p.media_type) === 'video' ? 'video' : 'photo',
        mediaUrl: String(p.media_url || '/assets/sunga/prov-2-photo.svg'),
        posterUrl: p.poster_url ? String(p.poster_url) : undefined,
        mediaTitle: String(p.title || 'Mise en avant SUNGA ONE'),
        mediaCaption: String(p.caption || ''),
        durationLabel: String(p.duration_label || 'À la une'),
        cardAspect: (p.card_aspect as '3/4' | '4/5' | '9/14') || '3/4',
      }));
  } catch {
    return [];
  }
}
