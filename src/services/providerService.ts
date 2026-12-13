import { getSupabaseClient, isSupabaseConfigured } from './supabaseClient';
import { DemoProvider } from '../data/sungaMockData';

async function resolvePrivateMediaUrl(client: unknown, rawPathOrUrl: string): Promise<string> {
  const trimmed = rawPathOrUrl.trim();
  if (!trimmed) return '/assets/sunga/prov-2-photo.svg';
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://') || trimmed.startsWith('data:')) {
    return trimmed;
  }
  try {
    const supabaseClient = client as ReturnType<typeof getSupabaseClient>;
    if (supabaseClient) {
      const { data, error } = await supabaseClient.storage
        .from('sunga-provider-media')
        .createSignedUrl(trimmed.replace(/^\/+/, ''), 3600);
      if (!error && data?.signedUrl) {
        return data.signedUrl;
      }
    }
  } catch {
    // Échec de signature, repli sur l'URL publique
  }
  return `https://esmgbldyqkyqusyvdpdt.supabase.co/storage/v1/object/public/sunga-provider-media/${trimmed.replace(/^\/+/, '')}`;
}

export async function fetchActiveProviders(): Promise<DemoProvider[]> {
  if (!isSupabaseConfigured()) {
    return [];
  }
  const client = getSupabaseClient();
  if (!client) return [];

  try {
    // 1. Requête principale : profils prestataires actifs et visibles uniquement
    const { data: rawProfiles, error: profilesErr } = await client
      .from('provider_profiles')
      .select('*')
      .eq('account_status', 'active')
      .eq('is_visible', true);

    if (profilesErr || !rawProfiles || !Array.isArray(rawProfiles)) {
      return [];
    }

    const providers: DemoProvider[] = [];

    for (const row of rawProfiles as Record<string, unknown>[]) {
      const userId = String(row.user_id || '');
      if (!userId) continue;

      // 2. Requêtes modulaires secondaires isolées avec try/catch
      let servicesRaw: Record<string, unknown>[] = [];
      let mediaRaw: Record<string, unknown>[] = [];
      let reviewsRaw: Record<string, unknown>[] = [];
      let profileObj: Record<string, unknown> = {};

      try {
        const sRes = await client.from('provider_services').select('*').eq('provider_id', userId);
        if (sRes.data && Array.isArray(sRes.data)) servicesRaw = sRes.data;
      } catch {}

      try {
        const mRes = await client.from('provider_media').select('*').eq('provider_id', userId);
        if (mRes.data && Array.isArray(mRes.data)) mediaRaw = mRes.data;
      } catch {}

      try {
        const rRes = await client.from('reviews').select('*').eq('provider_id', userId);
        if (rRes.data && Array.isArray(rRes.data)) reviewsRaw = rRes.data;
      } catch {}

      try {
        const pRes = await client.from('profiles').select('*').eq('id', userId).maybeSingle();
        if (pRes.data && typeof pRes.data === 'object') profileObj = pRes.data as Record<string, unknown>;
      } catch {}

      const firstName = String(profileObj.first_name || (String(row.display_name || '').split(' ')[0]) || 'Prestataire');
      const lastName = String(profileObj.last_name || (String(row.display_name || '').split(' ').slice(1).join(' ')) || 'SUNGA');
      const fullName = String(row.display_name || `${firstName} ${lastName}`);
      const initials = `${firstName.charAt(0)}${lastName.charAt(0)}`.toUpperCase();

      const servicesArr = servicesRaw.filter((s: Record<string, unknown>) => s.is_active !== false);
      const mediaArr = mediaRaw.filter((m: Record<string, unknown>) => m.is_approved !== false);
      const reviewsArr = reviewsRaw;

      const ratingsSum = reviewsArr.reduce((acc: number, r: Record<string, unknown>) => acc + Number(r.rating || 5), 0);
      const avgRating = reviewsArr.length > 0 ? Number((ratingsSum / reviewsArr.length).toFixed(1)) : 4.8;

      const minPrice = typeof row.min_price === 'number' ? row.min_price : null;
      const currency = String(row.currency || 'CDF');

      const avatarPath = row.avatar_path ? String(row.avatar_path).trim() : null;
      const avatarUrl = avatarPath
        ? `https://esmgbldyqkyqusyvdpdt.supabase.co/storage/v1/object/public/sunga-avatars/${avatarPath.replace(/^\/+/, '')}`
        : '/assets/sunga/prov-2-photo.svg';

      // Résolution sécurisée des médias privés du bucket sunga-provider-media
      const realisationGallery = await Promise.all(
        mediaArr.map(async (m: Record<string, unknown>, idx: number) => {
          const rawUrl = String(m.media_url || '');
          const resolvedUrl = await resolvePrivateMediaUrl(client, rawUrl);
          return {
            id: String(m.id || `real-${idx}`),
            title: String(m.title || 'Réalisation'),
            caption: String(m.title || ''),
            mediaUrl: resolvedUrl,
          };
        }),
      );

      const portfolioPlaceholders = realisationGallery.map((g: { mediaUrl: string }) => g.mediaUrl);

      providers.push({
        id: userId,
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
        portfolioPlaceholders,
        videoDemoTitle: 'Présentation vidéo',
        avatarMediaUrl: avatarUrl,
        realisationGallery,
        interventionZone: String(row.commune || 'Kinshasa'),
        availabilitySchedule: 'Lun - Sam : 08h00 - 18h00',
        demoReviews: reviewsArr.map((r: Record<string, unknown>, idx: number) => ({
          id: String(r.id || `rev-${idx}`),
          author: 'Client SUNGA',
          commune: 'Kinshasa',
          rating: Number(r.rating || 5),
          comment: String(r.comment || ''),
          dateLabel: 'Récemment',
        })),
      });
    }

    return providers;
  } catch {
    return [];
  }
}
