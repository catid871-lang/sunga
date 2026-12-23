import { ChatAttachment, ChatAttachmentKind } from './chatTypes';

export const MAX_CHAT_FILE_SIZE_BYTES = 25 * 1024 * 1024; // 25 Mo en session locale
export const MAX_PERSISTED_DATA_URL_BYTES = 350 * 1024; // 350 Ko pour préserver le quota localStorage

export const ALLOWED_CHAT_FILE_ACCEPT =
  'image/*,video/*,audio/*,.pdf,.doc,.docx,.txt,.csv,.xls,.xlsx,.odt,.rtf';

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
]);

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

  if (mime.startsWith('image/') || ['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg'].includes(ext)) {
    return 'image';
  }
  if (mime.startsWith('video/') || ['mp4', 'webm', 'mov', 'm4v'].includes(ext)) {
    return 'video';
  }
  if (mime.startsWith('audio/') || ['mp3', 'wav', 'ogg', 'm4a', 'aac', 'webm'].includes(ext)) {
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
    },
  };
}
