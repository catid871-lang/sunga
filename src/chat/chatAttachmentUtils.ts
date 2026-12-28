import { ChatAttachment, ChatAttachmentKind } from './chatTypes';

export const CHAT_STORAGE_BUCKET = 'sunga-chat-files';
export const MAX_CHAT_FILE_SIZE_BYTES = 250 * 1024 * 1024; // 250 Mo
export const MAX_REMOTE_CHAT_FILE_SIZE_BYTES = 250 * 1024 * 1024; // 250 Mo (limite bucket privé sunga-chat-files)
export const CHAT_TUS_UPLOAD_THRESHOLD_BYTES = 6 * 1024 * 1024; // > 6 Mo : upload résumable TUS
export const CHAT_TUS_CHUNK_SIZE_BYTES = 6 * 1024 * 1024; // Chunks 6 Mo conformes Supabase Storage TUS
export const MAX_PERSISTED_DATA_URL_BYTES = 350 * 1024; // 350 Ko pour préserver le quota localStorage
export const CHAT_SIGNED_URL_TTL_SECONDS = 3600; // 1 heure

/**
 * Le bucket `sunga-chat-files` a `allowed_mime_types: null`.
 * Aucune liste MIME restrictive n'est imposée côté frontend.
 */
export const ALLOWED_CHAT_FILE_ACCEPT = '*/*';

const RASTER_IMAGE_EXTENSIONS = new Set([
  'png',
  'jpg',
  'jpeg',
  'webp',
  'gif',
  'bmp',
  'avif',
]);

const RASTER_IMAGE_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
  'image/bmp',
  'image/avif',
]);

const VIDEO_EXTENSIONS = new Set(['mp4', 'webm', 'mov', 'm4v']);
const AUDIO_EXTENSIONS = new Set(['mp3', 'wav', 'ogg', 'm4a', 'aac', 'flac']);
const ARCHIVE_EXTENSIONS = new Set(['zip', 'rar', '7z', 'tar', 'gz', 'bz2', 'xz', 'tgz']);
const CODE_EXTENSIONS = new Set([
  'html',
  'htm',
  'xhtml',
  'svg',
  'css',
  'scss',
  'less',
  'js',
  'mjs',
  'cjs',
  'jsx',
  'ts',
  'tsx',
  'sql',
  'json',
  'xml',
  'yaml',
  'yml',
  'sh',
  'py',
  'php',
  'md',
]);

const ACTIVE_WEB_EXTENSIONS = new Set([
  'html',
  'htm',
  'xhtml',
  'svg',
  'js',
  'mjs',
  'cjs',
]);

const ACTIVE_WEB_MIME_TYPES = new Set([
  'text/html',
  'application/xhtml+xml',
  'image/svg+xml',
  'application/javascript',
  'text/javascript',
  'application/x-javascript',
  'application/ecmascript',
]);

const EXTENSION_TO_MIME: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  mp4: 'video/mp4',
  webm: 'video/webm',
  mov: 'video/quicktime',
  m4v: 'video/mp4',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
  m4a: 'audio/mp4',
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  zip: 'application/zip',
  rar: 'application/vnd.rar',
  '7z': 'application/x-7z-compressed',
  tar: 'application/x-tar',
  gz: 'application/gzip',
  html: 'text/html',
  htm: 'text/html',
  svg: 'image/svg+xml',
  css: 'text/css',
  js: 'application/javascript',
  mjs: 'application/javascript',
  cjs: 'application/javascript',
  ts: 'text/typescript',
  tsx: 'text/tsx',
  sql: 'application/sql',
  json: 'application/json',
  xml: 'application/xml',
  txt: 'text/plain',
  csv: 'text/csv',
};

const SAFE_SEGMENT_PATTERN = /^[a-zA-Z0-9_-]{8,128}$/;

export function getFileExtension(fileName: string): string {
  const cleanBase = fileName.trim().split(/[/\\]/).pop() ?? '';
  const dotIdx = cleanBase.lastIndexOf('.');
  if (dotIdx <= 0 || dotIdx === cleanBase.length - 1) return '';
  return cleanBase.slice(dotIdx + 1).toLowerCase();
}

export function isExecutableOrActiveWebFile(mimeType: string, fileName: string): boolean {
  const mime = mimeType.trim().toLowerCase().split(';')[0].trim();
  const ext = getFileExtension(fileName);
  return ACTIVE_WEB_EXTENSIONS.has(ext) || ACTIVE_WEB_MIME_TYPES.has(mime);
}

/**
 * Pour l'upload vers Supabase Storage, les formats web actifs (.html, .svg, .js...)
 * sont envoyés avec `Content-Type: application/octet-stream` afin qu'aucun navigateur
 * ne les exécute s'ils sont consultés via URL signée, tout en conservant les octets
 * strictement identiques (SHA-256 inchangé) et le nom original en métadonnées.
 */
export function resolveStorageUploadContentType(mimeType: string, fileName: string): string {
  const cleanMime = mimeType.trim().toLowerCase().split(';')[0].trim();
  if (isExecutableOrActiveWebFile(cleanMime, fileName)) {
    return 'application/octet-stream';
  }
  if (cleanMime) return cleanMime;
  const ext = getFileExtension(fileName);
  const inferred = ext ? EXTENSION_TO_MIME[ext] : undefined;
  if (inferred && !ACTIVE_WEB_MIME_TYPES.has(inferred)) {
    return inferred;
  }
  return 'application/octet-stream';
}

export function classifyAttachmentKind(
  mimeType: string,
  fileName: string,
): ChatAttachmentKind {
  const mime = mimeType.trim().toLowerCase().split(';')[0].trim();
  const ext = getFileExtension(fileName);

  // Sécurité : ne jamais traiter SVG ou HTML/JS comme image inline exécutable
  if (isExecutableOrActiveWebFile(mime, fileName)) {
    return 'code';
  }
  if (RASTER_IMAGE_EXTENSIONS.has(ext) || (RASTER_IMAGE_MIME_TYPES.has(mime) && !ext)) {
    return 'image';
  }
  if (VIDEO_EXTENSIONS.has(ext) || mime.startsWith('video/')) {
    return 'video';
  }
  if (AUDIO_EXTENSIONS.has(ext) || mime.startsWith('audio/')) {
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
  if (
    ARCHIVE_EXTENSIONS.has(ext) ||
    mime === 'application/zip' ||
    mime === 'application/x-zip-compressed' ||
    mime === 'application/x-rar-compressed' ||
    mime === 'application/vnd.rar' ||
    mime === 'application/x-7z-compressed' ||
    mime === 'application/gzip'
  ) {
    return 'archive';
  }
  if (
    CODE_EXTENSIONS.has(ext) ||
    mime === 'text/css' ||
    mime === 'application/sql' ||
    mime === 'application/x-sql' ||
    mime === 'text/x-sql' ||
    mime === 'application/json'
  ) {
    return 'code';
  }
  return 'file';
}

export function isSafePreviewableImageAttachment(
  attachment: Pick<ChatAttachment, 'kind' | 'mimeType' | 'name'>,
): boolean {
  if (attachment.kind !== 'image') return false;
  if (isExecutableOrActiveWebFile(attachment.mimeType, attachment.name)) {
    return false;
  }
  const ext = getFileExtension(attachment.name);
  const mime = attachment.mimeType.trim().toLowerCase().split(';')[0].trim();
  if (ext && !RASTER_IMAGE_EXTENSIONS.has(ext)) return false;
  if (mime && mime.startsWith('image/') && !RASTER_IMAGE_MIME_TYPES.has(mime)) return false;
  return true;
}

export function isSafePreviewableVideoAttachment(
  attachment: Pick<ChatAttachment, 'kind' | 'mimeType' | 'name'>,
): boolean {
  if (attachment.kind !== 'video') return false;
  if (isExecutableOrActiveWebFile(attachment.mimeType, attachment.name)) {
    return false;
  }
  const ext = getFileExtension(attachment.name);
  const mime = attachment.mimeType.trim().toLowerCase().split(';')[0].trim();
  return VIDEO_EXTENSIONS.has(ext) || mime.startsWith('video/');
}

export function validateChatFileSelection(file: {
  name: string;
  size: number;
  type: string;
}): { valid: boolean; error?: string } {
  const trimmedName = file.name.trim();
  if (!trimmedName || file.name.includes('\0')) {
    return {
      valid: false,
      error: 'Nom de fichier invalide.',
    };
  }
  if (!Number.isFinite(file.size) || file.size <= 0) {
    return {
      valid: false,
      error: `Le fichier « ${trimmedName} » est vide.`,
    };
  }
  if (file.size > MAX_CHAT_FILE_SIZE_BYTES) {
    return {
      valid: false,
      error: `Le fichier « ${trimmedName} » dépasse la limite de 250 Mo.`,
    };
  }
  return { valid: true };
}

/**
 * Validation avant upload vers le bucket privé `sunga-chat-files` :
 * - Bucket configuré avec `allowed_mime_types: null` (aucune liste MIME restrictive)
 * - Taille max : 250 Mo
 * - Formats courants, professionnels, archives, code et fichiers inconnus acceptés.
 */
export function validateRemoteChatFile(file: {
  name: string;
  size: number;
  type: string;
}): {
  valid: boolean;
  normalizedMimeType?: string;
  uploadContentType?: string;
  error?: string;
} {
  const trimmedName = file.name.trim();
  if (!trimmedName || file.name.includes('\0')) {
    return { valid: false, error: 'Nom de fichier invalide ou manquant.' };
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
      error: `Le fichier « ${trimmedName} » dépasse la limite de 250 Mo.`,
    };
  }
  const rawMime = file.type.trim().toLowerCase().split(';')[0].trim();
  const ext = getFileExtension(trimmedName);
  const normalizedMimeType =
    rawMime || (ext ? EXTENSION_TO_MIME[ext] : undefined) || 'application/octet-stream';
  const uploadContentType = resolveStorageUploadContentType(normalizedMimeType, trimmedName);

  return {
    valid: true,
    normalizedMimeType,
    uploadContentType,
  };
}

/**
 * Génère un nom de stockage sûr ASCII sans traversée de répertoire
 * tout en conservant le nom exact d'origine dans `message_attachments.file_name`.
 */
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
    lower.includes('data:text/html') ||
    lower.includes('data:image/svg+xml')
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
      return 'Document';
    case 'audio':
      return 'Audio';
    case 'archive':
      return 'Archive';
    case 'code':
      return 'Code';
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
 * - Aucun aperçu exécutable pour HTML, SVG, JS, ZIP ou fichiers binaires inconnus
 * - Aperçu sûr uniquement pour photos raster, vidéos et audios compatibles
 * - Data URL persistable <= 350 Ko ou URL locale légère sans charger 250 Mo en RAM.
 */
export async function prepareLocalAttachment(
  file: File,
): Promise<{ attachment?: ChatAttachment; error?: string }> {
  const check = validateChatFileSelection(file);
  if (!check.valid) {
    return { error: check.error };
  }

  const normalizedMime = file.type.trim().toLowerCase() || 'application/octet-stream';
  const kind = classifyAttachmentKind(normalizedMime, file.name);
  const canGenerateSafeMediaPreview =
    (kind === 'image' && !isExecutableOrActiveWebFile(normalizedMime, file.name)) ||
    kind === 'video' ||
    kind === 'audio';

  let previewUrl: string | undefined;
  let persistedLocally = false;

  if (canGenerateSafeMediaPreview) {
    if (file.size <= MAX_PERSISTED_DATA_URL_BYTES) {
      previewUrl = await readFileAsDataUrl(file);
      persistedLocally = Boolean(previewUrl);
    }

    if (!previewUrl && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
      previewUrl = URL.createObjectURL(file);
      persistedLocally = false;
    }
  }

  return {
    attachment: {
      id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: file.name,
      size: file.size,
      mimeType: normalizedMime,
      kind,
      previewUrl,
      persistedLocally,
      uploadStatus: 'local_only',
    },
  };
}
