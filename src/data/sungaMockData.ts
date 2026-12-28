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

/**
 * Profils fictifs de démonstration adaptés à Kinshasa.
 * Ces profils ne représentent pas de vrais prestataires inscrits.
 */
export const DEMO_PROVIDERS: readonly DemoProvider[] = [
  {
    id: 'prov-1',
    fullName: 'Patrick Nzuzi',
    initials: 'PN',
    accentShade: '#FF7A00',
    profession: 'Plombier sanitaire',
    categoryId: 'plomberie',
    commune: 'Gombe',
    quartier: 'Socimat',
    rating: 4.9,
    reviewCount: 42,
    basePriceFc: 25000,
    priceLabel: 'À partir de 25 000 FC',
    isVerified: true,
    isAvailableNow: true,
    isRecommended: true,
    yearsExperience: 7,
    skills: ['Détection de fuite', 'Chauffe-eau', 'Tuyauterie PVC & PPR'],
    shortDescription: 'Dépannage fuites, chauffe-eau et installations sanitaires à Gombe.',
    bio: 'Profil de démonstration : interventions rapides pour dépannage sanitaire, pose de robinetterie et installations neuves à Gombe et Lingwala.',
    portfolioPlaceholders: ['Installation salle de bain — Gombe', 'Rénovation colonne d’eau — Lingwala'],
    videoDemoTitle: 'Présentation atelier plomberie (démo 0:04)',
    avatarMediaUrl: '/assets/sunga/prov-1-photo.svg',
    videoMediaUrl: '/assets/sunga/prov-1-demo.mp4',
    realisationGallery: [
      {
        id: 'r1-1',
        title: 'Installation salle de bain — Gombe',
        caption: 'Tuyauterie PPR et robinetterie encastrée',
        mediaUrl: '/assets/sunga/prov-1-real1.svg',
      },
      {
        id: 'r1-2',
        title: 'Rénovation colonne d’eau — Lingwala',
        caption: 'Remplacement chauffe-eau et vannes d’arrêt',
        mediaUrl: '/assets/sunga/prov-1-real2.svg',
      },
    ],
    interventionZone: 'Gombe, Lingwala, Barumbu, Kintambo',
    availabilitySchedule: 'Lun – Sam · 07h30 – 19h00 (urgence démo)',
    demoReviews: [
      {
        id: 'rev-1',
        author: 'Nadine K. (avis démo)',
        commune: 'Gombe',
        rating: 5,
        comment: 'Fuite réparée proprement en moins d’une heure à Socimat.',
        dateLabel: 'Démo · il y a 2 jours',
      },
      {
        id: 'rev-2',
        author: 'Jean-Paul M. (avis démo)',
        commune: 'Lingwala',
        rating: 4.8,
        comment: 'Travail soigné sur le chauffe-eau et tarif annoncé d’avance.',
        dateLabel: 'Démo · la semaine dernière',
      },
    ],
  },
  {
    id: 'prov-2',
    fullName: 'Clarisse Mbuyi',
    initials: 'CM',
    accentShade: '#151515',
    profession: 'Électricienne bâtiment & solaire',
    categoryId: 'electricite',
    commune: 'Limete',
    quartier: 'Résidentiel',
    rating: 4.9,
    reviewCount: 38,
    basePriceFc: 30000,
    priceLabel: 'À partir de 30 000 FC',
    isVerified: true,
    isAvailableNow: true,
    isRecommended: true,
    yearsExperience: 6,
    skills: ['Onduleurs & solaire', 'Tableau électrique', 'Mise à la terre'],
    shortDescription: 'Sécurisation de circuits, pose d’inverseurs et kits solaires hybrides.',
    bio: 'Profil de démonstration : sécurisation de circuits résidentiels, pose d’inverseurs et maintenance solaire sur toute la ville.',
    portfolioPlaceholders: ['Tableau triphasé — Limete', 'Kit hybride 5kVA — Ngaliema'],
    videoDemoTitle: 'Présentation sécurité électrique (démo 0:04)',
    avatarMediaUrl: '/assets/sunga/prov-2-photo.svg',
    videoMediaUrl: '/assets/sunga/prov-2-demo.mp4',
    realisationGallery: [
      {
        id: 'r2-1',
        title: 'Tableau triphasé — Limete',
        caption: 'Mise aux normes différentielle et parafoudre',
        mediaUrl: '/assets/sunga/prov-2-real1.svg',
      },
      {
        id: 'r2-2',
        title: 'Kit hybride 5 kVA — Ngaliema',
        caption: 'Onduleur solaire + parc batteries lithium',
        mediaUrl: '/assets/sunga/prov-2-real2.svg',
      },
    ],
    interventionZone: 'Limete, Matete, Gombe, Ngaliema',
    availabilitySchedule: 'Lun – Sam · 08h00 – 18h00',
    demoReviews: [
      {
        id: 'rev-3',
        author: 'Pascal B. (avis démo)',
        commune: 'Limete',
        rating: 5,
        comment: 'Installation de l’inverseur solaire claire et très sécurisée.',
        dateLabel: 'Démo · il y a 4 jours',
      },
    ],
  },
  {
    id: 'prov-3',
    fullName: 'Jonathan Ilunga',
    initials: 'JI',
    accentShade: '#FF7A00',
    profession: 'Technicien smartphones',
    categoryId: 'reparation-telephone',
    commune: 'Kalamu',
    quartier: 'Matonge',
    rating: 4.8,
    reviewCount: 64,
    basePriceFc: 15000,
    priceLabel: 'À partir de 15 000 FC',
    isVerified: true,
    isAvailableNow: true,
    isRecommended: true,
    yearsExperience: 5,
    skills: ['Remplacement écran', 'Batterie & charge', 'Déblocage logiciel'],
    shortDescription: 'Réparation express Android et iPhone, écrans OLED et connecteurs.',
    bio: 'Profil de démonstration : réparation express Android et iPhone avec diagnostic transparent avant intervention.',
    portfolioPlaceholders: ['Remplacement OLED — Matonge', 'Micro-soudure port USB-C'],
    videoDemoTitle: 'Visite du poste de réparation (démo 0:04)',
    avatarMediaUrl: '/assets/sunga/prov-3-photo.svg',
    videoMediaUrl: '/assets/sunga/prov-3-demo.mp4',
    realisationGallery: [
      {
        id: 'r3-1',
        title: 'Remplacement OLED — Matonge',
        caption: 'Écran testé et calibré devant le client',
        mediaUrl: '/assets/sunga/prov-3-real1.svg',
      },
      {
        id: 'r3-2',
        title: 'Micro-soudure port USB-C',
        caption: 'Réparation carte de charge sous microscope',
        mediaUrl: '/assets/sunga/prov-3-real2.svg',
      },
    ],
    interventionZone: 'Kalamu, Kasa-Vubu, Lingwala, Gombe',
    availabilitySchedule: 'Lun – Dim · 09h00 – 19h30',
    demoReviews: [
      {
        id: 'rev-4',
        author: 'Sarah L. (avis démo)',
        commune: 'Kalamu',
        rating: 4.8,
        comment: 'Écran remplacé en 45 minutes avec garantie démo affichée.',
        dateLabel: 'Démo · il y a 3 jours',
      },
    ],
  },
  {
    id: 'prov-4',
    fullName: 'Serge Tshibangu',
    initials: 'ST',
    accentShade: '#151515',
    profession: 'Mécanicien auto & diagnostic',
    categoryId: 'mecanique',
    commune: 'Ngaliema',
    quartier: 'Joli Parc',
    rating: 4.7,
    reviewCount: 29,
    basePriceFc: 40000,
    priceLabel: 'À partir de 40 000 FC',
    isVerified: true,
    isAvailableNow: false,
    isRecommended: false,
    yearsExperience: 9,
    skills: ['Valise OBD2', 'Freinage & suspension', 'Entretien périodique'],
    shortDescription: 'Diagnostic électronique à domicile et entretien courant automobile.',
    bio: 'Profil de démonstration : diagnostic électronique à domicile et entretien courant sur véhicules japonais et européens.',
    portfolioPlaceholders: ['Diagnostic moteur — Ngaliema', 'Réfection système de freinage'],
    videoDemoTitle: 'Outillage de diagnostic mobile (démo)',
    avatarMediaUrl: '/assets/sunga/prov-4-photo.svg',
    realisationGallery: [
      {
        id: 'r4-1',
        title: 'Diagnostic moteur OBD2 — Ngaliema',
        caption: 'Lecture calculateur et remise à zéro capteurs',
        mediaUrl: '/assets/sunga/prov-4-photo.svg',
      },
    ],
    interventionZone: 'Ngaliema, Kintambo, Gombe, Mont-Ngafula',
    availabilitySchedule: 'Mar – Dim · Sur rendez-vous',
    demoReviews: [
      {
        id: 'rev-5',
        author: 'Hervé T. (avis démo)',
        commune: 'Ngaliema',
        rating: 4.7,
        comment: 'Diagnostic précis sur place sans devoir déplacer la voiture.',
        dateLabel: 'Démo · il y a 6 jours',
      },
    ],
  },
  {
    id: 'prov-5',
    fullName: 'Miriam Kankonde',
    initials: 'MK',
    accentShade: '#FF7A00',
    profession: 'Aide ménagère & entretien',
    categoryId: 'menage',
    commune: 'Bandalungwa',
    quartier: 'Bisengo',
    rating: 4.9,
    reviewCount: 51,
    basePriceFc: 18000,
    priceLabel: 'À partir de 18 000 FC',
    isVerified: true,
    isAvailableNow: true,
    isRecommended: true,
    yearsExperience: 4,
    skills: ['Nettoyage complet', 'Repassage soigné', 'Entretien bureaux'],
    shortDescription: 'Entretien régulier ou ponctuel pour appartements, villas et bureaux.',
    bio: 'Profil de démonstration : entretien régulier ou ponctuel pour appartements, villas et espaces professionnels.',
    portfolioPlaceholders: ['Remise en état appartement — Bandal', 'Entretien hebdomadaire bureaux'],
    videoDemoTitle: 'Présentation méthode d’entretien (démo 0:04)',
    avatarMediaUrl: '/assets/sunga/prov-5-photo.svg',
    videoMediaUrl: '/assets/sunga/prov-5-demo.mp4',
    realisationGallery: [
      {
        id: 'r5-1',
        title: 'Remise en état appartement — Bandal',
        caption: 'Nettoyage complet sols, vitres et cuisine',
        mediaUrl: '/assets/sunga/prov-5-real1.svg',
      },
      {
        id: 'r5-2',
        title: 'Entretien hebdomadaire bureaux',
        caption: 'Protocole hygiène et repassage soigné',
        mediaUrl: '/assets/sunga/prov-5-real2.svg',
      },
    ],
    interventionZone: 'Bandalungwa, Kintambo, Gombe, Lingwala',
    availabilitySchedule: 'Lun – Sam · 07h00 – 17h00',
    demoReviews: [
      {
        id: 'rev-6',
        author: 'Chantal V. (avis démo)',
        commune: 'Bandalungwa',
        rating: 5,
        comment: 'Ponctuelle et minutieuse, appartement impeccable.',
        dateLabel: 'Démo · hier',
      },
    ],
  },
  {
    id: 'prov-6',
    fullName: 'David Mukendi',
    initials: 'DM',
    accentShade: '#151515',
    profession: 'Technicien informatique & réseau',
    categoryId: 'informatique',
    commune: 'Lemba',
    quartier: 'Salongo',
    rating: 4.8,
    reviewCount: 33,
    basePriceFc: 20000,
    priceLabel: 'À partir de 20 000 FC',
    isVerified: false,
    isAvailableNow: true,
    isRecommended: false,
    yearsExperience: 5,
    skills: ['Réparation laptop', 'Configuration Wi-Fi', 'Sauvegarde données'],
    shortDescription: 'Dépannage PC, Wi-Fi PME et récupération de données à Lemba.',
    bio: 'Profil de démonstration : dépannage matériel et logiciel pour particuliers, étudiants et PME.',
    portfolioPlaceholders: ['Installation réseau PME — Lemba', 'Remplacement SSD & RAM'],
    videoDemoTitle: 'Dépannage poste de travail (démo)',
    avatarMediaUrl: '/assets/sunga/prov-6-photo.svg',
    realisationGallery: [
      {
        id: 'r6-1',
        title: 'Installation réseau PME — Lemba',
        caption: 'Routeurs mesh et câblage structuré',
        mediaUrl: '/assets/sunga/prov-6-photo.svg',
      },
    ],
    interventionZone: 'Lemba, Matete, Limete, Kisenso',
    availabilitySchedule: 'Lun – Sam · 08h30 – 18h30',
    demoReviews: [
      {
        id: 'rev-7',
        author: 'Étienne N. (avis démo)',
        commune: 'Lemba',
        rating: 4.8,
        comment: 'PC portable optimisé avec SSD et sauvegarde complète.',
        dateLabel: 'Démo · il y a 5 jours',
      },
    ],
  },
  {
    id: 'prov-7',
    fullName: 'Tresor Luyeye',
    initials: 'TL',
    accentShade: '#FF7A00',
    profession: 'Coursier & livraison moto',
    categoryId: 'livraison',
    commune: 'Matete',
    quartier: 'De Bonhomme',
    rating: 4.6,
    reviewCount: 47,
    basePriceFc: 8000,
    priceLabel: 'À partir de 8 000 FC',
    isVerified: true,
    isAvailableNow: true,
    isRecommended: false,
    yearsExperience: 3,
    skills: ['Courses express', 'Colis sécurisés', 'Suivi horaire'],
    shortDescription: 'Courses express et colis sécurisés entre Matete, Limete et Gombe.',
    bio: 'Profil de démonstration : acheminement de plis et commandes entre Matete, Limete, Gombe et Kintambo.',
    portfolioPlaceholders: ['Tournée express centre-ville', 'Livraison e-commerce Kinshasa'],
    videoDemoTitle: 'Présentation équipement livraison (démo)',
    avatarMediaUrl: '/assets/sunga/prov-7-photo.svg',
    realisationGallery: [
      {
        id: 'r7-1',
        title: 'Tournée express centre-ville',
        caption: 'Boîte étanche et remise sécurisée',
        mediaUrl: '/assets/sunga/prov-7-photo.svg',
      },
    ],
    interventionZone: 'Matete, Limete, Gombe, Kalamu, Kintambo',
    availabilitySchedule: 'Lun – Dim · 07h30 – 20h00',
    demoReviews: [
      {
        id: 'rev-8',
        author: 'Boutique Kin (avis démo)',
        commune: 'Limete',
        rating: 4.6,
        comment: 'Livraison rapide et confirmation de remise à l’heure.',
        dateLabel: 'Démo · il y a 3 jours',
      },
    ],
  },
  {
    id: 'prov-8',
    fullName: 'Benoît Kalombo',
    initials: 'BK',
    accentShade: '#151515',
    profession: 'Technicien climatisation & froid',
    categoryId: 'autres',
    commune: 'Kintambo',
    quartier: 'Magasin',
    rating: 4.7,
    reviewCount: 22,
    basePriceFc: 35000,
    priceLabel: 'À partir de 35 000 FC',
    isVerified: false,
    isAvailableNow: false,
    isRecommended: false,
    yearsExperience: 8,
    skills: ['Entretien split', 'Recharge gaz', 'Installation climatiseur'],
    shortDescription: 'Entretien complet, recharge gaz et installation de climatiseurs split.',
    bio: 'Profil de démonstration : nettoyage complet, dépannage et pose de climatiseurs résidentiels.',
    portfolioPlaceholders: ['Pose split 12 000 BTU — Kintambo', 'Entretien annuel groupe froid'],
    videoDemoTitle: 'Maintenance climatisation (démo)',
    avatarMediaUrl: '/assets/sunga/prov-8-photo.svg',
    realisationGallery: [
      {
        id: 'r8-1',
        title: 'Pose split 12 000 BTU — Kintambo',
        caption: 'Tirage au vide et contrôle étanchéité',
        mediaUrl: '/assets/sunga/prov-8-photo.svg',
      },
    ],
    interventionZone: 'Kintambo, Ngaliema, Bandalungwa, Gombe',
    availabilitySchedule: 'Lun – Sam · Sur rendez-vous',
    demoReviews: [
      {
        id: 'rev-9',
        author: 'Olivier S. (avis démo)',
        commune: 'Kintambo',
        rating: 4.7,
        comment: 'Climatiseur bien nettoyé et refroidissement retrouvé.',
        dateLabel: 'Démo · il y a 1 semaine',
      },
    ],
  },
  {
    id: 'prov-9',
    fullName: 'Chantal Mwadi',
    initials: 'CM',
    accentShade: '#151515',
    profession: 'Peinture & décoration intérieure',
    categoryId: 'autres',
    commune: 'Gombe',
    quartier: 'Kalina',
    rating: 4.8,
    reviewCount: 19,
    basePriceFc: 22000,
    priceLabel: 'À partir de 22 000 FC',
    isVerified: false,
    isAvailableNow: true,
    isRecommended: false,
    yearsExperience: 6,
    skills: ['Peinture acrylique', 'Enduit décoratif', 'Finitions soignées'],
    shortDescription: 'Peinture intérieure, enduit décoratif et rafraîchissement à Gombe.',
    bio: 'Profil de démonstration : rafraîchissement de murs, finitions intérieures et conseils couleurs pour maisons et bureaux.',
    portfolioPlaceholders: ['Salon moderne — Gombe Kalina', 'Bureau direction — Boulevard du 30 Juin'],
    videoDemoTitle: 'Finitions peinture intérieure (démo)',
    avatarMediaUrl: '/assets/sunga/prov-9-photo.svg',
    realisationGallery: [
      {
        id: 'r9-1',
        title: 'Salon moderne — Gombe Kalina',
        caption: 'Peinture mate lessivable et protection complète',
        mediaUrl: '/assets/sunga/prov-9-photo.svg',
      },
    ],
    interventionZone: 'Gombe, Lingwala, Kintambo',
    availabilitySchedule: 'Lun – Sam · 08h00 – 17h30',
    demoReviews: [
      {
        id: 'rev-10',
        author: 'Marc D. (avis démo)',
        commune: 'Gombe',
        rating: 4.8,
        comment: 'Chantier propre et rendu uniforme sur les deux pièces.',
        dateLabel: 'Démo · il y a 5 jours',
      },
    ],
  },
  {
    id: 'prov-10',
    fullName: 'Fiston Kabeya',
    initials: 'FK',
    accentShade: '#FF7A00',
    profession: 'Mécanicien & diagnostic auto',
    categoryId: 'mecanique',
    commune: 'Ngiri-Ngiri',
    quartier: 'Elengesa',
    rating: 4.5,
    reviewCount: 14,
    basePriceFc: 30000,
    priceLabel: 'À partir de 30 000 FC',
    isVerified: false,
    isAvailableNow: true,
    isRecommended: false,
    yearsExperience: 6,
    skills: ['Valise OBD2', 'Vidange complète', 'Freins & embrayage'],
    shortDescription: 'Diagnostic électronique et entretien rapide à Ngiri-Ngiri et Kasa-Vubu.',
    bio: 'Profil de démonstration : entretien moteur, diagnostic électronique mobile et freinage pour véhicules particuliers.',
    portfolioPlaceholders: ['Diagnostic moteur — Ngiri-Ngiri', 'Entretien freinage complet'],
    videoDemoTitle: 'Démonstration diagnostic OBD2 (démo 0:04)',
    avatarMediaUrl: '/assets/sunga/prov-10-photo.svg',
    videoMediaUrl: '/assets/sunga/prov-10-demo.mp4',
    realisationGallery: [
      {
        id: 'r10-1',
        title: 'Diagnostic moteur — Ngiri-Ngiri',
        caption: 'Contrôle complet capteurs et injection',
        mediaUrl: '/assets/sunga/prov-10-photo.svg',
      },
    ],
    interventionZone: 'Ngiri-Ngiri, Kasa-Vubu, Bandalungwa, Kalamu',
    availabilitySchedule: 'Lun – Sam · 08h00 – 18h30',
    demoReviews: [
      {
        id: 'rev-11',
        author: 'Didier L. (avis démo)',
        commune: 'Ngiri-Ngiri',
        rating: 4.5,
        comment: 'Panne détectée rapidement et devis clair avant réparation.',
        dateLabel: 'Démo · il y a 4 jours',
      },
    ],
  },
  {
    id: 'prov-11',
    fullName: 'Aline Tshiala',
    initials: 'AT',
    accentShade: '#151515',
    profession: 'Menuiserie & agencement intérieur',
    categoryId: 'autres',
    commune: 'Kasa-Vubu',
    quartier: 'Assossa',
    rating: 4.6,
    reviewCount: 21,
    basePriceFc: 45000,
    priceLabel: 'À partir de 45 000 FC',
    isVerified: false,
    isAvailableNow: true,
    isRecommended: false,
    yearsExperience: 7,
    skills: ['Placards sur mesure', 'Portes & fenêtres bois', 'Pose cuisine'],
    shortDescription: 'Fabrication de meubles sur mesure et agencement bois à Kasa-Vubu.',
    bio: 'Profil de démonstration : conception et pose de placards, portes intérieures et meubles de rangement adaptés aux appartements de Kinshasa.',
    portfolioPlaceholders: ['Dressing sur mesure — Kasa-Vubu', 'Cuisine intégrée — Bandalungwa'],
    videoDemoTitle: 'Visite atelier menuiserie (démo)',
    avatarMediaUrl: '/assets/sunga/prov-11-photo.svg',
    realisationGallery: [
      {
        id: 'r11-1',
        title: 'Dressing sur mesure — Kasa-Vubu',
        caption: 'Bois traité et finition vernis mat',
        mediaUrl: '/assets/sunga/prov-11-photo.svg',
      },
    ],
    interventionZone: 'Kasa-Vubu, Kalamu, Bandalungwa, Lingwala',
    availabilitySchedule: 'Lun – Sam · 08h30 – 17h30',
    demoReviews: [
      {
        id: 'rev-12',
        author: 'Béatrice K. (avis démo)',
        commune: 'Kasa-Vubu',
        rating: 4.6,
        comment: 'Finitions propres et mesures respectées.',
        dateLabel: 'Démo · il y a 1 semaine',
      },
    ],
  },
] as const;

/**
 * Structure locale de démonstration pour les mises en avant payantes (« À LA UNE »).
 * Règle commerciale : seuls les prestataires avec isPromoted = true,
 * promotionStatus = 'active' et une période valide apparaissent dans la vitrine.
 * Payer une mise en avant n'attribue jamais automatiquement la vérification professionnelle.
 */
export const DEMO_PROMOTIONS: readonly ProviderPromotion[] = [
  {
    providerId: 'prov-1',
    isPromoted: true,
    promotionStatus: 'active',
    promotionStartDate: '2026-12-01',
    promotionEndDate: '2026-12-31',
    mediaType: 'video',
    mediaUrl: '/assets/sunga/prov-1-demo.mp4',
    posterUrl: '/assets/sunga/prov-1-photo.svg',
    mediaTitle: 'Dépannage & installation plomberie',
    mediaCaption: 'Vidéo de présentation atelier & chantier (démo)',
    durationLabel: '0:04',
    cardAspect: '9/14',
  },
  {
    providerId: 'prov-2',
    isPromoted: true,
    promotionStatus: 'active',
    promotionStartDate: '2026-12-05',
    promotionEndDate: '2026-12-28',
    mediaType: 'realisation',
    mediaUrl: '/assets/sunga/prov-2-real1.svg',
    posterUrl: '/assets/sunga/prov-2-real1.svg',
    mediaTitle: 'Tableau triphasé & solaire — Limete',
    mediaCaption: 'Photo de réalisation sécurisée & solaire',
    cardAspect: '4/5',
  },
  {
    providerId: 'prov-3',
    isPromoted: true,
    promotionStatus: 'active',
    promotionStartDate: '2026-12-03',
    promotionEndDate: '2026-12-25',
    mediaType: 'video',
    mediaUrl: '/assets/sunga/prov-3-demo.mp4',
    posterUrl: '/assets/sunga/prov-3-photo.svg',
    mediaTitle: 'Atelier réparation smartphones Matonge',
    mediaCaption: 'Vidéo de présentation poste micro-soudure (démo)',
    durationLabel: '0:04',
    cardAspect: '3/4',
  },
  {
    providerId: 'prov-5',
    isPromoted: true,
    promotionStatus: 'active',
    promotionStartDate: '2026-12-02',
    promotionEndDate: '2026-12-24',
    mediaType: 'portfolio',
    mediaUrl: '/assets/sunga/prov-5-real1.svg',
    posterUrl: '/assets/sunga/prov-5-photo.svg',
    mediaTitle: 'Entretien appartements & bureaux',
    mediaCaption: 'Avant / après remise en état complète',
    cardAspect: '9/14',
  },
  {
    providerId: 'prov-10',
    isPromoted: true,
    promotionStatus: 'active',
    promotionStartDate: '2026-12-04',
    promotionEndDate: '2026-12-29',
    mediaType: 'video',
    mediaUrl: '/assets/sunga/prov-10-demo.mp4',
    posterUrl: '/assets/sunga/prov-10-photo.svg',
    mediaTitle: 'Diagnostic auto OBD2 à domicile',
    mediaCaption: 'Vidéo atelier mécanique (démo)',
    durationLabel: '0:04',
    cardAspect: '4/5',
  },
  {
    providerId: 'prov-11',
    isPromoted: true,
    promotionStatus: 'active',
    promotionStartDate: '2026-12-06',
    promotionEndDate: '2026-12-30',
    mediaType: 'photo',
    mediaUrl: '/assets/sunga/prov-11-photo.svg',
    posterUrl: '/assets/sunga/prov-11-photo.svg',
    mediaTitle: 'Menuiserie & placards sur mesure',
    mediaCaption: 'Photo de réalisation bois à Kasa-Vubu',
    cardAspect: '3/4',
  },
  {
    // Promotion volontairement expirée pour vérifier l'exclusion automatique de la grille
    providerId: 'prov-6',
    isPromoted: true,
    promotionStatus: 'expired',
    promotionStartDate: '2026-11-01',
    promotionEndDate: '2026-11-30',
    mediaType: 'photo',
    mediaUrl: '/assets/sunga/prov-6-photo.svg',
    posterUrl: '/assets/sunga/prov-6-photo.svg',
    mediaTitle: 'Maintenance informatique Lemba',
    mediaCaption: 'Promotion expirée (ne doit pas apparaître)',
    cardAspect: '3/4',
  },
  {
    providerId: 'prov-4',
    isPromoted: false,
    promotionStatus: 'none',
    promotionStartDate: '',
    promotionEndDate: '',
    mediaType: 'photo',
    mediaUrl: '/assets/sunga/prov-4-photo.svg',
    mediaTitle: 'Offre gratuite standard',
    mediaCaption: 'Aucune mise en avant active',
  },
] as const;

/**
 * Six conversations fictives pour la démonstration locale de l'écran Chat.
 */
export const DEMO_CONVERSATIONS: readonly DemoConversation[] = [
  {
    id: 'conv-1',
    providerId: 'prov-1',
    participantName: 'Patrick Nzuzi',
    participantRole: 'Plombier sanitaire',
    locationLabel: 'Gombe, Socimat',
    avatarUrl: '/assets/sunga/prov-1-photo.svg',
    initials: 'PN',
    lastMessage: 'Je peux passer vers 15h30 pour vérifier le robinet.',
    lastTime: '14:12',
    unreadCount: 2,
    isOnline: true,
    availabilityKnown: true,
    isArchived: false,
    isDemo: true,
    isVerified: true,
    dataSource: 'local_demo',
    messages: [
      {
        id: 'm1',
        sender: 'me',
        text: 'Bonjour Patrick, j’ai une petite fuite sous l’évier à Socimat.',
        timestamp: '14:04',
        dateGroupLabel: "Aujourd'hui",
        deliveryStatus: 'read_local',
      },
      {
        id: 'm2',
        sender: 'them',
        text: 'Bonjour ! Est-ce que la fuite vient du siphon ou du flexible ?',
        timestamp: '14:08',
        dateGroupLabel: "Aujourd'hui",
      },
      {
        id: 'm3',
        sender: 'them',
        text: 'Je peux passer vers 15h30 pour vérifier le robinet.',
        timestamp: '14:12',
        dateGroupLabel: "Aujourd'hui",
      },
    ],
  },
  {
    id: 'conv-2',
    providerId: 'prov-2',
    participantName: 'Clarisse Mbuyi',
    participantRole: 'Électricienne bâtiment & solaire',
    locationLabel: 'Limete, Résidentiel',
    avatarUrl: '/assets/sunga/prov-2-photo.svg',
    initials: 'CM',
    lastMessage: 'D’accord, voici mon tarif indicatif pour le tableau.',
    lastTime: '12:45',
    unreadCount: 1,
    isOnline: true,
    availabilityKnown: true,
    isArchived: false,
    isDemo: true,
    isVerified: true,
    dataSource: 'local_demo',
    messages: [
      {
        id: 'm4',
        sender: 'me',
        text: 'Bonjour Clarisse, besoin d’un contrôle pour notre inverseur solaire.',
        timestamp: '12:30',
        dateGroupLabel: "Aujourd'hui",
        deliveryStatus: 'read_local',
      },
      {
        id: 'm5',
        sender: 'them',
        text: 'D’accord, voici mon tarif indicatif pour le tableau.',
        timestamp: '12:45',
        dateGroupLabel: "Aujourd'hui",
      },
    ],
  },
  {
    id: 'conv-3',
    providerId: 'prov-3',
    participantName: 'Jonathan Ilunga',
    participantRole: 'Technicien smartphones',
    locationLabel: 'Kalamu, Matonge',
    avatarUrl: '/assets/sunga/prov-3-photo.svg',
    initials: 'JI',
    lastMessage: 'L’écran de rechange est disponible en atelier.',
    lastTime: 'Hier',
    unreadCount: 0,
    isOnline: false,
    availabilityKnown: true,
    isArchived: false,
    isDemo: true,
    isVerified: true,
    dataSource: 'local_demo',
    messages: [
      {
        id: 'm6',
        sender: 'me',
        text: 'Avez-vous la vitre pour un Galaxy A54 ?',
        timestamp: 'Hier',
        dateGroupLabel: 'Hier',
        deliveryStatus: 'read_local',
      },
      {
        id: 'm7',
        sender: 'them',
        text: 'L’écran de rechange est disponible en atelier.',
        timestamp: 'Hier',
        dateGroupLabel: 'Hier',
      },
    ],
  },
  {
    id: 'conv-4',
    providerId: 'prov-5',
    participantName: 'Miriam Kankonde',
    participantRole: 'Aide ménagère & entretien',
    locationLabel: 'Bandalungwa, Bisengo',
    avatarUrl: '/assets/sunga/prov-5-photo.svg',
    initials: 'MK',
    lastMessage: 'Merci pour votre confiance, à samedi matin !',
    lastTime: 'Hier',
    unreadCount: 0,
    isOnline: true,
    availabilityKnown: true,
    isArchived: false,
    isDemo: true,
    isVerified: true,
    dataSource: 'local_demo',
    messages: [
      {
        id: 'm8',
        sender: 'them',
        text: 'Merci pour votre confiance, à samedi matin !',
        timestamp: 'Hier',
        dateGroupLabel: 'Hier',
      },
    ],
  },
  {
    id: 'conv-5',
    providerId: 'prov-7',
    participantName: 'Tresor Luyeye',
    participantRole: 'Coursier & livraison moto',
    locationLabel: 'Matete, De Bonhomme',
    avatarUrl: '/assets/sunga/prov-7-photo.svg',
    initials: 'TL',
    lastMessage: 'Colis bien déposé à l’accueil (démonstration).',
    lastTime: 'Lun',
    unreadCount: 0,
    isOnline: false,
    availabilityKnown: false,
    isArchived: false,
    isDemo: true,
    isVerified: true,
    dataSource: 'local_demo',
    messages: [
      {
        id: 'm9',
        sender: 'me',
        text: 'Le pli est prêt à être récupéré à Limete 7e rue.',
        timestamp: 'Lun',
        dateGroupLabel: 'Lundi',
        deliveryStatus: 'read_local',
      },
      {
        id: 'm10',
        sender: 'them',
        text: 'Colis bien déposé à l’accueil (démonstration).',
        timestamp: 'Lun',
        dateGroupLabel: 'Lundi',
      },
    ],
  },
  {
    id: 'conv-6',
    providerId: 'prov-6',
    participantName: 'David Mukendi',
    participantRole: 'Technicien informatique & réseau',
    locationLabel: 'Lemba, Salongo',
    avatarUrl: '/assets/sunga/prov-6-photo.svg',
    initials: 'DM',
    lastMessage: 'Pouvez-vous m’envoyer le modèle exact du PC ?',
    lastTime: 'Dim',
    unreadCount: 3,
    isOnline: false,
    availabilityKnown: false,
    isArchived: false,
    isDemo: true,
    dataSource: 'local_demo',
    messages: [
      {
        id: 'm11',
        sender: 'them',
        text: 'Bonjour, j’ai bien reçu votre demande de maintenance.',
        timestamp: 'Dim',
        dateGroupLabel: 'Dimanche',
      },
      {
        id: 'm12',
        sender: 'them',
        text: 'Pouvez-vous m’envoyer le modèle exact du PC ?',
        timestamp: 'Dim',
        dateGroupLabel: 'Dimanche',
      },
    ],
  },
] as const;

export const DEFAULT_DEMO_PROFILE: UserProfileState = {
  authUserId: null,
  email: '',
  accountType: 'client',
  lastName: 'Mwamba',
  middleName: 'Katanga',
  firstName: 'Cédric',
  dialCode: '+243',
  phoneDigits: '812345678',
  commune: 'Gombe',
  quartier: 'Socimat',
  joinedDemoDate: 'Décembre 2026 (donnée de démonstration)',
  providerDetails: {
    mainProfession: 'Électricien bâtiment & maintenance',
    skills: 'Câblage résidentiel, onduleurs solaires, dépannage rapide',
    yearsExperience: '5 ans',
    description:
      'Présentation de démonstration : interventions soignées pour particuliers et commerces à Kinshasa.',
    indicativeRates: 'À partir de 25 000 FC / intervention',
    interventionZone: 'Gombe, Lingwala, Kintambo, Ngaliema',
    availability: 'Lun – Sam · 08h00 – 18h00',
    videoDemoLabel: 'Vidéo de présentation (emplacement de démonstration)',
    portfolioLabels: [
      'Installation tableau électrique (démo)',
      'Pose système solaire hybride (démo)',
    ],
    isVerifiedDemo: true,
    verificationBadgeStatus: 'verified',
    promotionStatus: 'none',
    promotionStartDate: '—',
    promotionEndDate: '—',
    promotionMediaType: 'video',
    promotionMediaUrl: '/assets/sunga/demo-preview-photo.svg',
  },
};
