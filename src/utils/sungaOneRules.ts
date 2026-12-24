import { AccountType } from './authValidation';

export const S1_FIXED_USD_TO_FC_RATE = 3000;

export type S1OfferCode = 'one_product' | 'one_verified' | 'one_zralala';

export type S1OrderStatus =
  | 'pending_payment'
  | 'payment_confirmed'
  | 'activating'
  | 'active'
  | 'expired'
  | 'cancelled'
  | 'failed';

export type S1VerificationStatus =
  | 'not_submitted'
  | 'pending_review'
  | 'approved'
  | 'rejected'
  | 'expired';

export type S1PaymentProviderId =
  | 'mpesa'
  | 'orange_money'
  | 'airtel_money'
  | 'afrimoney';

export interface S1PaymentProviderInfo {
  id: S1PaymentProviderId;
  name: string;
  shortDesc: string;
  isConfigured: boolean;
}

export const S1_PAYMENT_PROVIDERS: readonly S1PaymentProviderInfo[] = [
  {
    id: 'mpesa',
    name: 'M-Pesa',
    shortDesc: 'Mobile Money Vodacom RDC (préparation)',
    isConfigured: false,
  },
  {
    id: 'orange_money',
    name: 'Orange Money',
    shortDesc: 'Mobile Money Orange RDC (préparation)',
    isConfigured: false,
  },
  {
    id: 'airtel_money',
    name: 'Airtel Money',
    shortDesc: 'Mobile Money Airtel RDC (préparation)',
    isConfigured: false,
  },
  {
    id: 'afrimoney',
    name: 'Afrimoney',
    shortDesc: 'Mobile Money Africell RDC (préparation)',
    isConfigured: false,
  },
] as const;

export const S1_PAYMENT_NOT_CONFIGURED_MESSAGE =
  "Le paiement en ligne sera bientôt disponible. Votre commande ne sera activée qu'après confirmation du paiement.";

export interface S1CatalogOffer {
  code: S1OfferCode;
  name: string;
  priceUsd: number;
  priceFc: number;
  exchangeRate: number;
  durationHours: number;
  durationLabel: string;
  description: string;
  advantages: readonly string[];
  conditions: readonly string[];
  limitations: readonly string[];
  isFeaturedComplete?: boolean;
  source: 'backend' | 'reference';
}

/**
 * Catalogue de référence aligné sur les règles tarifaires SUNGA ONE (1 USD = 3 000 FC).
 * En environnement connecté, les montants officiels sont chargés depuis la vue Supabase `s1_public_catalog`.
 */
export const S1_REFERENCE_CATALOG: readonly S1CatalogOffer[] = [
  {
    code: 'one_product',
    name: 'ONE PRODUCT',
    priceUsd: 1,
    priceFc: 3000,
    exchangeRate: S1_FIXED_USD_TO_FC_RATE,
    durationHours: 24,
    durationLabel: '24 heures',
    description:
      'Faites découvrir vos services à davantage de clients grâce à une campagne de visibilité sponsorisée.',
    advantages: [
      'Mise en avant d’un contenu éligible dans la vitrine « À la une »',
      'Badge S1 visible uniquement pendant la durée active de la campagne',
      'Aperçu du tarif officiel et de la carte avant toute commande',
    ],
    conditions: [
      'Activation uniquement après confirmation du paiement par le backend',
      'Durée exacte de 24 heures à compter de l’activation serveur',
      'Une seule campagne en attente ou active à la fois',
    ],
    limitations: [
      'Ne donne pas accès au badge bleu VERIFIED',
      'Ne modifie jamais les avis clients ni le classement par note',
      'N’inclut pas la fonctionnalité de message d’absence',
    ],
    source: 'reference',
  },
  {
    code: 'one_verified',
    name: 'ONE VERIFIED',
    priceUsd: 5,
    priceFc: 15000,
    exchangeRate: S1_FIXED_USD_TO_FC_RATE,
    durationHours: 24 * 30,
    durationLabel: '30 jours',
    description:
      'Renforcez la confiance des clients grâce à une demande de vérification professionnelle.',
    advantages: [
      'Soumission d’un dossier complet de vérification professionnelle',
      'Stockage privé et sécurisé des pièces justificatives',
      'Badge bleu VERIFIED affiché tant que le dossier est approuvé et valide (30 jours)',
    ],
    conditions: [
      'Le paiement de 5 USD (15 000 FC) ne vérifie jamais automatiquement le compte',
      'Un administrateur SUNGA examine et approuve ou refuse le dossier',
      'Aucun renouvellement automatique mensuel',
    ],
    limitations: [
      'N’inclut pas de campagne sponsorisée « À la une »',
      'N’inclut pas le message d’absence',
      'Le badge VERIFIED disparaît automatiquement en cas de refus ou d’expiration',
    ],
    source: 'reference',
  },
  {
    code: 'one_zralala',
    name: 'ONE ZRALALA',
    priceUsd: 20,
    priceFc: 60000,
    exchangeRate: S1_FIXED_USD_TO_FC_RATE,
    durationHours: 24 * 30,
    durationLabel: '30 jours',
    description:
      'La formule professionnelle complète pour développer votre activité sur SUNGA.',
    advantages: [
      'Accès complet aux campagnes ONE PRODUCT (24h par campagne, renouvelables après expiration)',
      'Accès à la demande de vérification professionnelle ONE VERIFIED',
      'Accès à la configuration du message d’absence pour vos clients',
    ],
    conditions: [
      'Chaque campagne de 24 heures doit être payée et confirmée avant activation',
      'Impossible d’avoir plusieurs promotions actives ou en attente simultanément',
      'Le message d’absence reste désactivé par défaut tant que vous ne l’activez pas',
      'Aucun renouvellement automatique à l’issue des 30 jours',
    ],
    limitations: [
      'Aucun plafond mensuel sur le nombre de campagnes successives (une à la fois)',
      'La vérification reste soumise à validation administrative manuelle',
    ],
    isFeaturedComplete: true,
    source: 'reference',
  },
] as const;

export const S1_ORDER_STATUS_LABELS: Record<S1OrderStatus, string> = {
  pending_payment: 'En attente de paiement',
  payment_confirmed: 'Paiement confirmé',
  activating: "En cours d'activation",
  active: 'Actif',
  expired: 'Expiré',
  cancelled: 'Annulé',
  failed: 'Échec',
};

export const S1_VERIFICATION_STATUS_LABELS: Record<S1VerificationStatus, string> = {
  not_submitted: 'Demande non soumise',
  pending_review: "En attente d'examen",
  approved: 'Vérification approuvée',
  rejected: 'Vérification refusée',
  expired: 'Vérification expirée',
};

export interface S1OrderRecord {
  id: string;
  orderReference: string;
  offerCode: S1OfferCode;
  offerName: string;
  amountUsd: number;
  amountFc: number;
  currency: 'USD' | 'FC';
  appliedExchangeRate: number;
  durationLabel: string;
  status: S1OrderStatus;
  createdAt: string;
  activatedAt?: string | null;
  expiresAt?: string | null;
  targetContentId?: string | null;
  targetContentTitle?: string | null;
}

export interface S1EntitlementRecord {
  id: string;
  offerCode: S1OfferCode;
  offerName: string;
  entitlementType: 'promotion' | 'verification' | 'zralala' | 'absence_message';
  status: 'active' | 'pending' | 'expired' | 'revoked';
  startsAt?: string | null;
  expiresAt?: string | null;
  sourceOrderId?: string | null;
  targetContentId?: string | null;
  targetContentTitle?: string | null;
}

export interface S1VerificationRequestRecord {
  id?: string;
  status: S1VerificationStatus;
  professionalName: string;
  mainActivity: string;
  description: string;
  identityDocumentPath?: string | null;
  tradeProofPath?: string | null;
  additionalInfo?: string | null;
  submittedAt?: string | null;
  reviewedAt?: string | null;
  adminComment?: string | null;
}

export interface S1AbsenceSettingsRecord {
  enabled: boolean;
  message: string;
  scheduleStart?: string | null;
  scheduleEnd?: string | null;
  availableFrom?: string | null;
  availableUntil?: string | null;
  updatedAt?: string | null;
}

export type S1NotificationEventType =
  | 'order_created'
  | 'payment_confirmed'
  | 'entitlement_activated'
  | 'promotion_started'
  | 'promotion_expired'
  | 'verification_received'
  | 'verification_approved'
  | 'verification_rejected'
  | 'subscription_expiring'
  | 'absence_configured';

export interface S1NotificationItem {
  id: string;
  eventType: S1NotificationEventType;
  title: string;
  body: string;
  createdAt: string;
  isRead: boolean;
}

export interface S1EligibleContentItem {
  id: string;
  title: string;
  mediaType: 'photo' | 'video';
  mediaUrl: string;
  subtitle: string;
}

export function getOfferByCode(
  code: S1OfferCode,
  catalog: readonly S1CatalogOffer[] = S1_REFERENCE_CATALOG,
): S1CatalogOffer {
  return (
    catalog.find((o) => o.code === code) ??
    S1_REFERENCE_CATALOG.find((o) => o.code === code) ??
    S1_REFERENCE_CATALOG[0]
  );
}

export function formatS1DualPrice(offer: Pick<S1CatalogOffer, 'priceUsd' | 'priceFc'>): string {
  return `${offer.priceUsd} USD · ${offer.priceFc.toLocaleString('fr-FR')} FC`;
}

export function isDateStillValid(expiresAt?: string | null, now: Date = new Date()): boolean {
  if (!expiresAt) return false;
  const parsed = new Date(expiresAt);
  if (Number.isNaN(parsed.getTime())) return false;
  return parsed.getTime() > now.getTime();
}

/**
 * Seuls les comptes Prestataire peuvent accéder aux outils commerciaux SUNGA ONE.
 * Les comptes Client conservent un accès entièrement gratuit aux fonctions standards.
 */
export function canAccessSungaOneProviderFeatures(accountType: AccountType): boolean {
  return accountType === 'provider';
}

/**
 * Un badge S1 orange n'est affiché que si une promotion active et non expirée existe côté backend.
 */
export function shouldShowS1Badge(
  entitlements: readonly S1EntitlementRecord[],
  now: Date = new Date(),
): boolean {
  return entitlements.some(
    (e) =>
      e.entitlementType === 'promotion' &&
      e.status === 'active' &&
      isDateStillValid(e.expiresAt, now),
  );
}

/**
 * Le badge bleu VERIFIED n'est affiché que si :
 * 1) L'administration a approuvé le dossier (verificationStatus === 'approved')
 * 2) Le droit de vérification (ou ZRALALA) est actif et non expiré.
 * Payer 5 USD ou 20 USD ne suffit JAMAIS à afficher le badge VERIFIED.
 */
export function shouldShowBlueVerifiedBadge(
  verificationStatus: S1VerificationStatus,
  entitlements: readonly S1EntitlementRecord[],
  now: Date = new Date(),
): boolean {
  if (verificationStatus !== 'approved') {
    return false;
  }
  return entitlements.some(
    (e) =>
      (e.entitlementType === 'verification' || e.entitlementType === 'zralala') &&
      e.status === 'active' &&
      isDateStillValid(e.expiresAt, now),
  );
}

/**
 * Vérifie si le prestataire possède un droit actif pour ONE ZRALALA.
 */
export function hasActiveZralalaEntitlement(
  entitlements: readonly S1EntitlementRecord[],
  now: Date = new Date(),
): boolean {
  return entitlements.some(
    (e) =>
      (e.entitlementType === 'zralala' || e.offerCode === 'one_zralala') &&
      e.status === 'active' &&
      isDateStillValid(e.expiresAt, now),
  );
}

/**
 * L'accès au message d'absence est réservé aux détenteurs d'un droit ONE ZRALALA actif et valide.
 */
export function canConfigureAbsenceMessage(
  accountType: AccountType,
  entitlements: readonly S1EntitlementRecord[],
  now: Date = new Date(),
): { allowed: boolean; reason?: string } {
  if (!canAccessSungaOneProviderFeatures(accountType)) {
    return {
      allowed: false,
      reason: 'Fonctionnalité réservée uniquement aux comptes Prestataire.',
    };
  }
  if (!hasActiveZralalaEntitlement(entitlements, now)) {
    return {
      allowed: false,
      reason: 'Abonnement ONE ZRALALA actif requis pour configurer le message d’absence.',
    };
  }
  return { allowed: true };
}

/**
 * Un prestataire ne peut pas créer une nouvelle campagne de promotion s'il possède déjà
 * une campagne active (non expirée) ou une commande de promotion en attente/en cours d'activation.
 */
export function canCreatePromotionCampaign(
  accountType: AccountType,
  entitlements: readonly S1EntitlementRecord[],
  orders: readonly S1OrderRecord[],
  now: Date = new Date(),
): { allowed: boolean; reason?: string } {
  if (!canAccessSungaOneProviderFeatures(accountType)) {
    return {
      allowed: false,
      reason: 'Seuls les comptes Prestataire peuvent lancer une campagne ONE PRODUCT.',
    };
  }

  const activePromo = entitlements.find(
    (e) =>
      e.entitlementType === 'promotion' &&
      e.status === 'active' &&
      isDateStillValid(e.expiresAt, now),
  );
  if (activePromo) {
    return {
      allowed: false,
      reason:
        'Une campagne de promotion est déjà active. Attendez son expiration avant d’en créer une nouvelle.',
    };
  }

  const pendingPromoOrder = orders.find(
    (o) =>
      o.offerCode === 'one_product' &&
      (o.status === 'pending_payment' ||
        o.status === 'payment_confirmed' ||
        o.status === 'activating'),
  );
  if (pendingPromoOrder) {
    return {
      allowed: false,
      reason: `Une commande de promotion (${pendingPromoOrder.orderReference}) est déjà en attente ou en cours d'activation.`,
    };
  }

  return { allowed: true };
}

/**
 * Vérifie si une demande de vérification est autorisée (droit ONE VERIFIED ou ONE ZRALALA actif).
 */
export function canSubmitVerificationRequest(
  accountType: AccountType,
  entitlements: readonly S1EntitlementRecord[],
  now: Date = new Date(),
): { allowed: boolean; reason?: string } {
  if (!canAccessSungaOneProviderFeatures(accountType)) {
    return {
      allowed: false,
      reason: 'Fonctionnalité réservée aux prestataires SUNGA.',
    };
  }
  const hasRight = entitlements.some(
    (e) =>
      (e.entitlementType === 'verification' || e.entitlementType === 'zralala') &&
      e.status === 'active' &&
      isDateStillValid(e.expiresAt, now),
  );
  if (!hasRight) {
    return {
      allowed: false,
      reason:
        'Souscrivez d’abord à ONE VERIFIED ou ONE ZRALALA et attendez la confirmation du paiement par le serveur.',
    };
  }
  return { allowed: true };
}

/**
 * Vérifie l'état réel d'un abonnement ZRALALA pour l'écran 10.
 */
export function getZralalaSummary(
  entitlements: readonly S1EntitlementRecord[],
  now: Date = new Date(),
): {
  isActive: boolean;
  isExpired: boolean;
  startsAt: string | null;
  expiresAt: string | null;
} {
  const zralalaEntries = entitlements.filter(
    (e) => e.entitlementType === 'zralala' || e.offerCode === 'one_zralala',
  );
  const active = zralalaEntries.find(
    (e) => e.status === 'active' && isDateStillValid(e.expiresAt, now),
  );
  if (active) {
    return {
      isActive: true,
      isExpired: false,
      startsAt: active.startsAt ?? null,
      expiresAt: active.expiresAt ?? null,
    };
  }
  const latest = zralalaEntries[0];
  if (latest) {
    return {
      isActive: false,
      isExpired: true,
      startsAt: latest.startsAt ?? null,
      expiresAt: latest.expiresAt ?? null,
    };
  }
  return {
    isActive: false,
    isExpired: false,
    startsAt: null,
    expiresAt: null,
  };
}
