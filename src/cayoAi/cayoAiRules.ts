import { AuthoritativeSpaceRole, canManageProviderTools } from '../spaces/shared/roleAccess';
import {
  CayoAiBackendErrorCode,
  CayoAiConversationMode,
  CayoAiConversationSetting,
  CayoAiFeedbackItem,
  CayoAiFeedbackRating,
  CayoAiFutureFeature,
  CayoAiGroup,
  CayoAiGroupConversationLink,
  CayoAiHandoffReason,
  CayoAiKnowledgeCategory,
  CayoAiKnowledgeItem,
  CayoAiLanguage,
  CayoAiProfile,
  CayoAiResolvedConversationState,
  CayoAiRunItem,
  CayoAiSettings,
  CayoAiStatsSummary,
  CayoAiTone,
} from './cayoAiTypes';

export const CAYO_AI_TABLES = {
  profiles: 'cayo_ai_profiles',
  settings: 'cayo_ai_settings',
  groups: 'cayo_ai_groups',
  groupConversations: 'cayo_ai_group_conversations',
  conversationSettings: 'cayo_ai_conversation_settings',
  knowledge: 'cayo_ai_knowledge',
  feedback: 'cayo_ai_feedback',
  runs: 'cayo_ai_runs',
} as const;

export const ALLOWED_CAYO_AI_TONES: readonly CayoAiTone[] = [
  'professional_friendly',
  'formal',
  'warm',
  'concise',
] as const;

export const ALLOWED_CAYO_AI_LANGUAGES: readonly CayoAiLanguage[] = [
  'customer_language',
  'fr',
  'en',
  'ln',
  'sw',
  'kg',
  'lua',
] as const;

export const CAYO_AI_TONES: ReadonlyArray<{ id: CayoAiTone; label: string; hint: string }> = [
  {
    id: 'professional_friendly',
    label: 'Professionnel & cordial',
    hint: 'Clair, poli et accessible',
  },
  { id: 'formal', label: 'Formel', hint: 'Vouvoiement strict et structuré' },
  { id: 'warm', label: 'Chaleureux', hint: 'Accueillant et humain' },
  { id: 'concise', label: 'Concis', hint: 'Réponses courtes et directes' },
];

export const CAYO_AI_LANGUAGES: ReadonlyArray<{ id: CayoAiLanguage; label: string }> = [
  { id: 'customer_language', label: 'Langue du client (auto)' },
  { id: 'fr', label: 'Français' },
  { id: 'en', label: 'English' },
  { id: 'ln', label: 'Lingala' },
  { id: 'sw', label: 'Kiswahili' },
  { id: 'kg', label: 'Kikongo' },
  { id: 'lua', label: 'Tshiluba' },
];

export function normalizeCayoAiTone(raw?: unknown): CayoAiTone {
  if (typeof raw !== 'string') return 'professional_friendly';
  const normalized = raw.trim().toLowerCase();
  if ((ALLOWED_CAYO_AI_TONES as readonly string[]).includes(normalized)) {
    return normalized as CayoAiTone;
  }
  if (
    normalized === 'professionnel' ||
    normalized === 'commercial' ||
    normalized === 'professionnel & cordial'
  ) {
    return 'professional_friendly';
  }
  if (normalized === 'formel') {
    return 'formal';
  }
  if (normalized === 'chaleureux' || normalized === 'rassurant') {
    return 'warm';
  }
  if (normalized === 'concis') {
    return 'concise';
  }
  return 'professional_friendly';
}

export function normalizeCayoAiResponseLanguage(raw?: unknown): CayoAiLanguage {
  if (typeof raw !== 'string') return 'fr';
  const normalized = raw.trim().toLowerCase();
  if ((ALLOWED_CAYO_AI_LANGUAGES as readonly string[]).includes(normalized)) {
    return normalized as CayoAiLanguage;
  }
  if (normalized === 'auto' || normalized === 'client' || normalized === 'langue du client') {
    return 'customer_language';
  }
  if (normalized.startsWith('fr')) return 'fr';
  if (normalized.startsWith('en')) return 'en';
  if (normalized.startsWith('ln')) return 'ln';
  if (normalized.startsWith('sw')) return 'sw';
  if (normalized.startsWith('kg')) return 'kg';
  if (normalized.startsWith('lua')) return 'lua';
  return 'fr';
}

export const CAYO_AI_KNOWLEDGE_CATEGORIES: ReadonlyArray<{
  id: CayoAiKnowledgeCategory;
  label: string;
  description: string;
  placeholderTitle: string;
  placeholderContent: string;
}> = [
  {
    id: 'business_info',
    label: 'Activité',
    description: 'Présentation, horaires, adresse et mode d’intervention.',
    placeholderTitle: 'Ex. Horaires et zone d’activité',
    placeholderContent: 'Décrivez votre activité, vos horaires d’ouverture et vos communes couvertes.',
  },
  {
    id: 'services',
    label: 'Services proposés',
    description: 'Liste précise de vos prestations et spécialités.',
    placeholderTitle: 'Ex. Dépannage électrique résidentiel',
    placeholderContent: 'Détaillez ce qui est inclus dans ce service.',
  },
  {
    id: 'faq',
    label: 'Questions fréquentes',
    description: 'Réponses fiables aux questions posées par vos clients.',
    placeholderTitle: 'Ex. Intervenez-vous le week-end ?',
    placeholderContent: 'Indiquez la réponse exacte que Cayo AI doit transmettre.',
  },
  {
    id: 'pricing_conditions',
    label: 'Tarifs & conditions',
    description: 'Fourchettes tarifaires, déplacement, garanties et acomptes.',
    placeholderTitle: 'Ex. Frais de déplacement Gombe',
    placeholderContent: 'Précisez les tarifs validés et les conditions de devis ou de paiement.',
  },
  {
    id: 'special_instructions',
    label: 'Instructions particulières',
    description: 'Règles de réponse, limites et sujets à transférer.',
    placeholderTitle: 'Ex. Ne jamais confirmer un rabais',
    placeholderContent: 'Expliquez comment Cayo AI doit réagir dans un cas précis.',
  },
];

export const CAYO_AI_HANDOFF_REASONS: ReadonlyArray<{
  id: CayoAiHandoffReason;
  label: string;
  description: string;
}> = [
  {
    id: 'dispute',
    label: 'Litige',
    description: 'Désaccord nécessitant votre arbitrage direct.',
  },
  {
    id: 'payment',
    label: 'Paiement',
    description: 'Question de paiement, reçu, acompte ou remboursement.',
  },
  {
    id: 'complaint',
    label: 'Réclamation',
    description: 'Client insatisfait ou retour qualité sensible.',
  },
  {
    id: 'urgent',
    label: 'Situation urgente',
    description: 'Demande prioritaire exigeant une réponse rapide.',
  },
  {
    id: 'unauthorized_commitment',
    label: 'Négociation / engagement',
    description: 'Remise, délai garanti ou condition hors périmètre.',
  },
  {
    id: 'manual_request',
    label: 'Reprise manuelle',
    description: 'Conversation reprise manuellement par vos soins.',
  },
  {
    id: 'other',
    label: 'Intervention requise',
    description: 'Sujet transféré vers vous par Cayo AI.',
  },
];

export const CAYO_AI_FUTURE_FEATURES: ReadonlyArray<CayoAiFutureFeature> = [
  {
    id: 'simulation_mode',
    title: 'Mode simulation',
    description: 'Tester vos consignes et votre base de connaissances avant activation réelle.',
    status: 'planned',
    backendStatusLabel: 'Backend requis',
  },
  {
    id: 'sales_qualification',
    title: 'Qualification commerciale',
    description: 'Collecter automatiquement le besoin, la commune, le délai et le budget.',
    status: 'planned',
    backendStatusLabel: 'Backend requis',
  },
  {
    id: 'appointments_validation',
    title: 'Rendez-vous avec validation humaine',
    description: 'Proposer des créneaux soumis à votre confirmation avant validation finale.',
    status: 'planned',
    backendStatusLabel: 'Backend requis',
  },
  {
    id: 'daily_briefing',
    title: 'Briefing quotidien',
    description: 'Recevoir chaque matin un résumé des demandes prioritaires et des transferts.',
    status: 'planned',
    backendStatusLabel: 'Backend requis',
  },
  {
    id: 'document_import',
    title: 'Import et analyse de documents',
    description: 'Extraire automatiquement vos informations depuis des PDF ou images de tarifs.',
    status: 'planned',
    backendStatusLabel: 'Backend requis',
  },
  {
    id: 'selected_history_learning',
    title: 'Apprentissage sur anciennes conversations',
    description: 'Enrichir le style de réponse à partir des discussions que vous sélectionnez.',
    status: 'planned',
    backendStatusLabel: 'Backend requis',
  },
];

export function createDefaultCayoAiProfile(providerId: string): CayoAiProfile {
  return {
    providerId,
    isActive: false,
    agent_name: 'Cayo AI',
    tone: 'professional_friendly',
    language: 'fr',
    customInstructions: '',
    welcomeMessage: '',
    handoffMessage: '',
    updatedAt: null,
  };
}

export function createDefaultCayoAiSettings(providerId: string): CayoAiSettings {
  return {
    providerId,
    default_new_conversations: false,
    default_new_conversations_since: null,
    createdAt: null,
    updatedAt: null,
  };
}

export function assertCayoAiProviderScope(params: {
  role: AuthoritativeSpaceRole | null;
  authUserId?: string | null;
  targetProviderId?: string | null;
  isVisitor?: boolean;
}): { allowed: boolean; code?: CayoAiBackendErrorCode; error?: string } {
  if (!canManageProviderTools(params.role) || params.isVisitor) {
    return {
      allowed: false,
      code: 'forbidden_role',
      error: 'Cayo AI est strictement réservé aux comptes Prestataire authentifiés.',
    };
  }
  const uid = String(params.authUserId ?? '').trim();
  if (!uid) {
    return {
      allowed: false,
      code: 'unauthenticated',
      error: 'Connectez-vous à votre compte prestataire pour accéder à Cayo AI.',
    };
  }
  if (params.targetProviderId && params.targetProviderId.trim() !== uid) {
    return {
      allowed: false,
      code: 'cross_provider_denied',
      error: 'Accès refusé : vous ne pouvez consulter ou modifier que vos propres paramètres Cayo AI.',
    };
  }
  return { allowed: true };
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidCayoAiUuid(value?: string | null): boolean {
  const trimmed = String(value ?? '').trim();
  return UUID_REGEX.test(trimmed);
}

export function getHandoffReasonLabel(reason?: string | null): string {
  if (!reason) return 'Intervention requise';
  const normalized = reason.trim().toLowerCase();
  const direct = CAYO_AI_HANDOFF_REASONS.find((item) => item.id === normalized);
  if (direct) return direct.label;
  if (normalized.includes('litig') || normalized.includes('dispute')) return 'Litige';
  if (normalized.includes('pay') || normalized.includes('paiem') || normalized.includes('refund')) {
    return 'Paiement';
  }
  if (normalized.includes('complain') || normalized.includes('reclam') || normalized.includes('réclam')) {
    return 'Réclamation';
  }
  if (normalized.includes('urgent') || normalized.includes('emerg')) return 'Situation urgente';
  if (normalized.includes('nego') || normalized.includes('commit') || normalized.includes('remise')) {
    return 'Négociation / engagement';
  }
  if (normalized.includes('manual') || normalized.includes('human') || normalized.includes('takeover')) {
    return 'Reprise manuelle';
  }
  return reason;
}

export function getKnowledgeCategoryMeta(category: CayoAiKnowledgeCategory) {
  return (
    CAYO_AI_KNOWLEDGE_CATEGORIES.find((item) => item.id === category) ??
    CAYO_AI_KNOWLEDGE_CATEGORIES[0]
  );
}

/**
 * Résout l'état effectif de Cayo AI pour une conversation donnée en respectant
 * strictement l'ordre de priorité défini par le backend :
 * 1. Assistant global inactif -> inactif
 * 2. Transfert humain requis -> transfert humain
 * 3. Reprise manuelle par le prestataire -> reprise manuelle
 * 4. Exclusion individuelle explicite -> exclu (même si le groupe est actif)
 * 5. Activation / désactivation individuelle explicite -> override conversation
 * 6. Groupe(s) associé(s) -> actif si au moins un groupe associé est actif
 * 7. Réglage par défaut pour les nouvelles conversations
 * 8. Sinon inactif
 */
export function resolveConversationCayoAiState(params: {
  conversationId: string;
  profile: CayoAiProfile;
  settings: CayoAiSettings;
  groups: readonly CayoAiGroup[];
  groupLinks: readonly CayoAiGroupConversationLink[];
  conversationSettings: readonly CayoAiConversationSetting[];
  conversationCreatedAt?: string | null;
}): CayoAiResolvedConversationState {
  const {
    conversationId,
    profile,
    settings,
    groups,
    groupLinks,
    conversationSettings,
    conversationCreatedAt,
  } = params;
  const convSetting = conversationSettings.find((s) => s.conversationId === conversationId) ?? null;

  const assignedLinks = groupLinks.filter((l) => l.conversationId === conversationId);
  const groupIds = Array.from(new Set(assignedLinks.map((l) => l.groupId)));
  const groupMap = new Map(groups.map((g) => [g.id, g]));
  const assignedGroups = groupIds
    .map((id) => groupMap.get(id))
    .filter((g): g is CayoAiGroup => Boolean(g));
  const enabledGroupNames = assignedGroups.filter((g) => g.isEnabled).map((g) => g.name);

  const excludedFromGroup = Boolean(convSetting?.excludedFromGroup);
  const humanTakeover = Boolean(convSetting?.humanTakeover);
  const handoffRequired = Boolean(convSetting?.handoffRequired);
  const handoffReason = convSetting?.handoffReason ?? null;

  if (handoffRequired) {
    return {
      effectiveStatus: 'handoff_required',
      isAiActiveForConversation: false,
      source: 'handoff',
      label: 'Transfert humain',
      detail: getHandoffReasonLabel(handoffReason),
      groupIds,
      enabledGroupNames,
      excludedFromGroup,
      humanTakeover,
      handoffRequired: true,
      handoffReason,
    };
  }

  if (humanTakeover) {
    return {
      effectiveStatus: 'manual_takeover',
      isAiActiveForConversation: false,
      source: 'manual_takeover',
      label: 'Reprise manuelle',
      detail: 'Vous avez repris la main sur cette discussion.',
      groupIds,
      enabledGroupNames,
      excludedFromGroup,
      humanTakeover: true,
      handoffRequired: false,
      handoffReason: handoffReason ?? 'manual_request',
    };
  }

  if (!profile.isActive) {
    return {
      effectiveStatus: 'inactive',
      isAiActiveForConversation: false,
      source: 'global_inactive',
      label: 'IA en pause',
      detail: 'L’assistant Cayo AI est désactivé globalement.',
      groupIds,
      enabledGroupNames,
      excludedFromGroup,
      humanTakeover,
      handoffRequired,
      handoffReason,
    };
  }

  if (excludedFromGroup) {
    return {
      effectiveStatus: 'excluded',
      isAiActiveForConversation: false,
      source: 'conversation_excluded',
      label: 'Exclue',
      detail:
        enabledGroupNames.length > 0
          ? `Exclue manuellement (groupe : ${enabledGroupNames.join(', ')}).`
          : 'Exclue manuellement de Cayo AI.',
      groupIds,
      enabledGroupNames,
      excludedFromGroup: true,
      humanTakeover,
      handoffRequired,
      handoffReason,
    };
  }

  if (convSetting?.mode === 'enabled') {
    return {
      effectiveStatus: 'active',
      isAiActiveForConversation: true,
      source: 'conversation_override',
      label: 'IA active',
      detail: 'Activée spécifiquement pour cette conversation.',
      groupIds,
      enabledGroupNames,
      excludedFromGroup,
      humanTakeover,
      handoffRequired,
      handoffReason,
    };
  }

  if (convSetting?.mode === 'disabled') {
    return {
      effectiveStatus: 'inactive',
      isAiActiveForConversation: false,
      source: 'conversation_override',
      label: 'IA désactivée',
      detail: 'Désactivée spécifiquement pour cette conversation.',
      groupIds,
      enabledGroupNames,
      excludedFromGroup,
      humanTakeover,
      handoffRequired,
      handoffReason,
    };
  }

  if (assignedGroups.length > 0) {
    if (enabledGroupNames.length > 0) {
      return {
        effectiveStatus: 'active',
        isAiActiveForConversation: true,
        source: 'group',
        label: 'IA active',
        detail: `Via le groupe ${enabledGroupNames.join(', ')}.`,
        groupIds,
        enabledGroupNames,
        excludedFromGroup,
        humanTakeover,
        handoffRequired,
        handoffReason,
      };
    }
    return {
      effectiveStatus: 'inactive',
      isAiActiveForConversation: false,
      source: 'group',
      label: 'IA désactivée',
      detail: `Groupe désactivé (${assignedGroups.map((g) => g.name).join(', ')}).`,
      groupIds,
      enabledGroupNames,
      excludedFromGroup,
      humanTakeover,
      handoffRequired,
      handoffReason,
    };
  }

  if (settings.default_new_conversations) {
    const sinceMs = settings.default_new_conversations_since
      ? Date.parse(settings.default_new_conversations_since)
      : Number.NaN;
    const convCreatedMs = conversationCreatedAt
      ? Date.parse(conversationCreatedAt)
      : Number.NaN;
    const isEligibleBySince =
      Number.isNaN(sinceMs) ||
      Number.isNaN(convCreatedMs) ||
      convCreatedMs >= sinceMs;

    if (isEligibleBySince) {
      return {
        effectiveStatus: 'active',
        isAiActiveForConversation: true,
        source: 'default_new',
        label: 'IA active',
        detail: 'Activée par défaut pour les nouvelles conversations.',
        groupIds,
        enabledGroupNames,
        excludedFromGroup,
        humanTakeover,
        handoffRequired,
        handoffReason,
      };
    }
  }

  return {
    effectiveStatus: 'inactive',
    isAiActiveForConversation: false,
    source: 'none',
    label: 'IA inactive',
    detail: 'Aucune règle active pour cette conversation.',
    groupIds,
    enabledGroupNames,
    excludedFromGroup,
    humanTakeover,
    handoffRequired,
    handoffReason,
  };
}

/**
 * Calcule uniquement des statistiques réelles à partir de `public.cayo_ai_runs`
 * et `public.cayo_ai_feedback`. N'invente jamais de chiffres si les données sont absentes.
 */
export function computeCayoAiStats(params: {
  runs: readonly CayoAiRunItem[];
  feedback: readonly CayoAiFeedbackItem[];
  runsAvailable: boolean;
}): CayoAiStatsSummary {
  if (!params.runsAvailable || (params.runs.length === 0 && params.feedback.length === 0)) {
    return {
      hasData: false,
      responsesGenerated: null,
      conversationsHandled: null,
      handoffsToProvider: null,
      responsesEvaluated: null,
      processingFailures: null,
    };
  }

  const generatedRuns = params.runs.filter((r) => {
    const s = String(r.status).toLowerCase();
    return s === 'completed' || s === 'generated' || s === 'sent' || s === 'success';
  });
  const handoffRuns = params.runs.filter((r) => {
    const s = String(r.status).toLowerCase();
    return s === 'handoff' || s === 'escalated' || s === 'transferred' || Boolean(r.handoffReason);
  });
  const failedRuns = params.runs.filter((r) => {
    const s = String(r.status).toLowerCase();
    return s === 'failed' || s === 'error';
  });
  const conversationSet = new Set(
    params.runs
      .map((r) => r.conversationId)
      .filter((id): id is string => Boolean(id && id.trim().length > 0)),
  );

  return {
    hasData: true,
    responsesGenerated: generatedRuns.length,
    conversationsHandled: conversationSet.size,
    handoffsToProvider: handoffRuns.length,
    responsesEvaluated: params.feedback.length,
    processingFailures: failedRuns.length,
  };
}

export function validateCayoAiProfileInput(input: {
  agent_name: string;
  customInstructions: string;
  welcomeMessage: string;
  handoffMessage: string;
}): string | null {
  if (!input.agent_name.trim()) {
    return 'Le nom de l’assistant est requis.';
  }
  if (input.agent_name.trim().length > 60) {
    return 'Le nom de l’assistant ne peut pas dépasser 60 caractères.';
  }
  if (input.customInstructions.length > 2500) {
    return 'Les instructions personnalisées sont limitées à 2 500 caractères.';
  }
  if (input.welcomeMessage.length > 600) {
    return 'Le message d’accueil est limité à 600 caractères.';
  }
  if (input.handoffMessage.length > 600) {
    return 'Le message de transfert est limité à 600 caractères.';
  }
  return null;
}

export function validateCayoAiGroupName(name: string): string | null {
  const trimmed = name.trim();
  if (trimmed.length < 2) {
    return 'Le nom du groupe doit contenir au moins 2 caractères.';
  }
  if (trimmed.length > 60) {
    return 'Le nom du groupe ne peut pas dépasser 60 caractères.';
  }
  return null;
}

export function validateCayoAiKnowledgeInput(input: {
  title: string;
  content: string;
}): string | null {
  if (input.title.trim().length < 2) {
    return 'Ajoutez un titre court (au moins 2 caractères).';
  }
  if (input.title.trim().length > 120) {
    return 'Le titre ne peut pas dépasser 120 caractères.';
  }
  if (input.content.trim().length < 5) {
    return 'Le contenu doit contenir au moins 5 caractères.';
  }
  if (input.content.length > 4000) {
    return 'Le contenu est limité à 4 000 caractères.';
  }
  return null;
}

export function validateCayoAiFeedbackInput(input: {
  rating: CayoAiFeedbackRating;
  correctedResponse?: string | null;
  explanation?: string | null;
}): string | null {
  if (input.rating !== 'helpful' && input.rating !== 'not_helpful') {
    return 'Sélectionnez si la réponse est utile ou non utile.';
  }
  if ((input.correctedResponse ?? '').length > 2000) {
    return 'La correction ne peut pas dépasser 2 000 caractères.';
  }
  if ((input.explanation ?? '').length > 1000) {
    return 'L’explication ne peut pas dépasser 1 000 caractères.';
  }
  return null;
}

function readBool(value: unknown, fallback = false): boolean {
  if (typeof value === 'boolean') return value;
  return fallback;
}

function readNullableString(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function mapCayoAiProfileRow(
  row: Record<string, unknown>,
  fallbackProviderId: string,
): CayoAiProfile {
  return {
    providerId: readNullableString(row.provider_id) ?? fallbackProviderId,
    isActive: readBool(row.is_enabled, false),
    agent_name: readNullableString(row.agent_name) ?? 'Cayo AI',
    tone: normalizeCayoAiTone(row.tone),
    language: normalizeCayoAiResponseLanguage(row.response_language),
    customInstructions: readNullableString(row.custom_instructions) ?? '',
    welcomeMessage: readNullableString(row.greeting) ?? '',
    handoffMessage: readNullableString(row.handoff_message) ?? '',
    updatedAt: readNullableString(row.updated_at),
  };
}

export function mapCayoAiSettingsRow(
  row: Record<string, unknown>,
  fallbackProviderId: string,
): CayoAiSettings {
  const defaultNewConversations = readBool(row.default_new_conversations, false);
  return {
    providerId: readNullableString(row.provider_id) ?? fallbackProviderId,
    default_new_conversations: defaultNewConversations,
    default_new_conversations_since: defaultNewConversations
      ? readNullableString(row.default_new_conversations_since)
      : null,
    createdAt: readNullableString(row.created_at),
    updatedAt: readNullableString(row.updated_at),
  };
}

export function mapCayoAiGroupRow(
  row: Record<string, unknown>,
  fallbackProviderId: string,
): CayoAiGroup {
  return {
    id: String(row.id ?? ''),
    providerId: readNullableString(row.provider_id) ?? fallbackProviderId,
    name: readNullableString(row.name) ?? 'Groupe sans nom',
    isEnabled: readBool(row.is_enabled ?? row.enabled ?? row.is_active, false),
    createdAt: readNullableString(row.created_at),
    updatedAt: readNullableString(row.updated_at),
  };
}

export function mapCayoAiGroupLinkRow(
  row: Record<string, unknown>,
  fallbackProviderId: string,
): CayoAiGroupConversationLink {
  return {
    id: readNullableString(row.id) ?? undefined,
    providerId: readNullableString(row.provider_id) ?? fallbackProviderId,
    groupId: String(row.group_id ?? ''),
    conversationId: String(row.conversation_id ?? ''),
    createdAt: readNullableString(row.created_at),
  };
}

export function mapCayoAiConversationSettingRow(
  row: Record<string, unknown>,
  fallbackProviderId: string,
): CayoAiConversationSetting {
  let mode: CayoAiConversationMode = 'auto';
  const rawMode = readNullableString(row.mode)?.toLowerCase();
  if (rawMode === 'enabled' || rawMode === 'on' || rawMode === 'active') {
    mode = 'enabled';
  } else if (rawMode === 'disabled' || rawMode === 'off' || rawMode === 'inactive') {
    mode = 'disabled';
  } else if (row.is_enabled === true || row.enabled === true) {
    mode = 'enabled';
  } else if (row.is_enabled === false || row.enabled === false) {
    mode = 'disabled';
  }

  return {
    id: readNullableString(row.id) ?? undefined,
    providerId: readNullableString(row.provider_id) ?? fallbackProviderId,
    conversationId: String(row.conversation_id ?? ''),
    mode,
    excludedFromGroup: readBool(row.excluded_from_group ?? row.is_excluded, false),
    humanTakeover: readBool(row.human_takeover ?? row.manual_takeover, false),
    handoffRequired: readBool(row.handoff_required ?? row.needs_human, false),
    handoffReason: readNullableString(row.handoff_reason),
    handoffNote: readNullableString(row.handoff_note),
    updatedAt: readNullableString(row.updated_at),
  };
}

export function mapCayoAiKnowledgeRow(
  row: Record<string, unknown>,
  fallbackProviderId: string,
): CayoAiKnowledgeItem {
  const rawCategory = readNullableString(row.category)?.toLowerCase() ?? 'business_info';
  const validCategories: readonly CayoAiKnowledgeCategory[] = [
    'business_info',
    'services',
    'faq',
    'pricing_conditions',
    'special_instructions',
  ];
  const category: CayoAiKnowledgeCategory = validCategories.includes(
    rawCategory as CayoAiKnowledgeCategory,
  )
    ? (rawCategory as CayoAiKnowledgeCategory)
    : 'business_info';

  return {
    id: String(row.id ?? ''),
    providerId: readNullableString(row.provider_id) ?? fallbackProviderId,
    category,
    title: readNullableString(row.title) ?? '',
    content: readNullableString(row.content) ?? '',
    isActive: readBool(row.is_active ?? row.enabled, true),
    createdAt: readNullableString(row.created_at),
    updatedAt: readNullableString(row.updated_at),
  };
}

export function mapCayoAiFeedbackRow(
  row: Record<string, unknown>,
  fallbackProviderId: string,
): CayoAiFeedbackItem {
  const rawRating = readNullableString(row.rating)?.toLowerCase();
  const isHelpful =
    rawRating === 'helpful' ||
    rawRating === 'positive' ||
    row.is_helpful === true;
  return {
    id: String(row.id ?? ''),
    providerId: readNullableString(row.provider_id) ?? fallbackProviderId,
    conversationId: readNullableString(row.conversation_id),
    messageId: readNullableString(row.message_id),
    runId: readNullableString(row.run_id),
    rating: isHelpful ? 'helpful' : 'not_helpful',
    originalResponse: readNullableString(row.original_response),
    correctedResponse: readNullableString(row.corrected_response ?? row.correction),
    explanation: readNullableString(row.explanation ?? row.reason ?? row.comment),
    createdAt: readNullableString(row.created_at),
  };
}

export function mapCayoAiRunRow(
  row: Record<string, unknown>,
  fallbackProviderId: string,
): CayoAiRunItem {
  return {
    id: String(row.id ?? ''),
    providerId: readNullableString(row.provider_id) ?? fallbackProviderId,
    conversationId: readNullableString(row.conversation_id),
    messageId: readNullableString(row.message_id),
    status: readNullableString(row.status) ?? 'unknown',
    handoffReason: readNullableString(row.handoff_reason),
    responseText: readNullableString(row.response_text ?? row.output_text),
    errorMessage: readNullableString(row.error_message),
    createdAt: readNullableString(row.created_at),
  };
}

export function classifyCayoAiSupabaseError(
  error: { code?: string; message?: string; details?: string } | null | undefined,
  table: string,
): { code: CayoAiBackendErrorCode; message: string; rawCode?: string } {
  const rawCode = String(error?.code ?? '').trim();
  const msg = String(error?.message ?? '').trim();
  const lower = msg.toLowerCase();

  if (
    rawCode === '42P01' ||
    rawCode === 'PGRST205' ||
    lower.includes('could not find the table') ||
    lower.includes('relation') && lower.includes('does not exist')
  ) {
    return {
      code: 'missing_table',
      rawCode: rawCode || undefined,
      message: `Table backend non disponible : public.${table} (${rawCode || 'schema'}).`,
    };
  }

  if (
    rawCode === '42703' ||
    rawCode === 'PGRST204' ||
    lower.includes('column') && lower.includes('does not exist') ||
    lower.includes('could not find the') && lower.includes('column')
  ) {
    return {
      code: 'missing_column',
      rawCode: rawCode || undefined,
      message: `Colonne backend différente sur public.${table} (${rawCode || 'schema'}) : ${msg}.`,
    };
  }

  if (
    rawCode === '42501' ||
    lower.includes('row-level security') ||
    lower.includes('permission denied')
  ) {
    return {
      code: 'rls_denied',
      rawCode: rawCode || undefined,
      message: `Accès refusé par les politiques RLS sur public.${table}.`,
    };
  }

  if (lower.includes('failed to fetch') || lower.includes('network')) {
    return {
      code: 'network_error',
      rawCode: rawCode || undefined,
      message: 'Connexion serveur interrompue. Vérifiez votre accès internet.',
    };
  }

  return {
    code: 'unknown_error',
    rawCode: rawCode || undefined,
    message: msg || `Erreur backend sur public.${table}.`,
  };
}
