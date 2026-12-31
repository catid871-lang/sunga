import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCheck,
  Download,
  File,
  FileArchive,
  FileAudio,
  FileCode,
  FileText,
  Film,
  Image as ImageIcon,
  Languages,
  Loader2,
  Reply,
  ThumbsDown,
  ThumbsUp,
  X,
} from 'lucide-react';
import {
  formatFileSize,
  getAttachmentKindLabel,
  isForbiddenChatPublicUrl,
  isSafePreviewableImageAttachment,
  isSafePreviewableVideoAttachment,
} from '../../chat/chatAttachmentUtils';
import { downloadChatAttachmentBlob } from '../../chat/supabaseChatAdapter';
import {
  formatMessageBubbleTime,
  shouldShowConfirmedReadReceipt,
} from '../../chat/chatRules';
import { ChatAttachment } from '../../chat/chatTypes';
import {
  MessageTranslation,
  getSungaLinguaCopy,
  resolveDisplayedMessageText,
} from '../../chat/sungaLingua';
import { useSungaI18n } from '../../i18n';
import { ChatMessage } from '../../data/sungaMockData';

interface WebMessageBubbleProps {
  message: ChatMessage;
  translation?: MessageTranslation | null;
  isSenderSwitch?: boolean;
  isCayoAiMessage?: boolean;
  cayoAiFeedbackRating?: 'helpful' | 'not_helpful' | null;
  onEvaluateCayoAi?: (message: ChatMessage, rating: 'helpful' | 'not_helpful') => void;
  onPreviewImage?: (attachment: ChatAttachment) => void;
  onReply?: (message: ChatMessage) => void;
  onRequestSignedUrl?: (attachment: ChatAttachment) => void;
  onRetryMessage?: (message: ChatMessage) => void;
  onCancelUpload?: (message: ChatMessage) => void;
  isNewlyArrived?: boolean;
}

export const WebMessageBubble: React.FC<WebMessageBubbleProps> = ({
  message,
  translation = null,
  isSenderSwitch = false,
  isCayoAiMessage = false,
  cayoAiFeedbackRating = null,
  onEvaluateCayoAi,
  onPreviewImage,
  onReply,
  onRequestSignedUrl,
  onRetryMessage,
  onCancelUpload,
  isNewlyArrived = false,
}) => {
  const isMe = message.sender === 'me';
  const attachments = message.attachments ?? [];
  const [showOriginal, setShowOriginal] = useState(false);
  const { language } = useSungaI18n();
  const linguaCopy = getSungaLinguaCopy(language);

  const displayedContent = resolveDisplayedMessageText({
    originalText: message.text,
    translation,
    showOriginal,
  });

  const timeLabel = formatMessageBubbleTime(message);
  const isReadByPeer = isMe && shouldShowConfirmedReadReceipt(message.deliveryStatus);
  const isSending = isMe && message.deliveryStatus === 'sending';
  const isFailed = isMe && message.deliveryStatus === 'failed';
  const canReply = Boolean(onReply && !message.deletedAt && !isSending && !isFailed);

  return (
    <div
      className={`group flex items-end gap-1.5 ${isMe ? 'justify-end' : 'justify-start'} ${
        isSenderSwitch ? 'mt-[10px]' : ''
      }`}
    >
      {isMe && canReply ? (
        <button
          type="button"
          onClick={() => onReply?.(message)}
          aria-label="Répondre à ce message"
          className="mb-1 flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#5f554d] opacity-0 transition-opacity hover:bg-[#FFFFFF]/80 hover:text-[#f5780a] focus:opacity-100 focus-visible:outline-[3px] focus-visible:outline-[#b85c17] group-hover:opacity-100 dark:text-[#CFC6BE] dark:hover:bg-[#242424]"
        >
          <Reply className="h-4 w-4" aria-hidden="true" />
        </button>
      ) : null}

      <div
        data-pulse-arrival={isNewlyArrived && !isMe ? 'true' : undefined}
        className={`${isNewlyArrived && !isMe ? 'sunga-pulse-arrival' : isMe ? 'sunga-chat-bubble-in' : ''} mb-[2px] w-fit min-w-0 max-w-[82%] rounded-[19px] px-[15px] pt-[11px] pb-[8px] text-[17px] leading-[1.45] shadow-[0_1px_2px_#5a2d0a22] [overflow-wrap:anywhere] ${
          isMe
            ? 'rounded-br-[5px] bg-[#171514] text-[#FFFFFF] dark:border dark:border-[#4A4038] dark:bg-[#14110F]'
            : 'rounded-bl-[5px] border border-[#ecd9c6] bg-[#FFFFFF] text-[#151210] dark:border-[#3A3530] dark:bg-[#262320] dark:text-[#FFFFFF]'
        }`}
      >
        {message.replyPreview ? (
          <div
            className={`mb-2 rounded-xl border-s-2 px-3 py-1.5 text-[13px] leading-snug ${
              isMe
                ? 'border-[#ffad5c] bg-[#FFFFFF]/12 text-[#FFFFFF]'
                : 'border-[#f5780a] bg-[#fff6ec] text-[#3a312a] dark:bg-[#262626] dark:text-[#E5E5E5]'
            }`}
          >
            <p className="font-bold">{message.replyPreview.senderLabel}</p>
            <p className="truncate font-medium opacity-90">{message.replyPreview.text}</p>
          </div>
        ) : null}

        {attachments.length > 0 ? (
          <div className={message.text ? 'mb-2 space-y-2' : 'space-y-2'}>
            {attachments.map((att) => (
              <AttachmentBubbleCard
                key={att.id}
                attachment={att}
                isMe={isMe}
                isMessageSending={isSending}
                onPreviewImage={onPreviewImage}
                onRequestSignedUrl={onRequestSignedUrl}
              />
            ))}
          </div>
        ) : null}

        {message.text ? (
          <div
            className={`whitespace-pre-wrap break-words [overflow-wrap:anywhere] ${
              message.deletedAt ? 'italic opacity-75' : ''
            }`}
          >
            {displayedContent.text}
          </div>
        ) : null}

        {displayedContent.canToggleOriginal && !message.deletedAt ? (
          <div
            className={`mt-2 flex flex-wrap items-center gap-1.5 border-t pt-1.5 text-[12px] leading-none font-medium ${
              isMe
                ? 'border-[#FFFFFF]/20 text-[#d9cfc7]'
                : 'border-[#ecd9c6] text-[#5f554d] dark:border-[#3A3A3A] dark:text-[#BDB5AE]'
            }`}
          >
            <Languages className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
              {displayedContent.isTranslated ? linguaCopy.translated : linguaCopy.original}
            </span>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => setShowOriginal((prev) => !prev)}
              className={`cursor-pointer font-bold underline-offset-2 hover:underline focus-visible:outline-[3px] focus-visible:outline-[#b85c17] rounded-full ${
                isMe ? 'text-[#ffad5c]' : 'text-[#b85c17] dark:text-[#ffad5c]'
              }`}
            >
              {displayedContent.isTranslated
                ? linguaCopy.viewOriginal
                : linguaCopy.viewTranslation}
            </button>
          </div>
        ) : null}

        <time
          dateTime={message.createdAt || undefined}
          className={`mt-[3px] flex items-center justify-end gap-1.5 text-[12px] leading-[1.3] tabular-nums select-none ${
            isMe ? 'text-[#d9cfc7]' : 'text-[#6f655d] dark:text-[#BDB5AE]'
          }`}
        >
          <span>{timeLabel}</span>
          {isSending ? (
            <>
              <span aria-label="Envoi en cours">· Envoi…</span>
              {onCancelUpload && attachments.length > 0 ? (
                <button
                  type="button"
                  onClick={() => onCancelUpload(message)}
                  aria-label="Annuler l’envoi du fichier"
                  className="inline-flex cursor-pointer items-center gap-0.5 rounded-full bg-[#FFFFFF]/15 px-2 py-0.5 text-[11px] font-bold text-[#ffad5c] hover:bg-[#FFFFFF]/25 focus-visible:outline-[3px] focus-visible:outline-[#b85c17]"
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                  <span>Annuler</span>
                </button>
              ) : null}
            </>
          ) : null}
          {isReadByPeer ? (
            <b
              className="inline-flex items-center gap-0.5 font-bold text-[#ffad5c]"
              aria-label="Lu"
            >
              <CheckCheck className="h-[13px] w-[13px]" aria-hidden="true" />
              <span>Lu</span>
            </b>
          ) : null}
          {isFailed ? (
            <button
              type="button"
              onClick={() => onRetryMessage?.(message)}
              aria-label="Échec d’envoi, réessayer"
              className="inline cursor-pointer rounded-full font-bold text-[#ffad5c] underline decoration-[#ffad5c]/80 underline-offset-2 hover:text-[#ffd2a6] focus-visible:outline-[3px] focus-visible:outline-[#b85c17]"
            >
              Échec · Réessayer
            </button>
          ) : null}
        </time>

        {isCayoAiMessage && onEvaluateCayoAi && !message.deletedAt ? (
          <div className="mt-1.5 flex items-center justify-between gap-2 border-t border-[#FFFFFF]/15 pt-1.5 text-[11px] text-[#d9cfc7]">
            <span className="font-semibold text-[#ffad5c]">
              {cayoAiFeedbackRating === 'helpful'
                ? 'Cayo AI · Utile'
                : cayoAiFeedbackRating === 'not_helpful'
                  ? 'Cayo AI · À améliorer'
                  : 'Cayo AI'}
            </span>
            <span className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => onEvaluateCayoAi(message, 'helpful')}
                aria-label="Marquer la réponse Cayo AI comme utile"
                className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-full hover:bg-[#FFFFFF]/15 hover:text-[#ffad5c]"
              >
                <ThumbsUp className="h-3 w-3" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => onEvaluateCayoAi(message, 'not_helpful')}
                aria-label="Corriger la réponse Cayo AI"
                className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-full hover:bg-[#FFFFFF]/15 hover:text-[#ffad5c]"
              >
                <ThumbsDown className="h-3 w-3" aria-hidden="true" />
              </button>
            </span>
          </div>
        ) : null}
      </div>

      {!isMe && canReply ? (
        <button
          type="button"
          onClick={() => onReply?.(message)}
          aria-label="Répondre à ce message"
          className="mb-1 flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#5f554d] opacity-0 transition-opacity hover:bg-[#FFFFFF]/80 hover:text-[#f5780a] focus:opacity-100 focus-visible:outline-[3px] focus-visible:outline-[#b85c17] group-hover:opacity-100 dark:text-[#CFC6BE] dark:hover:bg-[#242424]"
        >
          <Reply className="h-4 w-4" aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
};

function triggerBlobOrDataDownload(href: string, fileName: string): void {
  if (typeof document === 'undefined') return;
  const link = document.createElement('a');
  link.href = href;
  link.download = fileName;
  link.rel = 'noopener noreferrer';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

const AttachmentBubbleCard: React.FC<{
  attachment: ChatAttachment;
  isMe: boolean;
  isMessageSending: boolean;
  onPreviewImage?: (attachment: ChatAttachment) => void;
  onRequestSignedUrl?: (attachment: ChatAttachment) => void;
}> = ({ attachment, isMe, isMessageSending, onPreviewImage, onRequestSignedUrl }) => {
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [previewLoadFailed, setPreviewLoadFailed] = useState(false);
  const [requestingLink, setRequestingLink] = useState(false);
  const requestTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cardSurface = isMe
    ? 'border-[#FFFFFF]/20 bg-[#FFFFFF]/10 text-[#FFFFFF]'
    : 'border-[#ecd9c6] dark:border-[#333333] bg-[#fffaf5] dark:bg-[#1B1B1B] text-[#151210] dark:text-[#FFFFFF]';

  const rawUrl = attachment.signedUrl ?? attachment.previewUrl;
  const expiresAtMs = attachment.signedUrlExpiresAt
    ? Date.parse(attachment.signedUrlExpiresAt)
    : Number.NaN;
  const isSignedUrlExpired =
    Boolean(attachment.signedUrl) &&
    Number.isFinite(expiresAtMs) &&
    expiresAtMs <= Date.now();
  const safeUrl =
    rawUrl && !isForbiddenChatPublicUrl(rawUrl) && !isSignedUrlExpired
      ? rawUrl
      : undefined;
  const canRequestPrivateUrl = Boolean(attachment.objectPath && onRequestSignedUrl);
  const isUploading =
    isMessageSending &&
    (attachment.uploadStatus === 'uploading' || attachment.uploadStatus === 'pending_upload');
  const uploadPercent = Math.max(
    0,
    Math.min(100, Math.round(attachment.uploadProgress ?? 0)),
  );

  useEffect(() => {
    setPreviewLoadFailed(false);
    setDownloadError(null);
    if (requestTimerRef.current !== null) {
      clearTimeout(requestTimerRef.current);
      requestTimerRef.current = null;
    }
    setRequestingLink(false);
  }, [attachment.signedUrl, attachment.signedUrlExpiresAt]);

  useEffect(() => {
    return () => {
      if (requestTimerRef.current !== null) {
        clearTimeout(requestTimerRef.current);
      }
    };
  }, []);

  const handleRequestSignedLink = () => {
    if (!canRequestPrivateUrl || requestingLink) return;
    setRequestingLink(true);
    setDownloadError(null);
    onRequestSignedUrl?.(attachment);
    if (requestTimerRef.current !== null) {
      clearTimeout(requestTimerRef.current);
    }
    requestTimerRef.current = setTimeout(() => {
      requestTimerRef.current = null;
      setRequestingLink(false);
    }, 6000);
  };

  const handleSafeDownload = async () => {
    if (!safeUrl || downloading) return;
    setDownloadError(null);

    // Local blob: or data: preview
    if (safeUrl.startsWith('blob:') || safeUrl.startsWith('data:')) {
      triggerBlobOrDataDownload(safeUrl, attachment.name);
      return;
    }

    setDownloading(true);
    try {
      const { blob } = await downloadChatAttachmentBlob(safeUrl);
      const objectUrl = URL.createObjectURL(blob);
      triggerBlobOrDataDownload(objectUrl, attachment.name);
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 15000);
    } catch (err) {
      setDownloadError(
        err instanceof Error && err.message
          ? err.message
          : 'Erreur réseau lors du téléchargement.',
      );
    } finally {
      setDownloading(false);
    }
  };

  const renderDownloadError = (paddingClass = '') => {
    if (!downloadError) return null;
    return (
      <div className={`flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#ffad5c] ${paddingClass}`}>
        <span>{downloadError}</span>
        {canRequestPrivateUrl ? (
          <button
            type="button"
            onClick={handleRequestSignedLink}
            disabled={requestingLink}
            className="cursor-pointer font-semibold underline underline-offset-2 disabled:opacity-60"
          >
            {requestingLink ? 'Actualisation…' : 'Actualiser le lien'}
          </button>
        ) : null}
      </div>
    );
  };

  if (isSafePreviewableImageAttachment(attachment) && safeUrl && !previewLoadFailed) {
    return (
      <div className={`overflow-hidden rounded-xl border ${cardSurface}`}>
        <button
          type="button"
          onClick={() => onPreviewImage?.({ ...attachment, previewUrl: safeUrl })}
          aria-label={`Agrandir la photo ${attachment.name}`}
          className="block w-full cursor-pointer focus-visible:outline-[3px] focus-visible:outline-[#b85c17]"
        >
          <img
            src={safeUrl}
            alt={attachment.name}
            onError={() => setPreviewLoadFailed(true)}
            className="max-h-56 w-full object-cover"
          />
        </button>
        {isUploading ? (
          <UploadProgressBar
            percent={uploadPercent}
            uploadedBytes={attachment.uploadedBytes}
            totalBytes={attachment.size}
            isMe={isMe}
          />
        ) : null}
        <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 text-[12px]">
          <span className="truncate font-semibold">{attachment.name}</span>
          <div className="flex shrink-0 items-center gap-2">
            <span className="opacity-85">{formatFileSize(attachment.size)}</span>
            {!isUploading ? (
              <button
                type="button"
                onClick={() => void handleSafeDownload()}
                disabled={downloading}
                aria-label={`Télécharger ${attachment.name}`}
                className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-full hover:bg-[#FF7A00]/20 focus-visible:outline-[2px] focus-visible:outline-[#b85c17]"
              >
                {downloading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                )}
              </button>
            ) : null}
          </div>
        </div>
        {renderDownloadError('px-2.5 pb-1.5')}
      </div>
    );
  }

  if (isSafePreviewableVideoAttachment(attachment) && safeUrl && !previewLoadFailed) {
    return (
      <div className={`overflow-hidden rounded-xl border ${cardSurface}`}>
        <video
          src={safeUrl}
          controls
          playsInline
          preload="metadata"
          onError={() => setPreviewLoadFailed(true)}
          className="max-h-56 w-full bg-[#171514]"
        />
        {isUploading ? (
          <UploadProgressBar
            percent={uploadPercent}
            uploadedBytes={attachment.uploadedBytes}
            totalBytes={attachment.size}
            isMe={isMe}
          />
        ) : null}
        <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 text-[12px]">
          <span className="truncate font-semibold">{attachment.name}</span>
          <div className="flex shrink-0 items-center gap-2">
            <span className="opacity-85">{formatFileSize(attachment.size)}</span>
            {!isUploading ? (
              <button
                type="button"
                onClick={() => void handleSafeDownload()}
                disabled={downloading}
                aria-label={`Télécharger ${attachment.name}`}
                className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-full hover:bg-[#FF7A00]/20 focus-visible:outline-[2px] focus-visible:outline-[#b85c17]"
              >
                {downloading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                )}
              </button>
            ) : null}
          </div>
        </div>
        {renderDownloadError('px-2.5 pb-1.5')}
      </div>
    );
  }

  if (attachment.kind === 'audio' && safeUrl && !previewLoadFailed) {
    return (
      <div className={`space-y-1.5 rounded-xl border p-2 ${cardSurface}`}>
        <div className="flex items-center justify-between gap-2 text-[13px] font-semibold">
          <div className="flex min-w-0 items-center gap-2">
            <FileAudio className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="truncate">{attachment.name}</span>
          </div>
          {!isUploading ? (
            <button
              type="button"
              onClick={() => void handleSafeDownload()}
              disabled={downloading}
              aria-label={`Télécharger ${attachment.name}`}
              className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full hover:bg-[#FF7A00]/20"
            >
              {downloading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>
          ) : null}
        </div>
        <audio
          src={safeUrl}
          controls
          onError={() => setPreviewLoadFailed(true)}
          className="w-full max-w-[260px]"
        />
        {isUploading ? (
          <UploadProgressBar
            percent={uploadPercent}
            uploadedBytes={attachment.uploadedBytes}
            totalBytes={attachment.size}
            isMe={isMe}
          />
        ) : null}
        <p className="text-[11px] opacity-80">
          {getAttachmentKindLabel(attachment.kind)} · {formatFileSize(attachment.size)}
        </p>
        {renderDownloadError()}
      </div>
    );
  }

  const KindIcon =
    attachment.kind === 'image'
      ? ImageIcon
      : attachment.kind === 'video'
        ? Film
        : attachment.kind === 'audio'
          ? FileAudio
          : attachment.kind === 'pdf' || attachment.kind === 'word'
            ? FileText
            : attachment.kind === 'archive'
              ? FileArchive
              : attachment.kind === 'code'
                ? FileCode
                : File;

  return (
    <div className={`space-y-1.5 rounded-xl border p-2.5 ${cardSurface}`}>
      <div className="flex items-center justify-between gap-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <div
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
              isMe ? 'bg-[#ffad5c]/20 text-[#ffad5c]' : 'bg-[#FFF4EB] text-[#f5780a]'
            }`}
          >
            <KindIcon className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-[13px] font-semibold">{attachment.name}</p>
            <p className="truncate text-[11px] opacity-85">
              {getAttachmentKindLabel(attachment.kind)} · {formatFileSize(attachment.size)}
              {!safeUrl && !attachment.objectPath && !isUploading ? ' · Fichier prêt' : ''}
              {!safeUrl && attachment.objectPath && !isUploading
                ? isSignedUrlExpired || previewLoadFailed
                  ? ' · Lien expiré'
                  : ' · Lien privé sécurisé'
                : ''}
            </p>
          </div>
        </div>

        {safeUrl && !previewLoadFailed && !isUploading ? (
          <button
            type="button"
            onClick={() => void handleSafeDownload()}
            disabled={downloading}
            aria-label={`Télécharger ${attachment.name}`}
            className={`inline-flex h-8 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full border px-2.5 text-[11px] font-semibold focus-visible:outline-[3px] focus-visible:outline-[#b85c17] disabled:opacity-60 ${
              isMe
                ? 'border-[#FFFFFF]/30 bg-[#FFFFFF]/12 text-[#FFFFFF] hover:bg-[#FFFFFF]/22'
                : 'border-[#ecd9c6] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#242424] text-[#151210] dark:text-[#FFFFFF] hover:border-[#f5780a]'
            }`}
          >
            {downloading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>Télécharger</span>
          </button>
        ) : !isUploading && canRequestPrivateUrl ? (
          <button
            type="button"
            onClick={handleRequestSignedLink}
            disabled={requestingLink}
            aria-label={`Charger le lien sécurisé pour ${attachment.name}`}
            className={`inline-flex h-8 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full border px-2.5 text-[11px] font-semibold focus-visible:outline-[3px] focus-visible:outline-[#b85c17] disabled:opacity-60 ${
              isMe
                ? 'border-[#FFFFFF]/30 bg-[#FFFFFF]/12 text-[#FFFFFF] hover:bg-[#FFFFFF]/22'
                : 'border-[#ecd9c6] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#242424] text-[#151210] dark:text-[#FFFFFF] hover:border-[#f5780a]'
            }`}
          >
            {requestingLink ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{isSignedUrlExpired || previewLoadFailed ? 'Actualiser le lien' : 'Lien privé'}</span>
          </button>
        ) : null}
      </div>

      {isUploading ? (
        <UploadProgressBar
          percent={uploadPercent}
          uploadedBytes={attachment.uploadedBytes}
          totalBytes={attachment.size}
          isMe={isMe}
        />
      ) : null}

      {renderDownloadError()}
    </div>
  );
};

const UploadProgressBar: React.FC<{
  percent: number;
  uploadedBytes?: number;
  totalBytes: number;
  isMe: boolean;
}> = ({ percent, uploadedBytes, totalBytes, isMe }) => {
  const transferredLabel =
    typeof uploadedBytes === 'number' && uploadedBytes > 0
      ? `${formatFileSize(uploadedBytes)} / ${formatFileSize(totalBytes)}`
      : `${percent} %`;

  return (
    <div className="space-y-1 px-0.5 py-1">
      <div
        className={`h-1.5 w-full overflow-hidden rounded-full ${
          isMe ? 'bg-[#FFFFFF]/20' : 'bg-[#ecd9c6] dark:bg-[#333333]'
        }`}
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
      >
        <div
          className="h-full rounded-full bg-[#FF7A00] transition-all duration-150"
          style={{ width: `${percent}%` }}
        />
      </div>
      <div className="flex items-center justify-between text-[11px] opacity-85">
        <span>Transfert en cours…</span>
        <span className="tabular-nums font-semibold">
          {transferredLabel} ({percent} %)
        </span>
      </div>
    </div>
  );
};
