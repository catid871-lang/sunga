import { getSupabaseClient, isSupabaseConfigured } from './supabaseClient';
import { DemoProvider } from '../data/sungaMockData';

export async function fetchActiveProviders(): Promise<DemoProvider[]> {
  if (!isSupabaseConfigured()) {
    return [];
  }
  const client = getSupabaseClient();
  if (!client) return [];

  try {
    const { data: profiles, error } = await client
      .from('provider_profiles')
      .select(`
        user_id,
        display_name,
        main_profession,
        bio,
        years_experience,
        min_price,
        max_price,
        currency,
        commune,
        neighborhood,
        is_visible,
        account_status,
        verification_badge_status,
        avatar_path,
        profiles:profiles(first_name, last_name, email),
        provider_services(title, description, price_label),
        service_areas(commune),
        provider_media(media_type, media_url, title, is_approved),
        reviews(rating, comment)
      `)
      .eq('account_status', 'active')
      .eq('is_visible', true);

    if (error || !profiles) {
      const basic = await client
        .from('provider_profiles')
        .select('*')
        .eq('account_status', 'active')
        .eq('is_visible', true);
      
      if (basic.error || !basic.data) return [];
      return basic.data.map((row: Record<string, unknown>) => mapRowToDemoProvider(row));
    }

    return profiles.map((row: Record<string, unknown>) => mapRowToDemoProvider(row));
  } catch {
    return [];
  }
}

function mapRowToDemoProvider(row: Record<string, unknown>): DemoProvider {
  const profilesObj = (row.profiles as Record<string, unknown>) || {};
  const firstName = String(profilesObj.first_name || (String(row.display_name || '').split(' ')[0]) || 'Prestataire');
  const lastName = String(profilesObj.last_name || (String(row.display_name || '').split(' ').slice(1).join(' ')) || 'SUNGA');
  const fullName = String(row.display_name || `${firstName} ${lastName}`);
  const initials = `${firstName.charAt(0)}${lastName.charAt(0)}`.toUpperCase();

  const servicesArr = Array.isArray(row.provider_services) ? row.provider_services : [];
  const mediaArr = Array.isArray(row.provider_media) ? row.provider_media : [];
  const reviewsArr = Array.isArray(row.reviews) ? row.reviews : [];

  const ratingsSum = reviewsArr.reduce((acc: number, r: Record<string, unknown>) => acc + Number(r.rating || 5), 0);
  const avgRating = reviewsArr.length > 0 ? Number((ratingsSum / reviewsArr.length).toFixed(1)) : 4.8;

  const minPrice = typeof row.min_price === 'number' ? row.min_price : null;
  const currency = String(row.currency || 'CDF');

  const avatarPath = row.avatar_path ? String(row.avatar_path).trim() : null;
  const avatarUrl = avatarPath
    ? `https://esmgbldyqkyqusyvdpdt.supabase.co/storage/v1/object/public/sunga-avatars/${avatarPath.replace(/^\/+/, '')}`
    : '/assets/sunga/prov-2-photo.svg';

  return {
    id: String(row.user_id || ''),
    fullName,
    initials,
    accentShade: '#FF7900',
    profession: String(row.main_profession || 'Prestataire qualifié'),
    categoryId: 'plomberie',
    commune: String(row.commune || 'Gombe'),
    quartier: String(row.neighborhood || ''),
    rating: avgRating,
    reviewCount: reviewsArr.length,
    basePriceFc: minPrice ?? 20000,
    priceLabel: minPrice ? `${minPrice.toLocaleString('fr-FR')} ${currency}` : 'Sur devis',
    isVerified: String(row.verification_badge_status) === 'verified',
    isAvailableNow: true,
    isRecommended: true,
    yearsExperience: typeof row.years_experience === 'number' ? row.years_experience : 3,
    skills: servicesArr.length > 0 ? servicesArr.map((s: Record<string, unknown>) => String(s.title || '')) : [String(row.main_profession || '')],
    bio: String(row.bio || 'Professionnel qualifié sur SUNGA.'),
    shortDescription: String(row.bio || 'Services de proximité à Kinshasa.'),
    portfolioPlaceholders: mediaArr.map((m: Record<string, unknown>) => String(m.media_url || '')).filter(Boolean),
    videoDemoTitle: 'Présentation vidéo',
    avatarMediaUrl: avatarUrl,
    realisationGallery: mediaArr.map((m: Record<string, unknown>, idx: number) => ({
      id: `real-${idx}`,
      title: String(m.title || 'Réalisation'),
      caption: String(m.title || ''),
      mediaUrl: String(m.media_url || ''),
    })),
    interventionZone: String(row.commune || 'Kinshasa'),
    availabilitySchedule: 'Lun - Sam : 08h00 - 18h00',
    demoReviews: reviewsArr.map((r: Record<string, unknown>, idx: number) => ({
      id: `rev-${idx}`,
      author: 'Client SUNGA',
      commune: 'Kinshasa',
      rating: Number(r.rating || 5),
      comment: String(r.comment || ''),
      dateLabel: 'Récemment',
    })),
  };
}
