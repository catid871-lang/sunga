import { ChatAttachment, ChatAttachmentKind } from './chatTypes';

export const CHAT_STORAGE_BUCKET = 'sunga-chat-files';
export const MAX_CHAT_FILE_SIZE_BYTES = 25 * 1024 * 1024; // 25 Mo en session locale
export const MAX_REMOTE_CHAT_FILE_SIZE_BYTES = 50 * 1024 * 1024; // 50 Mo (limite bucket privé sunga-chat-files)
export const MAX_PERSISTED_DATA_URL_BYTES = 350 * 1024; // 350 Ko pour préserver le quota localStorage
export const CHAT_SIGNED_URL_TTL_SECONDS = 3600; // 1 heure

export const ALLOWED_CHAT_FILE_ACCEPT =
  'image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime,audio/mpeg,audio/mp4,audio/ogg,audio/wav,audio/webm,.pdf,.doc,.docx,.txt,.csv,.xls,.xlsx,.odt,.rtf';

/**
 * Liste blanche stricte des types MIME acceptés pour l'upload distant
 * vers le bucket privé `sunga-chat-files` (exclut HTML, SVG, scripts et exécutables).
 */
export const ALLOWED_REMOTE_CHAT_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'audio/mpeg',
  'audio/mp3',
  'audio/mp4',
  'audio/x-m4a',
  'audio/ogg',
  'audio/wav',
  'audio/webm',
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.oasis.opendocument.text',
  'application/rtf',
  'text/plain',
  'text/csv',
]);

const FORBIDDEN_EXTENSIONS = new Set([
  'exe',
  'bat',
  'cmd',
  'sh',
  'msi',
  'dll',
  'scr',
  'vbs',
  'js',
  'mjs',
  'cjs',
  'ts',
  'html',
  'htm',
  'svg',
  'php',
  'py',
  'ps1',
  'jar',
]);

const SAFE_SEGMENT_PATTERN = /^[a-zA-Z0-9_-]{8,128}$/;

function getFileExtension(fileName: string): string {
  const parts = fileName.trim().toLowerCase().split('.');
  return parts.length > 1 ? parts[parts.length - 1] : '';
}

export function classifyAttachmentKind(
  mimeType: string,
  fileName: string,
): ChatAttachmentKind {
  const mime = mimeType.trim().toLowerCase();
  const ext = getFileExtension(fileName);

  if (mime.startsWith('image/') || ['png', 'jpg', 'jpeg', 'webp', 'gif'].includes(ext)) {
    return 'image';
  }
  if (mime.startsWith('video/') || ['mp4', 'webm', 'mov', 'm4v'].includes(ext)) {
    return 'video';
  }
  if (mime.startsWith('audio/') || ['mp3', 'wav', 'ogg', 'm4a', 'aac'].includes(ext)) {
    return 'audio';
  }
  if (mime === 'application/pdf' || ext === 'pdf') {
    return 'pdf';
  }
  if (
    mime === 'application/msword' ||
    mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
    ext === 'doc' ||
    ext === 'docx'
  ) {
    return 'word';
  }
  return 'file';
}

export function validateChatFileSelection(file: {
  name: string;
  size: number;
  type: string;
}): { valid: boolean; error?: string } {
  const ext = getFileExtension(file.name);
  if (FORBIDDEN_EXTENSIONS.has(ext)) {
    return {
      valid: false,
      error: `Format non autorisé pour « ${file.name} ».`,
    };
  }
  if (file.size <= 0) {
    return {
      valid: false,
      error: `Le fichier « ${file.name} » est vide.`,
    };
  }
  if (file.size > MAX_CHAT_FILE_SIZE_BYTES) {
    return {
      valid: false,
      error: `Le fichier « ${file.name} » dépasse 25 Mo.`,
    };
  }
  return { valid: true };
}

/**
 * Validation stricte avant upload vers le bucket privé `sunga-chat-files` (limite 50 Mo).
 */
export function validateRemoteChatFile(file: {
  name: string;
  size: number;
  type: string;
}): { valid: boolean; normalizedMimeType?: string; error?: string } {
  const trimmedName = file.name.trim();
  if (!trimmedName) {
    return { valid: false, error: 'Nom de fichier manquant.' };
  }
  const ext = getFileExtension(trimmedName);
  if (FORBIDDEN_EXTENSIONS.has(ext)) {
    return {
      valid: false,
      error: `Format interdit pour « ${trimmedName} ».`,
    };
  }
  if (!Number.isFinite(file.size) || file.size <= 0) {
    return {
      valid: false,
      error: `Le fichier « ${trimmedName} » est vide.`,
    };
  }
  if (file.size > MAX_REMOTE_CHAT_FILE_SIZE_BYTES) {
    return {
      valid: false,
      error: `Le fichier « ${trimmedName} » dépasse la limite de 50 Mo.`,
    };
  }
  const mime = file.type.trim().toLowerCase();
  if (!mime || !ALLOWED_REMOTE_CHAT_MIME_TYPES.has(mime)) {
    return {
      valid: false,
      error: `Type MIME non autorisé (${mime || 'inconnu'}) pour « ${trimmedName} ».`,
    };
  }
  return { valid: true, normalizedMimeType: mime };
}

export function sanitizeChatStorageFileName(fileName: string): string {
  const base = fileName.trim().split(/[/\\]/).pop() ?? 'fichier';
  const dotIdx = base.lastIndexOf('.');
  const rawStem = dotIdx > 0 ? base.slice(0, dotIdx) : base;
  const rawExt = dotIdx > 0 ? base.slice(dotIdx + 1) : '';

  const cleanStem =
    rawStem
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 64) || 'fichier';

  const cleanExt = rawExt
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 12);

  if (cleanExt && FORBIDDEN_EXTENSIONS.has(cleanExt)) {
    return `${cleanStem}.bin`;
  }
  return cleanExt ? `${cleanStem}.${cleanExt}` : cleanStem;
}

/**
 * Construit le chemin privé conforme à la convention :
 * `{conversation_id}/{user_id}/{filename}`
 */
export function buildChatAttachmentObjectPath(
  conversationId: string,
  userId: string,
  fileName: string,
  uniqueSuffix?: string,
): { objectPath?: string; error?: string } {
  const cleanConvId = conversationId.trim();
  const cleanUserId = userId.trim();
  if (!SAFE_SEGMENT_PATTERN.test(cleanConvId) || !SAFE_SEGMENT_PATTERN.test(cleanUserId)) {
    return {
      error: 'Identifiant de conversation ou d’utilisateur invalide pour le chemin Storage.',
    };
  }
  const safeName = sanitizeChatStorageFileName(fileName);
  const suffix = (uniqueSuffix ?? `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`)
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 32);
  const finalName = suffix ? `${suffix}_${safeName}` : safeName;
  return {
    objectPath: `${cleanConvId}/${cleanUserId}/${finalName}`,
  };
}

export function isForbiddenChatPublicUrl(value: string): boolean {
  const lower = value.trim().toLowerCase();
  return (
    lower.includes(`/storage/v1/object/public/${CHAT_STORAGE_BUCKET}`) ||
    lower.includes('javascript:') ||
    lower.includes('data:text/html')
  );
}

/**
 * Vérifie strictement qu'un `object_path` respecte `{conversation_id}/{user_id}/{filename}`
 * sans traversée de répertoire, ni préfixe public, ni segment vide.
 */
export function isValidChatAttachmentObjectPath(
  objectPath: string,
  expectedConversationId?: string,
  expectedUserId?: string,
): boolean {
  const trimmed = objectPath.trim();
  if (!trimmed || trimmed.length > 512) return false;
  if (isForbiddenChatPublicUrl(trimmed)) return false;
  if (trimmed.startsWith('/') || trimmed.includes('\\') || trimmed.includes('..') || trimmed.includes('\0')) {
    return false;
  }
  const segments = trimmed.split('/');
  if (segments.length !== 3) return false;
  const [convSeg, userSeg, fileSeg] = segments;
  if (!SAFE_SEGMENT_PATTERN.test(convSeg) || !SAFE_SEGMENT_PATTERN.test(userSeg)) {
    return false;
  }
  if (!fileSeg || fileSeg === '.' || fileSeg === '..' || fileSeg.includes(' ')) {
    return false;
  }
  if (expectedConversationId && convSeg !== expectedConversationId.trim()) {
    return false;
  }
  if (expectedUserId && userSeg !== expectedUserId.trim()) {
    return false;
  }
  return true;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 o';
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) {
    return `${Math.round(bytes / 1024)} Ko`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} Mo`;
}

export function getAttachmentKindLabel(kind: ChatAttachmentKind): string {
  switch (kind) {
    case 'image':
      return 'Photo';
    case 'video':
      return 'Vidéo';
    case 'pdf':
      return 'PDF';
    case 'word':
      return 'Document Word';
    case 'audio':
      return 'Audio';
    case 'file':
    default:
      return 'Fichier';
  }
}

function readFileAsDataUrl(file: File): Promise<string | undefined> {
  return new Promise((resolve) => {
    if (typeof FileReader === 'undefined') {
      resolve(undefined);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      resolve(typeof reader.result === 'string' ? reader.result : undefined);
    };
    reader.onerror = () => resolve(undefined);
    reader.readAsDataURL(file);
  });
}

/**
 * Prépare localement une pièce jointe sélectionnée par l'utilisateur :
 * - Lecture en Data URL persistable si <= 350 Ko
 * - Sinon URL locale de session via URL.createObjectURL (sans prétendre à une sauvegarde distante)
 */
export async function prepareLocalAttachment(
  file: File,
): Promise<{ attachment?: ChatAttachment; error?: string }> {
  const check = validateChatFileSelection(file);
  if (!check.valid) {
    return { error: check.error };
  }

  const kind = classifyAttachmentKind(file.type, file.name);
  let previewUrl: string | undefined;
  let persistedLocally = false;

  if (file.size <= MAX_PERSISTED_DATA_URL_BYTES) {
    previewUrl = await readFileAsDataUrl(file);
    persistedLocally = Boolean(previewUrl);
  }

  if (!previewUrl && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
    previewUrl = URL.createObjectURL(file);
    persistedLocally = false;
  }

  return {
    attachment: {
      id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: file.name,
      size: file.size,
      mimeType: file.type || 'application/octet-stream',
      kind,
      previewUrl,
      persistedLocally,
      uploadStatus: 'local_only',
    },
  };
}
