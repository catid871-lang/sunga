import { SupabaseMessageTranslationRow } from './chatTypes';

export interface MessageTranslation {
  messageId: string;
  recipientId: string;
  targetLanguage: string;
  translatedBody: string;
  provider: string | null;
  createdAt: string;
}

export type MessageTranslationMap = Readonly<Record<string, MessageTranslation>>;

/**
 * Normalise le code de langue préféré du destinataire pour SUNGA LINGUA.
 * Conserve la casse canonique pour `zh-Hans` et met en minuscules les autres codes.
 */
export function normalizeTargetLanguage(language: string | null | undefined): string {
  const trimmed = (language ?? '').trim();
  if (!trimmed) return 'fr';
  if (trimmed.toLowerCase() === 'zh-hans') return 'zh-Hans';
  return trimmed.toLowerCase();
}

/**
 * Mappe strictement une ligne `public.message_translations` vers le modèle UI.
 * Ne fabrique JAMAIS une traduction vide ou fictive.
 */
export function mapMessageTranslationRow(
  row: Partial<SupabaseMessageTranslationRow> | null | undefined,
): MessageTranslation | null {
  if (!row) return null;
  const messageId = typeof row.message_id === 'string' ? row.message_id.trim() : '';
  const recipientId = typeof row.recipient_id === 'string' ? row.recipient_id.trim() : '';
  const targetLanguage = normalizeTargetLanguage(row.target_language);
  const translatedBody = typeof row.translated_body === 'string' ? row.translated_body : '';

  if (!messageId || !recipientId || !translatedBody.trim()) {
    return null;
  }

  return {
    messageId,
    recipientId,
    targetLanguage,
    translatedBody,
    provider: typeof row.provider === 'string' && row.provider.trim() ? row.provider.trim() : null,
    createdAt: typeof row.created_at === 'string' ? row.created_at : '',
  };
}

/**
 * Fusionne des traductions dans la carte indexée par `message_id`,
 * en filtrant strictement sur le destinataire connecté et sa langue préférée.
 */
export function mergeMessageTranslations(
  existing: MessageTranslationMap,
  rows: readonly (SupabaseMessageTranslationRow | MessageTranslation)[],
  currentUserId: string,
  targetLanguage: string,
): MessageTranslationMap {
  const normalizedUserId = currentUserId.trim();
  const normalizedLang = normalizeTargetLanguage(targetLanguage);
  if (!normalizedUserId || rows.length === 0) {
    return existing;
  }

  let changed = false;
  const next: Record<string, MessageTranslation> = { ...existing };

  for (const item of rows) {
    const mapped =
      'translated_body' in item
        ? mapMessageTranslationRow(item)
        : item.translatedBody.trim()
          ? {
              ...item,
              targetLanguage: normalizeTargetLanguage(item.targetLanguage),
            }
          : null;
    if (!mapped) continue;
    if (mapped.recipientId !== normalizedUserId) continue;
    if (mapped.targetLanguage !== normalizedLang) continue;

    const prev = next[mapped.messageId];
    if (
      !prev ||
      prev.translatedBody !== mapped.translatedBody ||
      prev.provider !== mapped.provider ||
      prev.createdAt !== mapped.createdAt
    ) {
      next[mapped.messageId] = mapped;
      changed = true;
    }
  }

  return changed ? next : existing;
}

/**
 * Réconcilie un événement Realtime `public.message_translations`
 * (INSERT, UPDATE, DELETE) sans jamais écraser le texte original du message.
 */
export function applyMessageTranslationRealtimeEvent(
  existing: MessageTranslationMap,
  eventType: 'INSERT' | 'UPDATE' | 'DELETE',
  record: Partial<SupabaseMessageTranslationRow>,
  currentUserId: string,
  targetLanguage: string,
): MessageTranslationMap {
  const normalizedUserId = currentUserId.trim();
  const normalizedLang = normalizeTargetLanguage(targetLanguage);
  const messageId = typeof record.message_id === 'string' ? record.message_id.trim() : '';
  const recipientId = typeof record.recipient_id === 'string' ? record.recipient_id.trim() : '';

  if (!normalizedUserId || !messageId) {
    return existing;
  }
  if (recipientId && recipientId !== normalizedUserId) {
    return existing;
  }

  if (eventType === 'DELETE') {
    if (!(messageId in existing)) {
      return existing;
    }
    const next = { ...existing };
    delete next[messageId];
    return next;
  }

  if (
    typeof record.target_language === 'string' &&
    normalizeTargetLanguage(record.target_language) !== normalizedLang
  ) {
    return existing;
  }

  return mergeMessageTranslations(
    existing,
    [record as SupabaseMessageTranslationRow],
    normalizedUserId,
    normalizedLang,
  );
}

/**
 * Résout le texte à afficher dans une bulle de message.
 * - Si aucune traduction réelle n'existe : affiche toujours le texte original.
 * - Si une traduction existe : l'affiche par défaut et permet de basculer vers l'original.
 */
export function resolveDisplayedMessageText(params: {
  originalText: string;
  translation?: MessageTranslation | null;
  showOriginal: boolean;
}): {
  text: string;
  isTranslated: boolean;
  canToggleOriginal: boolean;
  targetLanguage?: string;
  provider?: string | null;
} {
  const { originalText, translation, showOriginal } = params;
  const translated = translation?.translatedBody?.trim() ? translation.translatedBody : '';

  if (!translated || translated === originalText) {
    return {
      text: originalText,
      isTranslated: false,
      canToggleOriginal: false,
    };
  }

  if (showOriginal) {
    return {
      text: originalText,
      isTranslated: false,
      canToggleOriginal: true,
      targetLanguage: translation?.targetLanguage,
      provider: translation?.provider ?? null,
    };
  }

  return {
    text: translated,
    isTranslated: true,
    canToggleOriginal: true,
    targetLanguage: translation?.targetLanguage,
    provider: translation?.provider ?? null,
  };
}
