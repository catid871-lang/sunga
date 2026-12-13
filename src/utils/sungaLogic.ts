import {
  DemoConversation,
  DemoProvider,
  ServiceCategoryId,
  UserProfileState,
} from '../data/sungaMockData';
import { sanitizePhoneDigits } from './authValidation';

export type MainTabId = 'home' | 'search' | 'chat' | 'profile' | 'settings';

export type ProviderSortBy = 'relevance' | 'nearest' | 'rating' | 'price_asc';

export interface ProviderSearchFilters {
  query: string;
  categoryId: ServiceCategoryId | 'all';
  commune: string;
  quartier: string;
  minPriceFc: string;
  maxPriceFc: string;
  minRating: number;
  verifiedOnly: boolean;
  availableOnly: boolean;
  sortBy: ProviderSortBy;
  userCommune?: string;
}

export const INITIAL_SEARCH_FILTERS: ProviderSearchFilters = {
  query: '',
  categoryId: 'all',
  commune: '',
  quartier: '',
  minPriceFc: '',
  maxPriceFc: '',
  minRating: 0,
  verifiedOnly: false,
  availableOnly: false,
  sortBy: 'relevance',
};

/**
 * Masque partiellement le numéro pour ne jamais l'exposer publiquement en entier.
 */
export function maskPhoneNumber(dialCode: string, rawDigits: string): string {
  const digits = sanitizePhoneDigits(rawDigits);
  if (digits.length === 0) {
    return 'Non renseigné';
  }
  if (digits.length <= 4) {
    return `${dialCode} ••••`;
  }
  const head = digits.slice(0, 2);
  const tail = digits.slice(-2);
  return `${dialCode} ${head} ••• •• ${tail}`;
}

/**
 * Filtre et trie les prestataires de démonstration selon tous les critères de Recherche.
 */
export function filterAndSortProviders(
  providers: readonly DemoProvider[],
  filters: ProviderSearchFilters,
): DemoProvider[] {
  const q = filters.query.trim().toLowerCase();
  const qQuartier = filters.quartier.trim().toLowerCase();
  const minPrice = filters.minPriceFc.trim() ? Number(filters.minPriceFc) : null;
  const maxPrice = filters.maxPriceFc.trim() ? Number(filters.maxPriceFc) : null;

  const filtered = providers.filter((p) => {
    if (filters.categoryId !== 'all' && p.categoryId !== filters.categoryId) {
      return false;
    }
    if (filters.commune && p.commune.toLowerCase() !== filters.commune.toLowerCase()) {
      return false;
    }
    if (qQuartier && !p.quartier.toLowerCase().includes(qQuartier)) {
      return false;
    }
    if (minPrice !== null && !Number.isNaN(minPrice) && p.basePriceFc < minPrice) {
      return false;
    }
    if (maxPrice !== null && !Number.isNaN(maxPrice) && p.basePriceFc > maxPrice) {
      return false;
    }
    if (filters.minRating > 0 && p.rating < filters.minRating) {
      return false;
    }
    if (filters.verifiedOnly && !p.isVerified) {
      return false;
    }
    if (filters.availableOnly && !p.isAvailableNow) {
      return false;
    }
    if (q) {
      const haystack = `${p.fullName} ${p.profession} ${p.commune} ${p.quartier} ${p.skills.join(' ')}`.toLowerCase();
      if (!haystack.includes(q)) {
        return false;
      }
    }
    return true;
  });

  const userCommuneLower = (filters.userCommune ?? 'Gombe').toLowerCase();

  return [...filtered].sort((a, b) => {
    switch (filters.sortBy) {
      case 'rating':
        return b.rating - a.rating || b.reviewCount - a.reviewCount;
      case 'price_asc':
        return a.basePriceFc - b.basePriceFc || b.rating - a.rating;
      case 'nearest': {
        const aMatch = a.commune.toLowerCase() === userCommuneLower ? 1 : 0;
        const bMatch = b.commune.toLowerCase() === userCommuneLower ? 1 : 0;
        if (aMatch !== bMatch) return bMatch - aMatch;
        return Number(b.isAvailableNow) - Number(a.isAvailableNow) || b.rating - a.rating;
      }
      case 'relevance':
      default: {
        const scoreA =
          (a.isRecommended ? 2 : 0) + (a.isVerified ? 1 : 0) + a.rating * 0.5;
        const scoreB =
          (b.isRecommended ? 2 : 0) + (b.isVerified ? 1 : 0) + b.rating * 0.5;
        return scoreB - scoreA;
      }
    }
  });
}

/**
 * Filtre les conversations de démonstration par recherche et onglet (Tous / Non lus).
 */
export function filterConversations(
  conversations: readonly DemoConversation[],
  query: string,
  filterTab: 'all' | 'unread',
): DemoConversation[] {
  const q = query.trim().toLowerCase();
  return conversations.filter((conv) => {
    if (filterTab === 'unread' && conv.unreadCount === 0) {
      return false;
    }
    if (q) {
      const haystack = `${conv.participantName} ${conv.participantRole} ${conv.lastMessage}`.toLowerCase();
      if (!haystack.includes(q)) {
        return false;
      }
    }
    return true;
  });
}

/**
 * Ajoute localement un message de démonstration dans une conversation en mémoire.
 */
export function appendDemoMessage(
  conversations: readonly DemoConversation[],
  conversationId: string,
  rawText: string,
  timestamp = "À l'instant",
): DemoConversation[] {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return [...conversations];
  }

  return conversations.map((conv) => {
    if (conv.id !== conversationId) {
      return conv;
    }
    const nextMsg = {
      id: `local-${Date.now()}-${conv.messages.length + 1}`,
      sender: 'me' as const,
      text: trimmed,
      timestamp,
    };
    return {
      ...conv,
      lastMessage: trimmed,
      lastTime: timestamp,
      unreadCount: 0,
      messages: [...conv.messages, nextMsg],
    };
  });
}

/**
 * Marque une conversation comme lue localement lors de son ouverture.
 */
export function markConversationAsRead(
  conversations: readonly DemoConversation[],
  conversationId: string,
): DemoConversation[] {
  return conversations.map((conv) =>
    conv.id === conversationId && conv.unreadCount > 0
      ? { ...conv, unreadCount: 0 }
      : conv,
  );
}

/**
 * Ouvre ou crée localement une conversation avec un prestataire de démonstration.
 */
export function openOrCreateProviderConversation(
  conversations: readonly DemoConversation[],
  provider: DemoProvider,
): { conversations: DemoConversation[]; conversationId: string } {
  const existing = conversations.find((c) => c.providerId === provider.id);
  if (existing) {
    return {
      conversations: markConversationAsRead(conversations, existing.id),
      conversationId: existing.id,
    };
  }

  const newConv: DemoConversation = {
    id: `conv-prov-${provider.id}`,
    providerId: provider.id,
    participantName: provider.fullName,
    participantRole: `${provider.profession} · ${provider.commune}`,
    initials: provider.initials,
    lastMessage: 'Nouvelle conversation de démonstration prête.',
    lastTime: 'Maintenant',
    unreadCount: 0,
    isOnline: provider.isAvailableNow,
    messages: [],
  };

  return {
    conversations: [newConv, ...conversations],
    conversationId: newConv.id,
  };
}

export interface ProfileEditValidationErrors {
  lastName?: string;
  firstName?: string;
  phoneDigits?: string;
  commune?: string;
  quartier?: string;
  mainProfession?: string;
}

export function validateProfileEdit(profile: UserProfileState): {
  isValid: boolean;
  errors: ProfileEditValidationErrors;
} {
  const errors: ProfileEditValidationErrors = {};
  const digits = sanitizePhoneDigits(profile.phoneDigits);

  if (profile.lastName.trim().length < 2) {
    errors.lastName = 'Le nom doit contenir au moins 2 caractères.';
  }
  if (profile.firstName.trim().length < 2) {
    errors.firstName = 'Le prénom doit contenir au moins 2 caractères.';
  }
  if (digits.length > 0 && digits.length < 9) {
    errors.phoneDigits = 'Le numéro doit contenir au moins 9 chiffres.';
  }
  if (!profile.commune.trim()) {
    errors.commune = 'Veuillez choisir une commune.';
  }
  if (profile.quartier.trim().length < 2) {
    errors.quartier = 'Veuillez renseigner votre quartier.';
  }
  if (
    profile.accountType === 'provider' &&
    profile.providerDetails.mainProfession.trim().length < 2
  ) {
    errors.mainProfession = 'Veuillez indiquer votre métier principal.';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}

export interface PromotedShowcaseItem {
  promotion: import('../data/sungaMockData').ProviderPromotion;
  provider: DemoProvider;
}

function toIsoDateDay(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Règle commerciale absolue :
 * Seuls les prestataires dont isPromoted === true, promotionStatus === 'active'
 * et dont la période [promotionStartDate, promotionEndDate] est valide peuvent apparaître.
 */
export function isPromotionActive(
  promotion: import('../data/sungaMockData').ProviderPromotion,
  referenceDate: Date = new Date(),
): boolean {
  if (!promotion.isPromoted || promotion.promotionStatus !== 'active') {
    return false;
  }
  if (!promotion.promotionStartDate || !promotion.promotionEndDate) {
    return false;
  }
  const todayIso = toIsoDateDay(referenceDate);
  return (
    todayIso >= promotion.promotionStartDate &&
    todayIso <= promotion.promotionEndDate
  );
}

/**
 * Retourne exclusivement les cartes « À LA UNE » ayant une promotion active et valide.
 * Les prestataires gratuits et expirés sont strictement exclus.
 */
export function getActivePromotedShowcase(
  providers: readonly DemoProvider[],
  promotions: readonly import('../data/sungaMockData').ProviderPromotion[],
  referenceDate: Date = new Date(),
  categoryId?: ServiceCategoryId | null,
): PromotedShowcaseItem[] {
  const providerById = new Map(providers.map((p) => [p.id, p]));
  const items: PromotedShowcaseItem[] = [];
  const seenProviders = new Set<string>();

  for (const promo of promotions) {
    if (!isPromotionActive(promo, referenceDate)) continue;
    if (seenProviders.has(promo.providerId)) continue;
    const provider = providerById.get(promo.providerId);
    if (!provider) continue;
    if (categoryId && provider.categoryId !== categoryId) continue;
    seenProviders.add(provider.id);
    items.push({ promotion: promo, provider });
  }

  return items;
}

export type ShowcaseMediaFilter = 'all' | 'photos' | 'videos';

/**
 * Filtre les publications mises en avant actives selon le filtre média (Tous, Photos, Vidéos)
 * et le champ de recherche (prestataire, métier, commune, quartier ou compétence).
 */
export function filterPromotedShowcase(
  items: readonly PromotedShowcaseItem[],
  mediaFilter: ShowcaseMediaFilter,
  rawQuery: string,
): PromotedShowcaseItem[] {
  const query = rawQuery.trim().toLowerCase();

  return items.filter(({ promotion, provider }) => {
    if (mediaFilter === 'videos' && promotion.mediaType !== 'video') {
      return false;
    }
    if (mediaFilter === 'photos' && promotion.mediaType === 'video') {
      return false;
    }
    if (query) {
      const haystack = `${provider.fullName} ${provider.profession} ${provider.commune} ${provider.quartier} ${provider.skills.join(' ')} ${promotion.mediaTitle}`.toLowerCase();
      if (!haystack.includes(query)) {
        return false;
      }
    }
    return true;
  });
}

/**
 * Découpe progressivement la grille pour limiter l'usage réseau mobile.
 */
export function paginateShowcaseItems<T>(
  items: readonly T[],
  visibleCount: number,
): { visibleItems: T[]; hasMore: boolean; remainingCount: number } {
  const safeCount = Math.max(0, visibleCount);
  const visibleItems = items.slice(0, safeCount);
  const remainingCount = Math.max(0, items.length - visibleItems.length);
  return {
    visibleItems,
    hasMore: remainingCount > 0,
    remainingCount,
  };
}

/**
 * Prestataires à proximité selon commune et quartier (gratuit et payant sans favoritisme).
 */
export function getNearbyProviders(
  providers: readonly DemoProvider[],
  userCommune: string,
  userQuartier: string,
  categoryId?: ServiceCategoryId | null,
  limit = 4,
): DemoProvider[] {
  const communeLower = userCommune.trim().toLowerCase();
  const quartierLower = userQuartier.trim().toLowerCase();

  return providers
    .filter((p) => !categoryId || p.categoryId === categoryId)
    .slice()
    .sort((a, b) => {
      const aQuartier = quartierLower && a.quartier.toLowerCase() === quartierLower ? 2 : 0;
      const bQuartier = quartierLower && b.quartier.toLowerCase() === quartierLower ? 2 : 0;
      const aCommune = communeLower && a.commune.toLowerCase() === communeLower ? 1 : 0;
      const bCommune = communeLower && b.commune.toLowerCase() === communeLower ? 1 : 0;
      const proximityDiff = bQuartier + bCommune - (aQuartier + aCommune);
      if (proximityDiff !== 0) return proximityDiff;
      return Number(b.isAvailableNow) - Number(a.isAvailableNow) || b.rating - a.rating;
    })
    .slice(0, limit);
}

/**
 * Classement « Les mieux notés » : strictement basé sur les notes et avis.
 * Une mise en avant payante ne modifie jamais cet ordre.
 */
export function getTopRatedProviders(
  providers: readonly DemoProvider[],
  categoryId?: ServiceCategoryId | null,
  limit = 4,
): DemoProvider[] {
  return providers
    .filter((p) => !categoryId || p.categoryId === categoryId)
    .slice()
    .sort((a, b) => b.rating - a.rating || b.reviewCount - a.reviewCount)
    .slice(0, limit);
}

/**
 * Section « Découvrir les services » : diversité de métiers (gratuits et payants).
 */
export function getDiscoverProviders(
  providers: readonly DemoProvider[],
  categoryId?: ServiceCategoryId | null,
  limit = 6,
): DemoProvider[] {
  return providers
    .filter((p) => !categoryId || p.categoryId === categoryId)
    .slice()
    .reverse()
    .slice(0, limit);
}

