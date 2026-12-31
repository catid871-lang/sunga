import { AccountType } from '../utils/authValidation';

export type ServiceCategoryId =
  | 'plomberie'
  | 'electricite'
  | 'mecanique'
  | 'reparation-telephone'
  | 'informatique'
  | 'menage'
  | 'livraison'
  | 'autres';

export interface ServiceCategory {
  id: ServiceCategoryId;
  label: string;
  shortLabel: string;
  iconName: string;
  description: string;
}

export type PromotionStatus = 'active' | 'expired' | 'paused' | 'none';
export type ShowcaseMediaType = 'video' | 'photo' | 'realisation' | 'portfolio';

export interface ProviderPromotion {
  providerId: string;
  isPromoted: boolean;
  promotionStatus: PromotionStatus;
  promotionStartDate: string;
  promotionEndDate: string;
  mediaType: ShowcaseMediaType;
  mediaUrl: string;
  posterUrl?: string;
  mediaTitle: string;
  mediaCaption: string;
  durationLabel?: string;
  cardAspect?: '3/4' | '4/5' | '9/14';
}

export interface RealisationMediaItem {
  id: string;
  title: string;
  caption: string;
  mediaUrl: string;
  storagePath?: string;
  isUnavailable?: boolean;
  unavailableReason?: 'empty_path' | 'client_unavailable' | 'signing_failed';
}

export interface ProviderDemoReview {
  id: string;
  author: string;
  commune: string;
  rating: number;
  comment: string;
  dateLabel: string;
}

export interface DemoProvider {
  id: string;
  fullName: string;
  initials: string;
  accentShade: string;
  profession: string;
  categoryId: ServiceCategoryId;
  commune: string;
  quartier: string;
  rating: number;
  reviewCount: number;
  basePriceFc: number;
  priceLabel: string;
  isVerified: boolean;
  isAvailableNow: boolean;
  isRecommended: boolean;
  yearsExperience: number;
  skills: readonly string[];
  bio: string;
  shortDescription: string;
  portfolioPlaceholders: readonly string[];
  videoDemoTitle: string;
  avatarMediaUrl: string;
  videoMediaUrl?: string;
  realisationGallery: readonly RealisationMediaItem[];
  interventionZone: string;
  availabilitySchedule: string;
  demoReviews: readonly ProviderDemoReview[];
  // Métadonnées facultatives permettant de distinguer les données réelles des données de démo
  // sans inventer de valeurs par défaut (ex. note 4.8, disponibilité, tarif, expérience).
  isDemo?: boolean;
  hasRating?: boolean;
  hasBasePrice?: boolean;
  availabilityKnown?: boolean;
  yearsExperienceKnown?: boolean;
  categoryKnown?: boolean;
  coveredCommunes?: readonly string[];
  serviceCategoryIds?: readonly string[];
  searchablePersonName?: string;
}

export interface ChatMessage {
  id: string;
  sender: 'me' | 'them';
  text: string;
  timestamp: string;
  createdAt?: string;
  dateGroupLabel?: string;
  editedAt?: string | null;
  deletedAt?: string | null;
  messageType?: string;
  senderId?: string;
  replyTo?: string | null;
  replyPreview?: import('../chat/chatTypes').ChatReplyPreview;
  deliveryStatus?: import('../chat/chatTypes').ChatDeliveryStatus;
  attachments?: readonly import('../chat/chatTypes').ChatAttachment[];
}

export interface DemoConversation {
  id: string;
  providerId?: string;
  participantUserId?: string;
  participantAccountType?: 'client' | 'provider' | null;
  participantName: string;
  participantRole: string;
  initials: string;
  avatarUrl?: string;
  locationLabel?: string;
  lastMessage: string;
  lastTime: string;
  unreadCount: number;
  isOnline?: boolean;
  availabilityKnown?: boolean;
  isArchived?: boolean;
  muted?: boolean;
  updatedAt?: string;
  lastReadAt?: string | null;
  otherMemberLastReadAt?: string | null;
  isDemo?: boolean;
  isVerified?: boolean;
  dataSource?: import('../chat/chatTypes').ChatDataSource;
  messages: readonly ChatMessage[];
}

export interface ProviderPublishedService {
  id: string;
  title: string;
  category: string;
  description: string;
  price: string;
  commune: string;
  date: string;
}

export interface ProviderProfileDetails {
  displayName?: string;
  mainProfession: string;
  categoryName?: string;
  deferredCategoryName?: string | null;
  skills: string;
  yearsExperience: string;
  description: string;
  indicativeRates: string;
  minPrice?: number | null;
  maxPrice?: number | null;
  currency?: string;
  interventionZone: string;
  availability: string;
  videoDemoLabel: string;
  portfolioLabels: readonly string[];
  publishedServices?: readonly ProviderPublishedService[];
  isVerifiedDemo: boolean;
  isVisible?: boolean;
  accountStatus?: string;
  verificationBadgeStatus?: string;
  verificationValidUntil?: string | null;
  promotionStatus?: PromotionStatus;
  promotionStartDate?: string;
  promotionEndDate?: string;
  promotionMediaType?: ShowcaseMediaType;
  promotionMediaUrl?: string;
}

export interface UserProfileState {
  authUserId?: string | null;
  isVisitor?: boolean;
  email?: string;
  preferredLanguage?: string;
  avatarPath?: string | null;
  avatarPublicUrl?: string | null;
  accountType: AccountType;
  lastName: string;
  middleName: string;
  firstName: string;
  dialCode: string;
  phoneDigits: string;
  commune: string;
  quartier: string;
  joinedDemoDate: string;
  providerDetails: ProviderProfileDetails;
}

export const SERVICE_CATEGORIES: readonly ServiceCategory[] = [
  {
    id: 'plomberie',
    label: 'Plomberie',
    shortLabel: 'Plomberie',
    iconName: 'water-outline',
    description: 'Fuites, robinetterie, canalisations et installations sanitaires.',
  },
  {
    id: 'electricite',
    label: 'Électricité',
    shortLabel: 'Électricité',
    iconName: 'flash-outline',
    description: 'Câblage, tableaux, groupes électrogènes et panneaux solaires.',
  },
  {
    id: 'mecanique',
    label: 'Mécanique',
    shortLabel: 'Mécanique',
    iconName: 'car-outline',
    description: 'Diagnostic, vidange, freins et entretien automobile.',
  },
  {
    id: 'reparation-telephone',
    label: 'Réparation téléphone',
    shortLabel: 'Téléphones',
    iconName: 'phone-portrait-outline',
    description: 'Écrans, batteries, connecteurs de charge et logiciels.',
  },
  {
    id: 'informatique',
    label: 'Informatique',
    shortLabel: 'Informatique',
    iconName: 'laptop-outline',
    description: 'Dépannage PC, réseaux Wi-Fi, logiciels et maintenance.',
  },
  {
    id: 'menage',
    label: 'Ménage',
    shortLabel: 'Ménage',
    iconName: 'sparkles-outline',
    description: 'Entretien de maison, bureaux et nettoyage approfondi.',
  },
  {
    id: 'livraison',
    label: 'Livraison',
    shortLabel: 'Livraison',
    iconName: 'bicycle-outline',
    description: 'Courses rapides, colis et plis à travers Kinshasa.',
  },
  {
    id: 'autres',
    label: 'Autres services',
    shortLabel: 'Autres',
    iconName: 'grid-outline',
    description: 'Menuiserie, peinture, climatisation et petits travaux.',
  },
] as const;

export const DEMO_PROVIDERS: readonly DemoProvider[] = [] as const;

export const DEMO_PROMOTIONS: readonly ProviderPromotion[] = [] as const;

export const DEMO_CONVERSATIONS: readonly DemoConversation[] = [] as const;

export const EMPTY_USER_PROFILE: UserProfileState = {
  authUserId: null,
  email: '',
  accountType: 'client',
  lastName: '',
  middleName: '',
  firstName: '',
  dialCode: '+243',
  phoneDigits: '',
  commune: '',
  quartier: '',
  joinedDemoDate: '',
  providerDetails: {
    mainProfession: '',
    skills: '',
    yearsExperience: '',
    description: '',
    indicativeRates: '',
    minPrice: null,
    maxPrice: null,
    currency: 'CDF',
    interventionZone: '',
    availability: '',
    videoDemoLabel: '',
    portfolioLabels: [],
    publishedServices: [],
    isVerifiedDemo: false,
    isVisible: false,
    verificationBadgeStatus: 'unverified',
    promotionStatus: 'none',
    promotionStartDate: '',
    promotionEndDate: '',
    promotionMediaType: 'photo',
    promotionMediaUrl: undefined,
  },
};

export const DEFAULT_DEMO_PROFILE: UserProfileState = EMPTY_USER_PROFILE;
