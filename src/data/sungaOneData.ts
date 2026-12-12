export interface S1ServiceItem {
  id: string;
  name: string;
  description: string;
  category: 'promotion' | 'verification' | 'autoreply' | 'support' | 'other';
  demoPriceFc: number;
  priceLabel: string;
  statusText: string;
  isActive: boolean;
  iconName: string;
}

export interface S1TransactionItem {
  id: string;
  reference: string;
  serviceName: string;
  amountFc: number;
  dateLabel: string;
  status: 'successful' | 'pending' | 'failed' | 'refunded';
  statusLabel: string;
}

export interface S1VerificationDetails {
  status: 'none' | 'pending' | 'in_progress' | 'approved' | 'rejected';
  submittedDate?: string;
  documentLabel?: string;
  adminComment?: string;
}

export interface S1AutoReplyDetails {
  enabled: boolean;
  message: string;
  startTime: string;
  endTime: string;
}

export const INITIAL_S1_SERVICES: readonly S1ServiceItem[] = [
  {
    id: 's1-promo',
    name: 'Mise en avant À LA UNE',
    description: 'Affichez vos photos et vidéos de réalisations en tête de la vitrine principale de SUNGA.',
    category: 'promotion',
    demoPriceFc: 15000,
    priceLabel: '15 000 FC / 30 jours',
    statusText: 'Active — Visible dans À LA UNE',
    isActive: true,
    iconName: 'sparkles',
  },
  {
    id: 's1-verification',
    name: 'Vérification Professionnelle S1',
    description: 'Soumettez vos justificatifs pour obtenir le label de confiance officiel SUNGA après validation admin.',
    category: 'verification',
    demoPriceFc: 10000,
    priceLabel: '10 000 FC (Frais de dossier)',
    statusText: 'Dossier approuvé — Badge actif',
    isActive: true,
    iconName: 'shield-check',
  },
  {
    id: 's1-autoreply',
    name: 'Réponse Automatique (Absence)',
    description: 'Envoyez un message prédéfini lorsque vos clients vous écrivent pendant vos heures d’intervention ou de repos.',
    category: 'autoreply',
    demoPriceFc: 5000,
    priceLabel: 'Inclus dans S1 Premium',
    statusText: 'Activé (Message personnalisé)',
    isActive: true,
    iconName: 'chatbubble-ellipses',
  },
  {
    id: 's1-priority',
    name: 'Support & Traitement Prioritaire',
    description: 'Bénéficiez d’une assistance prioritaire 7j/7 et d’un traitement accéléré de vos demandes.',
    category: 'support',
    demoPriceFc: 12000,
    priceLabel: '12 000 FC / mois',
    statusText: 'Disponible à l’activation',
    isActive: false,
    iconName: 'flash',
  },
] as const;

export const INITIAL_S1_TRANSACTIONS: readonly S1TransactionItem[] = [
  {
    id: 'tx-101',
    reference: 'S1-DEMO-94821',
    serviceName: 'Mise en avant À LA UNE (30 jours)',
    amountFc: 15000,
    dateLabel: '01 Déc 2026',
    status: 'successful',
    statusLabel: 'Réussi (Démo)',
  },
  {
    id: 'tx-102',
    reference: 'S1-DEMO-88310',
    serviceName: 'Vérification Professionnelle (Frais dossier)',
    amountFc: 10000,
    dateLabel: '15 Nov 2026',
    status: 'successful',
    statusLabel: 'Réussi (Démo)',
  },
  {
    id: 'tx-103',
    reference: 'S1-DEMO-72109',
    serviceName: 'Support Prioritaire S1 (Mois dernier)',
    amountFc: 12000,
    dateLabel: '01 Nov 2026',
    status: 'successful',
    statusLabel: 'Réussi (Démo)',
  },
  {
    id: 'tx-104',
    reference: 'S1-DEMO-55412',
    serviceName: 'Boost Visibilité Express (7 jours)',
    amountFc: 6000,
    dateLabel: '10 Déc 2026',
    status: 'pending',
    statusLabel: 'En attente de confirmation',
  },
] as const;
