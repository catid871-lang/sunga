import {
  DemoConversation,
  DemoProvider,
  ServiceCategoryId,
  UserProfileState,
} from '../data/sungaMockData';
import { sanitizePhoneDigits } from './authValidation';

export type MainTabId = 'home' | 'search' | 'chat' | 'profile' | 'settings';

export const MAIN_TABS: readonly MainTabId[] = [
  'home',
  'search',
  'chat',
  'profile',
  'settings',
];

export type ProviderSortBy = 'relevance' | 'nearest' | 'rating' | 'price_asc';

export interface ProviderSearchFilters {
  query: string;
  categoryId: ServiceCategoryId | 'all' | (string & {});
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
    if (filters.categoryId !== 'all') {
      const matchesPrimary = p.categoryId === filters.categoryId;
      const matchesService = Boolean(p.serviceCategoryIds?.includes(filters.categoryId));
      if (!matchesPrimary && !matchesService) {
        return false;
      }
    }
    if (filters.commune) {
      const targetCommune = filters.commune.trim().toLowerCase();
      const matchesPrimaryCommune = p.commune.toLowerCase() === targetCommune;
      const matchesCoveredArea = Boolean(
        p.coveredCommunes?.some((c) => c.toLowerCase() === targetCommune),
      );
      if (!matchesPrimaryCommune && !matchesCoveredArea) {
        return false;
      }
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
      const haystack = `${p.fullName} ${p.searchablePersonName ?? ''} ${p.profession} ${p.commune} ${(p.coveredCommunes ?? []).join(' ')} ${p.quartier} ${p.skills.join(' ')}`.toLowerCase();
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

export type ChatFilterTab = 'all' | 'unread' | 'archived';

/**
 * Filtre les conversations par recherche et onglet (Toutes / Non lues / Archivées).
 */
export function filterConversations(
  conversations: readonly DemoConversation[],
  query: string,
  filterTab: ChatFilterTab,
): DemoConversation[] {
  const q = query.trim().toLowerCase();
  return conversations.filter((conv) => {
    const archived = Boolean(conv.isArchived);
    if (filterTab === 'archived') {
      if (!archived) return false;
    } else {
      if (archived) return false;
      if (filterTab === 'unread' && conv.unreadCount === 0) {
        return false;
      }
    }

    if (q) {
      const haystack = `${conv.participantName} ${conv.participantRole} ${conv.locationLabel ?? ''} ${conv.lastMessage}`.toLowerCase();
      if (!haystack.includes(q)) {
        return false;
      }
    }
    return true;
  });
}

function formatCurrentChatTime(date: Date = new Date()): string {
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}

export function getMessageDateLabel(message: import('../data/sungaMockData').ChatMessage): string {
  if (message.dateGroupLabel) {
    return message.dateGroupLabel;
  }
  if (message.createdAt) {
    const date = new Date(message.createdAt);
    if (!Number.isNaN(date.getTime())) {
      const now = new Date();
      const todayKey = now.toDateString();
      const yesterday = new Date(now);
      yesterday.setDate(now.getDate() - 1);
      if (date.toDateString() === todayKey) return "Aujourd'hui";
      if (date.toDateString() === yesterday.toDateString()) return 'Hier';
      return date.toLocaleDateString('fr-FR', {
        day: 'numeric',
        month: 'short',
        year: date.getFullYear() !== now.getFullYear() ? 'numeric' : undefined,
      });
    }
  }
  if (message.timestamp === 'Hier') return 'Hier';
  if (message.timestamp === 'Lun') return 'Lundi';
  if (message.timestamp === 'Dim') return 'Dimanche';
  return "Aujourd'hui";
}

export function resolveConversationAvailability(
  conversation: Pick<DemoConversation, 'availabilityKnown' | 'isOnline'>,
): 'Disponible' | 'Hors ligne' | null {
  if (conversation.availabilityKnown !== true) {
    return null;
  }
  return conversation.isOnline === true ? 'Disponible' : 'Hors ligne';
}

export function canSendMessageDraft(
  draftText: string,
  pendingAttachmentsCount: number,
): boolean {
  return draftText.trim().length > 0 || pendingAttachmentsCount > 0;
}

export function computeComposerTextareaHeight(
  scrollHeight: number,
  minHeight = 40,
  maxHeight = 112,
): number {
  if (!Number.isFinite(scrollHeight) || scrollHeight <= minHeight) {
    return minHeight;
  }
  return Math.min(Math.ceil(scrollHeight), maxHeight);
}

/**
 * Ajoute localement un message (texte et/ou pièces jointes) dans une conversation en mémoire.
 */
export function appendDemoMessage(
  conversations: readonly DemoConversation[],
  conversationId: string,
  rawText: string,
  timestamp?: string,
  attachments: readonly import('../chat/chatTypes').ChatAttachment[] = [],
  replyTo?: import('../chat/chatTypes').ChatReplyPreview | null,
): DemoConversation[] {
  const trimmed = rawText.trim();
  if (!trimmed && attachments.length === 0) {
    return [...conversations];
  }

  const now = new Date();
  const timeLabel = timestamp ?? formatCurrentChatTime(now);
  const summaryText = trimmed
    ? trimmed
    : attachments.length === 1
      ? `Pièce jointe : ${attachments[0].name}`
      : `${attachments.length} pièces jointes`;

  return conversations.map((conv) => {
    if (conv.id !== conversationId) {
      return conv;
    }
    const nextMsg: import('../data/sungaMockData').ChatMessage = {
      id: `local-${Date.now()}-${conv.messages.length + 1}`,
      sender: 'me',
      text: trimmed,
      timestamp: timeLabel,
      createdAt: now.toISOString(),
      dateGroupLabel: "Aujourd'hui",
      deliveryStatus: 'sent_local',
      ...(replyTo ? { replyTo: replyTo.id, replyPreview: replyTo } : {}),
      ...(attachments.length > 0 ? { attachments: [...attachments] } : {}),
    };
    return {
      ...conv,
      lastMessage: summaryText,
      lastTime: timeLabel,
      unreadCount: 0,
      isArchived: false,
      updatedAt: now.toISOString(),
      messages: [...conv.messages, nextMsg],
    };
  });
}

/**
 * Marque une conversation comme lue localement.
 */
export function markConversationAsRead(
  conversations: readonly DemoConversation[],
  conversationId: string,
): DemoConversation[] {
  return conversations.map((conv) => {
    if (conv.id !== conversationId) return conv;
    const hasUnread = conv.unreadCount > 0;
    const hasSentUnread = conv.messages.some(
      (m) => m.sender === 'me' && m.deliveryStatus === 'sent_local',
    );
    if (!hasUnread && !hasSentUnread) return conv;
    return {
      ...conv,
      unreadCount: 0,
      messages: conv.messages.map((m) =>
        m.sender === 'me' && m.deliveryStatus === 'sent_local'
          ? { ...m, deliveryStatus: 'read_local' as const }
          : m,
      ),
    };
  });
}

/**
 * Archive ou désarchive une conversation localement.
 */
export function archiveConversation(
  conversations: readonly DemoConversation[],
  conversationId: string,
  archived = true,
): DemoConversation[] {
  return conversations.map((conv) =>
    conv.id === conversationId
      ? {
          ...conv,
          isArchived: archived,
          unreadCount: archived ? 0 : conv.unreadCount,
          updatedAt: new Date().toISOString(),
        }
      : conv,
  );
}

const ARCHIVED_CONVERSATIONS_STORAGE_PREFIX = '@sunga_archived_convs_v1:';

export function loadLocalArchivedConversationIds(userId: string): Set<string> {
  if (!userId || typeof window === 'undefined' || !window.localStorage) {
    return new Set();
  }
  try {
    const raw = window.localStorage.getItem(`${ARCHIVED_CONVERSATIONS_STORAGE_PREFIX}${userId}`);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? new Set(parsed.filter((id): id is string => typeof id === 'string'))
      : new Set();
  } catch {
    return new Set();
  }
}

export function persistLocalArchivedConversationPreference(
  userId: string,
  conversationId: string,
  archived: boolean,
): void {
  if (!userId || !conversationId || typeof window === 'undefined' || !window.localStorage) {
    return;
  }
  const current = loadLocalArchivedConversationIds(userId);
  if (archived) {
    current.add(conversationId);
  } else {
    current.delete(conversationId);
  }
  try {
    window.localStorage.setItem(
      `${ARCHIVED_CONVERSATIONS_STORAGE_PREFIX}${userId}`,
      JSON.stringify(Array.from(current)),
    );
  } catch {
    // Stockage local indisponible
  }
}

export function applyLocalArchivedPreferences(
  conversations: readonly DemoConversation[],
  userId?: string | null,
): DemoConversation[] {
  if (!userId) return [...conversations];
  const archivedIds = loadLocalArchivedConversationIds(userId);
  if (archivedIds.size === 0) return [...conversations];
  return conversations.map((conv) =>
    archivedIds.has(conv.id)
      ? { ...conv, isArchived: true, unreadCount: 0 }
      : conv,
  );
}

export type MessagesScreenState =
  | 'loading'
  | 'error'
  | 'list'
  | 'empty_search'
  | 'empty_unread'
  | 'empty_archived'
  | 'empty_all';

export interface MessagesScreenStateInput {
  isLoading: boolean;
  loadError?: string | null;
  searchQuery: string;
  filterTab: ChatFilterTab;
  filteredCount: number;
}

/**
 * Détermine les 7 états de l'écran Messages de façon déterministe :
 * loading, error, list, empty_search, empty_unread, empty_archived, empty_all.
 */
export function resolveMessagesScreenState({
  isLoading,
  loadError,
  searchQuery,
  filterTab,
  filteredCount,
}: MessagesScreenStateInput): MessagesScreenState {
  if (isLoading) {
    return 'loading';
  }
  if (loadError && loadError.trim().length > 0) {
    return 'error';
  }
  if (filteredCount > 0) {
    return 'list';
  }
  if (searchQuery.trim().length > 0) {
    return 'empty_search';
  }
  if (filterTab === 'unread') {
    return 'empty_unread';
  }
  if (filterTab === 'archived') {
    return 'empty_archived';
  }
  return 'empty_all';
}

const ATTACHMENT_KIND_PREVIEW_LABELS: Record<
  import('../chat/chatTypes').ChatAttachmentKind,
  string
> = {
  image: 'Photo',
  video: 'Vidéo',
  pdf: 'Document PDF',
  audio: 'Fichier audio',
  word: 'Document',
  archive: 'Archive',
  code: 'Fichier code',
  file: 'Pièce jointe',
};

function inferAttachmentLabelFromLegacySummary(rawSummary: string): string {
  const lower = rawSummary.toLowerCase();
  if (/\.(png|jpe?g|webp|gif|heic)\b/.test(lower)) return 'Photo';
  if (/\.(mp4|mov|webm|mkv)\b/.test(lower)) return 'Vidéo';
  if (/\.pdf\b/.test(lower)) return 'Document PDF';
  if (/\.(mp3|wav|m4a|ogg|aac)\b/.test(lower)) return 'Fichier audio';
  if (/\.(docx?|odt)\b/.test(lower)) return 'Document';
  if (/\.(zip|rar|7z|tar|gz)\b/.test(lower)) return 'Archive';
  if (/\.(html?|svg|css|jsx?|tsx?|sql|json)\b/.test(lower)) return 'Fichier code';
  return 'Pièce jointe';
}

export interface ConversationPreviewResult {
  text: string;
  isAttachment: boolean;
  attachmentKind?: import('../chat/chatTypes').ChatAttachmentKind;
}

/**
 * Formate l'aperçu du dernier message sur 1 ligne sans exposer les noms bruts de fichiers.
 */
export function getConversationLastMessagePreview(
  conversation: DemoConversation,
): ConversationPreviewResult {
  const lastMsg = conversation.messages[conversation.messages.length - 1];
  const attachments = lastMsg?.attachments ?? [];

  if (attachments.length > 0) {
    const trimmedText = lastMsg?.text?.trim() ?? '';
    if (trimmedText) {
      return {
        text: trimmedText,
        isAttachment: true,
        attachmentKind: attachments[0].kind,
      };
    }
    const firstKind = attachments[0].kind;
    const label =
      attachments.length === 1
        ? ATTACHMENT_KIND_PREVIEW_LABELS[firstKind]
        : `${attachments.length} pièces jointes`;
    return {
      text: label,
      isAttachment: true,
      attachmentKind: firstKind,
    };
  }

  const summary = (conversation.lastMessage ?? '').trim();
  if (summary.startsWith('Pièce jointe :')) {
    return {
      text: inferAttachmentLabelFromLegacySummary(summary),
      isAttachment: true,
    };
  }

  return {
    text: summary || 'Nouvelle discussion',
    isAttachment: false,
  };
}

/**
 * Supprime localement une conversation de la liste de session sans modifier DEMO_CONVERSATIONS.
 */
export function deleteConversation(
  conversations: readonly DemoConversation[],
  conversationId: string,
): DemoConversation[] {
  return conversations.filter((conv) => conv.id !== conversationId);
}

/**
 * Active ou coupe les notifications locales d'une conversation.
 */
export function toggleConversationMute(
  conversations: readonly DemoConversation[],
  conversationId: string,
): DemoConversation[] {
  return conversations.map((conv) =>
    conv.id === conversationId ? { ...conv, muted: !conv.muted } : conv,
  );
}

/**
 * Ouvre ou crée localement une conversation avec un prestataire.
 */
export function openOrCreateProviderConversation(
  conversations: readonly DemoConversation[],
  provider: DemoProvider,
): { conversations: DemoConversation[]; conversationId: string } {
  const existing = conversations.find((c) => c.providerId === provider.id);
  if (existing) {
    const unarchived = existing.isArchived
      ? archiveConversation(conversations, existing.id, false)
      : conversations;
    return {
      conversations: markConversationAsRead(unarchived, existing.id),
      conversationId: existing.id,
    };
  }

  const availabilityKnown = provider.availabilityKnown !== false;
  const locationLabel = [provider.commune, provider.quartier].filter(Boolean).join(', ');
  const now = new Date();

  const newConv: DemoConversation = {
    id: `conv-prov-${provider.id}`,
    providerId: provider.id,
    participantName: provider.fullName,
    participantRole: provider.profession,
    locationLabel: locationLabel || undefined,
    avatarUrl: provider.avatarMediaUrl,
    initials: provider.initials,
    lastMessage: 'Discussion prête localement.',
    lastTime: formatCurrentChatTime(now),
    unreadCount: 0,
    availabilityKnown,
    isOnline: availabilityKnown ? provider.isAvailableNow : undefined,
    isArchived: false,
    isDemo: false,
    dataSource: 'local_session',
    updatedAt: now.toISOString(),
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

export type HomeFeedState =
  | 'loading'
  | 'error'
  | 'results'
  | 'empty_search'
  | 'initial_empty';

export interface HomeFeedStateInput {
  isLoading: boolean;
  loadError?: string | null;
  searchQuery: string;
  mediaFilter: ShowcaseMediaFilter;
  filteredItemsCount: number;
}

/**
 * Détermine de façon déterministe l'un des 5 états de l'écran Accueil :
 * 1. loading : chargement en cours
 * 2. error : erreur de récupération des données
 * 3. results : résultats à afficher
 * 4. empty_search : recherche ou filtre actif sans correspondance
 * 5. initial_empty : écran initial sans recherche active et sans publication disponible
 */
export function resolveHomeFeedState({
  isLoading,
  loadError,
  searchQuery,
  mediaFilter,
  filteredItemsCount,
}: HomeFeedStateInput): HomeFeedState {
  if (isLoading) {
    return 'loading';
  }
  if (loadError && loadError.trim().length > 0) {
    return 'error';
  }
  if (filteredItemsCount > 0) {
    return 'results';
  }
  const hasActiveSearchOrFilter =
    searchQuery.trim().length > 0 || mediaFilter !== 'all';
  if (hasActiveSearchOrFilter) {
    return 'empty_search';
  }
  return 'initial_empty';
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

export type ProfileRoleView = 'visitor' | 'client' | 'provider';

export type ProfileScreenState =
  | 'loading'
  | 'error'
  | 'visitor'
  | 'client'
  | 'provider';

export function resolveProfileRoleView(profile: UserProfileState): ProfileRoleView {
  if (profile.isVisitor) {
    return 'visitor';
  }
  return profile.accountType === 'provider' ? 'provider' : 'client';
}

export function resolveProfileScreenState(input: {
  isLoading?: boolean;
  loadError?: string | null;
  profile: UserProfileState;
}): ProfileScreenState {
  if (input.isLoading) {
    return 'loading';
  }
  if (input.loadError && input.loadError.trim().length > 0) {
    return 'error';
  }
  return resolveProfileRoleView(input.profile);
}

export interface ProfileHeaderSummary {
  fullName: string;
  initials: string;
  roleLabel: string;
  roleView: ProfileRoleView;
  showVerifiedBadge: boolean;
}

export function isVerificationBadgeValid(
  verificationBadgeStatus: unknown,
  verificationValidUntil?: string | null,
  nowMs: number = Date.now(),
): boolean {
  const status = String(verificationBadgeStatus ?? '').trim().toLowerCase();
  if (status !== 'verified') return false;
  if (verificationValidUntil === undefined || verificationValidUntil === null) {
    return true;
  }
  const trimmed = String(verificationValidUntil).trim();
  if (!trimmed) return true;
  const expiresMs = Date.parse(trimmed);
  if (Number.isNaN(expiresMs)) return false;
  return expiresMs > nowMs;
}

export function getProfileHeaderSummary(profile: UserProfileState): ProfileHeaderSummary {
  const roleView = resolveProfileRoleView(profile);
  if (roleView === 'visitor') {
    return {
      fullName: 'Visiteur',
      initials: 'VS',
      roleLabel: 'Accès libre',
      roleView,
      showVerifiedBadge: false,
    };
  }

  const fullName =
    [profile.firstName, profile.middleName, profile.lastName]
      .filter((part) => part.trim().length > 0)
      .join(' ') || 'Utilisateur SUNGA';

  const initials =
    `${profile.firstName.trim().slice(0, 1)}${profile.lastName.trim().slice(0, 1)}`.toUpperCase() ||
    'SG';

  const isProvider = roleView === 'provider';
  const showVerifiedBadge =
    isProvider &&
    Boolean(profile.providerDetails.isVerifiedDemo) &&
    isVerificationBadgeValid(
      profile.providerDetails.verificationBadgeStatus,
      profile.providerDetails.verificationValidUntil,
    );

  return {
    fullName,
    initials,
    roleLabel: isProvider ? 'Prestataire' : 'Client',
    roleView,
    showVerifiedBadge,
  };
}

/**
 * Formate le nom complet d'un expéditeur de notification système
 * en ajoutant un indicateur explicite de vérification uniquement si le compte est vérifié.
 */
export function formatSystemNotificationSender(
  fullName: string,
  isVerified = false,
): string {
  const normalizedName = fullName.trim() || 'SUNGA';
  if (!isVerified) {
    return normalizedName;
  }
  return normalizedName.endsWith(' (Vérifié)')
    ? normalizedName
    : `${normalizedName} (Vérifié)`;
}

export function toggleFavoriteProviderId(
  favoriteIds: readonly string[],
  providerId: string,
): string[] {
  if (!providerId.trim()) return [...favoriteIds];
  return favoriteIds.includes(providerId)
    ? favoriteIds.filter((id) => id !== providerId)
    : [providerId, ...favoriteIds];
}

export function getFavoriteProviders(
  providers: readonly DemoProvider[],
  favoriteIds: readonly string[],
): DemoProvider[] {
  const map = new Map(providers.map((p) => [p.id, p]));
  return favoriteIds
    .map((id) => map.get(id))
    .filter((p): p is DemoProvider => Boolean(p));
}

export interface LocalClientReview {
  id: string;
  missionId: string;
  providerId: string;
  providerName: string;
  providerProfession: string;
  rating: number;
  comment: string;
  createdAtLabel: string;
}

export function addLocalClientReview(
  existing: readonly LocalClientReview[],
  input: {
    missionId: string;
    providerId: string;
    providerName: string;
    providerProfession: string;
    rating: number;
    comment: string;
  },
): { reviews: LocalClientReview[]; error?: string } {
  const trimmed = input.comment.trim();
  if (input.rating < 1 || input.rating > 5) {
    return { reviews: [...existing], error: 'Veuillez choisir une note entre 1 et 5.' };
  }
  if (trimmed.length < 3) {
    return { reviews: [...existing], error: 'Veuillez rédiger un court avis.' };
  }
  if (existing.some((r) => r.missionId === input.missionId)) {
    return { reviews: [...existing], error: 'Un avis existe déjà pour cette mission.' };
  }

  const nextReview: LocalClientReview = {
    id: `rev-local-${Date.now()}`,
    missionId: input.missionId,
    providerId: input.providerId,
    providerName: input.providerName,
    providerProfession: input.providerProfession,
    rating: input.rating,
    comment: trimmed,
    createdAtLabel: new Date().toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }),
  };

  return { reviews: [nextReview, ...existing] };
}

export function getClientHistoryMissions(
  missions: readonly import('../missions/missionTypes').MissionRecord[],
): import('../missions/missionTypes').MissionRecord[] {
  return missions
    .filter(
      (m) =>
        m.stage === 'completed' ||
        m.stage === 'cancelled' ||
        m.stage === 'disputed' ||
        m.stage === 'work_declared_completed',
    )
    .slice()
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}
