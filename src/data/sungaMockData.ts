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
  portfolioPlaceholders: readonly string[];
  videoDemoTitle: string;
}

export interface ChatMessage {
  id: string;
  sender: 'me' | 'them';
  text: string;
  timestamp: string;
}

export interface DemoConversation {
  id: string;
  providerId?: string;
  participantName: string;
  participantRole: string;
  initials: string;
  lastMessage: string;
  lastTime: string;
  unreadCount: number;
  isOnline: boolean;
  messages: readonly ChatMessage[];
}

export interface ProviderProfileDetails {
  mainProfession: string;
  skills: string;
  yearsExperience: string;
  description: string;
  indicativeRates: string;
  interventionZone: string;
  availability: string;
  videoDemoLabel: string;
  portfolioLabels: readonly string[];
  isVerifiedDemo: boolean;
}

export interface UserProfileState {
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
    accentShade: '#087FF5',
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
    bio: 'Profil de démonstration : interventions rapides pour dépannage sanitaire et installations neuves à Gombe et Lingwala.',
    portfolioPlaceholders: ['Installation salle de bain — Gombe', 'Rénovation colonne d’eau — Lingwala'],
    videoDemoTitle: 'Présentation atelier plomberie (démo 0:45)',
  },
  {
    id: 'prov-2',
    fullName: 'Clarisse Mbuyi',
    initials: 'CM',
    accentShade: '#1426A8',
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
    bio: 'Profil de démonstration : sécurisation de circuits résidentiels, pose d’inverseurs et maintenance solaire.',
    portfolioPlaceholders: ['Tableau triphasé — Limete', 'Kit hybride 5kVA — Ngaliema'],
    videoDemoTitle: 'Présentation sécurité électrique (démo 0:50)',
  },
  {
    id: 'prov-3',
    fullName: 'Jonathan Ilunga',
    initials: 'JI',
    accentShade: '#087FF5',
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
    bio: 'Profil de démonstration : réparation express Android et iPhone avec diagnostic transparent avant intervention.',
    portfolioPlaceholders: ['Remplacement OLED — Matonge', 'Micro-soudure port USB-C'],
    videoDemoTitle: 'Visite du poste de réparation (démo 0:35)',
  },
  {
    id: 'prov-4',
    fullName: 'Serge Tshibangu',
    initials: 'ST',
    accentShade: '#1426A8',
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
    bio: 'Profil de démonstration : diagnostic électronique à domicile et entretien courant sur véhicules japonais et européens.',
    portfolioPlaceholders: ['Diagnostic moteur — Ngaliema', 'Réfection système de freinage'],
    videoDemoTitle: 'Outillage de diagnostic mobile (démo 0:40)',
  },
  {
    id: 'prov-5',
    fullName: 'Miriam Kankonde',
    initials: 'MK',
    accentShade: '#087FF5',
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
    bio: 'Profil de démonstration : entretien régulier ou ponctuel pour appartements, villas et espaces professionnels.',
    portfolioPlaceholders: ['Remise en état appartement — Bandal', 'Entretien hebdomadaire bureaux'],
    videoDemoTitle: 'Présentation méthode d’entretien (démo 0:30)',
  },
  {
    id: 'prov-6',
    fullName: 'David Mukendi',
    initials: 'DM',
    accentShade: '#1426A8',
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
    bio: 'Profil de démonstration : dépannage matériel et logiciel pour particuliers, étudiants et PME.',
    portfolioPlaceholders: ['Installation réseau PME — Lemba', 'Remplacement SSD & RAM'],
    videoDemoTitle: 'Dépannage poste de travail (démo 0:42)',
  },
  {
    id: 'prov-7',
    fullName: 'Tresor Luyeye',
    initials: 'TL',
    accentShade: '#087FF5',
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
    bio: 'Profil de démonstration : acheminement de plis et commandes entre Matete, Limete, Gombe et Kintambo.',
    portfolioPlaceholders: ['Tournée express centre-ville', 'Livraison e-commerce Kinshasa'],
    videoDemoTitle: 'Présentation équipement livraison (démo 0:28)',
  },
  {
    id: 'prov-8',
    fullName: 'Benoît Kalombo',
    initials: 'BK',
    accentShade: '#1426A8',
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
    bio: 'Profil de démonstration : nettoyage complet, dépannage et pose de climatiseurs résidentiels.',
    portfolioPlaceholders: ['Pose split 12 000 BTU — Kintambo', 'Entretien annuel groupe froid'],
    videoDemoTitle: 'Maintenance climatisation (démo 0:48)',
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
    participantRole: 'Plombier sanitaire · Gombe',
    initials: 'PN',
    lastMessage: 'Je peux passer vers 15h30 pour vérifier le robinet.',
    lastTime: '14:12',
    unreadCount: 2,
    isOnline: true,
    messages: [
      {
        id: 'm1',
        sender: 'me',
        text: 'Bonjour Patrick, j’ai une petite fuite sous l’évier à Socimat.',
        timestamp: '14:04',
      },
      {
        id: 'm2',
        sender: 'them',
        text: 'Bonjour ! Est-ce que la fuite vient du siphon ou du flexible ?',
        timestamp: '14:08',
      },
      {
        id: 'm3',
        sender: 'them',
        text: 'Je peux passer vers 15h30 pour vérifier le robinet.',
        timestamp: '14:12',
      },
    ],
  },
  {
    id: 'conv-2',
    providerId: 'prov-2',
    participantName: 'Clarisse Mbuyi',
    participantRole: 'Électricienne · Limete',
    initials: 'CM',
    lastMessage: 'D’accord, voici mon tarif indicatif pour le tableau.',
    lastTime: '12:45',
    unreadCount: 1,
    isOnline: true,
    messages: [
      {
        id: 'm4',
        sender: 'me',
        text: 'Bonjour Clarisse, besoin d’un contrôle pour notre inverseur solaire.',
        timestamp: '12:30',
      },
      {
        id: 'm5',
        sender: 'them',
        text: 'D’accord, voici mon tarif indicatif pour le tableau.',
        timestamp: '12:45',
      },
    ],
  },
  {
    id: 'conv-3',
    providerId: 'prov-3',
    participantName: 'Jonathan Ilunga',
    participantRole: 'Réparation téléphone · Kalamu',
    initials: 'JI',
    lastMessage: 'L’écran de rechange est disponible en atelier.',
    lastTime: 'Hier',
    unreadCount: 0,
    isOnline: false,
    messages: [
      {
        id: 'm6',
        sender: 'me',
        text: 'Avez-vous la vitre pour un Galaxy A54 ?',
        timestamp: 'Hier',
      },
      {
        id: 'm7',
        sender: 'them',
        text: 'L’écran de rechange est disponible en atelier.',
        timestamp: 'Hier',
      },
    ],
  },
  {
    id: 'conv-4',
    providerId: 'prov-5',
    participantName: 'Miriam Kankonde',
    participantRole: 'Ménage · Bandalungwa',
    initials: 'MK',
    lastMessage: 'Merci pour votre confiance, à samedi matin !',
    lastTime: 'Hier',
    unreadCount: 0,
    isOnline: true,
    messages: [
      {
        id: 'm8',
        sender: 'them',
        text: 'Merci pour votre confiance, à samedi matin !',
        timestamp: 'Hier',
      },
    ],
  },
  {
    id: 'conv-5',
    providerId: 'prov-7',
    participantName: 'Tresor Luyeye',
    participantRole: 'Livraison · Matete',
    initials: 'TL',
    lastMessage: 'Colis bien déposé à l’accueil (démonstration).',
    lastTime: 'Lun',
    unreadCount: 0,
    isOnline: false,
    messages: [
      {
        id: 'm9',
        sender: 'me',
        text: 'Le pli est prêt à être récupéré à Limete 7e rue.',
        timestamp: 'Lun',
      },
      {
        id: 'm10',
        sender: 'them',
        text: 'Colis bien déposé à l’accueil (démonstration).',
        timestamp: 'Lun',
      },
    ],
  },
  {
    id: 'conv-6',
    providerId: 'prov-6',
    participantName: 'David Mukendi',
    participantRole: 'Informatique · Lemba',
    initials: 'DM',
    lastMessage: 'Pouvez-vous m’envoyer le modèle exact du PC ?',
    lastTime: 'Dim',
    unreadCount: 3,
    isOnline: false,
    messages: [
      {
        id: 'm11',
        sender: 'them',
        text: 'Bonjour, j’ai bien reçu votre demande de maintenance.',
        timestamp: 'Dim',
      },
      {
        id: 'm12',
        sender: 'them',
        text: 'Pouvez-vous m’envoyer le modèle exact du PC ?',
        timestamp: 'Dim',
      },
    ],
  },
] as const;

export const DEFAULT_DEMO_PROFILE: UserProfileState = {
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
  },
};
