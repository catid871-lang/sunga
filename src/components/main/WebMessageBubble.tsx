import React, { useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCheck,
  Clock,
  Download,
  File,
  FileAudio,
  FileText,
  Film,
  Image as ImageIcon,
  Languages,
  Reply,
} from 'lucide-react';
import {
  formatFileSize,
  getAttachmentKindLabel,
  isForbiddenChatPublicUrl,
} from '../../chat/chatAttachmentUtils';
import { formatDeliveryStatusLabel } from '../../chat/chatRules';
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
  onPreviewImage?: (attachment: ChatAttachment) => void;
  onReply?: (message: ChatMessage) => void;
  onRequestSignedUrl?: (attachment: ChatAttachment) => void;
}

export const WebMessageBubble: React.FC<WebMessageBubbleProps> = ({
  message,
  translation = null,
  onPreviewImage,
  onReply,
  onRequestSignedUrl,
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

  const renderDeliveryIcon = () => {
    if (!isMe) return null;
    const status = message.deliveryStatus;
    if (!status) return null;

    const label = formatDeliveryStatusLabel(status);
    return (
      <span
        className="inline-flex items-center"
        title={label}
        aria-label={label}
      >
        {status === 'read_local' || status === 'read_by_peer' ? (
          <CheckCheck className="h-3 w-3" aria-hidden="true" />
        ) : status === 'sending' ? (
          <Clock className="h-3 w-3" aria-hidden="true" />
        ) : status === 'failed' ? (
          <AlertCircle className="h-3 w-3" aria-hidden="true" />
        ) : (
          <Check className="h-3 w-3" aria-hidden="true" />
        )}
      </span>
    );
  };

  return (
    <div className={`group flex items-end gap-1.5 ${isMe ? 'justify-end' : 'justify-start'}`}>
      {isMe && onReply && !message.deletedAt ? (
        <button
          type="button"
          onClick={() => onReply(message)}
          aria-label="Répondre à ce message"
          className="mb-1 flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#6E6E6E] opacity-0 transition-opacity hover:bg-[#F3F3F3] hover:text-[#FF7A00] focus:opacity-100 group-hover:opacity-100 dark:text-[#A3A3A3] dark:hover:bg-[#242424]"
        >
          <Reply className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      ) : null}

      <div
        className={`w-fit max-w-[80%] rounded-[18px] px-3 py-1.5 sm:max-w-[70%] lg:max-w-[65%] ${
          isMe
            ? 'rounded-ee-[5px] bg-[#FF7A00] text-[#FFFFFF]'
            : 'rounded-es-[5px] bg-[#F3F3F3] dark:bg-[#242424] text-[#151515] dark:text-[#FFFFFF]'
        }`}
      >
        {message.replyPreview ? (
          <div
            className={`mb-1.5 rounded-xl border-s-2 px-2.5 py-1 text-[0.75rem] ${
              isMe
                ? 'border-[#FFFFFF]/80 bg-[#151515]/15 text-[#FFFFFF]/95'
                : 'border-[#FF7A00] bg-[#FFFFFF]/80 text-[#4A4A4A] dark:bg-[#1B1B1B] dark:text-[#D4D4D4]'
            }`}
          >
            <p className="font-bold">{message.replyPreview.senderLabel}</p>
            <p className="truncate opacity-90">{message.replyPreview.text}</p>
          </div>
        ) : null}

        {attachments.length > 0 ? (
          <div className={message.text ? 'mb-1.5 space-y-1.5' : 'space-y-1.5'}>
            {attachments.map((att) => (
              <AttachmentBubbleCard
                key={att.id}
                attachment={att}
                isMe={isMe}
                onPreviewImage={onPreviewImage}
                onRequestSignedUrl={onRequestSignedUrl}
              />
            ))}
          </div>
        ) : null}

        {message.text ? (
          <div className="flow-root whitespace-pre-wrap break-words text-[1rem] leading-[1.375]">
            <span className={message.deletedAt ? 'italic opacity-75' : ''}>
              {displayedContent.text}
            </span>
            <span
              className={`float-end ms-2.5 mt-[6px] inline-flex items-center gap-1 text-[0.6875rem] leading-none font-medium select-none ${
                isMe ? 'text-[#FFFFFF]/95' : 'text-[#595959] dark:text-[#A3A3A3]'
              }`}
            >
              <span>{message.timestamp}</span>
              {renderDeliveryIcon()}
            </span>
          </div>
        ) : (
          <div
            className={`mt-1 flex items-center justify-end gap-1 text-[0.6875rem] leading-none font-medium select-none ${
              isMe ? 'text-[#FFFFFF]/95' : 'text-[#595959] dark:text-[#A3A3A3]'
            }`}
          >
            <span>{message.timestamp}</span>
            {renderDeliveryIcon()}
          </div>
        )}

        {displayedContent.canToggleOriginal && !message.deletedAt ? (
          <div
            className={`mt-1 flex items-center gap-1.5 border-t pt-1 text-[0.6875rem] leading-none ${
              isMe
                ? 'border-[#FFFFFF]/25 text-[#FFFFFF]/90'
                : 'border-[#E0E0E0] text-[#595959] dark:border-[#363636] dark:text-[#A3A3A3]'
            }`}
          >
            <Languages className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span>
              {displayedContent.isTranslated ? linguaCopy.translated : linguaCopy.original}
            </span>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => setShowOriginal((prev) => !prev)}
              className={`cursor-pointer font-semibold underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-1 ${
                isMe
                  ? 'text-[#FFFFFF] focus-visible:outline-[#FFFFFF]'
                  : 'text-[#FF7A00] focus-visible:outline-[#FF7A00]'
              }`}
            >
              {displayedContent.isTranslated
                ? linguaCopy.viewOriginal
                : linguaCopy.viewTranslation}
            </button>
          </div>
        ) : null}
      </div>

      {!isMe && onReply && !message.deletedAt ? (
        <button
          type="button"
          onClick={() => onReply(message)}
          aria-label="Répondre à ce message"
          className="mb-1 flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#6E6E6E] opacity-0 transition-opacity hover:bg-[#F3F3F3] hover:text-[#FF7A00] focus:opacity-100 group-hover:opacity-100 dark:text-[#A3A3A3] dark:hover:bg-[#242424]"
        >
          <Reply className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
};

const AttachmentBubbleCard: React.FC<{
  attachment: ChatAttachment;
  isMe: boolean;
  onPreviewImage?: (attachment: ChatAttachment) => void;
  onRequestSignedUrl?: (attachment: ChatAttachment) => void;
}> = ({ attachment, isMe, onPreviewImage, onRequestSignedUrl }) => {
  const cardSurface = isMe
    ? 'border-[#FFFFFF]/25 bg-[#151515]/15 text-[#FFFFFF]'
    : 'border-[#E5E5E5] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#1B1B1B] text-[#151515] dark:text-[#FFFFFF]';

  const rawUrl = attachment.signedUrl ?? attachment.previewUrl;
  const safeUrl = rawUrl && !isForbiddenChatPublicUrl(rawUrl) ? rawUrl : undefined;
  const canRequestPrivateUrl = Boolean(attachment.objectPath && onRequestSignedUrl);

  if (attachment.kind === 'image' && safeUrl) {
    return (
      <div className={`overflow-hidden rounded-xl border ${cardSurface}`}>
        <button
          type="button"
          onClick={() => onPreviewImage?.({ ...attachment, previewUrl: safeUrl })}
          aria-label={`Agrandir la photo ${attachment.name}`}
          className="block w-full cursor-pointer"
        >
          <img
            src={safeUrl}
            alt={attachment.name}
            className="max-h-56 w-full object-cover"
          />
        </button>
        <div className="flex items-center justify-between gap-2 px-2.5 py-1 text-[0.75rem]">
          <span className="truncate font-semibold">{attachment.name}</span>
          <span className="shrink-0 opacity-85">{formatFileSize(attachment.size)}</span>
        </div>
      </div>
    );
  }

  if (attachment.kind === 'video' && safeUrl) {
    return (
      <div className={`overflow-hidden rounded-xl border ${cardSurface}`}>
        <video
          src={safeUrl}
          controls
          playsInline
          preload="metadata"
          className="max-h-56 w-full bg-[#151515]"
        />
        <div className="flex items-center justify-between gap-2 px-2.5 py-1 text-[0.75rem]">
          <span className="truncate font-semibold">{attachment.name}</span>
          <span className="shrink-0 opacity-85">{formatFileSize(attachment.size)}</span>
        </div>
      </div>
    );
  }

  if (attachment.kind === 'audio' && safeUrl) {
    return (
      <div className={`space-y-1.5 rounded-xl border p-2 ${cardSurface}`}>
        <div className="flex items-center gap-2 text-[0.8125rem] font-semibold">
          <FileAudio className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="truncate">{attachment.name}</span>
        </div>
        <audio src={safeUrl} controls className="w-full max-w-[260px]" />
        <p className="text-[0.6875rem] opacity-80">
          {getAttachmentKindLabel(attachment.kind)} · {formatFileSize(attachment.size)}
        </p>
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
            : File;

  return (
    <div className={`flex items-center justify-between gap-2.5 rounded-xl border p-2 ${cardSurface}`}>
      <div className="flex min-w-0 items-center gap-2">
        <div
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
            isMe ? 'bg-[#FFFFFF]/20 text-[#FFFFFF]' : 'bg-[#FFF4EB] text-[#FF7A00]'
          }`}
        >
          <KindIcon className="h-4 w-4" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <p className="truncate text-[0.8125rem] font-semibold">{attachment.name}</p>
          <p className="truncate text-[0.6875rem] opacity-85">
            {getAttachmentKindLabel(attachment.kind)} · {formatFileSize(attachment.size)}
            {!safeUrl && !attachment.objectPath ? ' · Session locale expirée' : ''}
            {!safeUrl && attachment.objectPath ? ' · Lien privé sécurisé' : ''}
          </p>
        </div>
      </div>

      {safeUrl ? (
        <a
          href={safeUrl}
          download={attachment.name}
          aria-label={`Télécharger ${attachment.name}`}
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border ${
            isMe
              ? 'border-[#FFFFFF]/35 bg-[#FFFFFF]/15 text-[#FFFFFF] hover:bg-[#FFFFFF]/25'
              : 'border-[#E5E5E5] dark:border-[#333333] bg-[#F6F6F6] dark:bg-[#242424] text-[#151515] dark:text-[#FFFFFF] hover:border-[#FF7A00]'
          }`}
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
        </a>
      ) : canRequestPrivateUrl ? (
        <button
          type="button"
          onClick={() => onRequestSignedUrl?.(attachment)}
          aria-label={`Charger le lien sécurisé pour ${attachment.name}`}
          className={`flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full border ${
            isMe
              ? 'border-[#FFFFFF]/35 bg-[#FFFFFF]/15 text-[#FFFFFF] hover:bg-[#FFFFFF]/25'
              : 'border-[#E5E5E5] dark:border-[#333333] bg-[#F6F6F6] dark:bg-[#242424] text-[#151515] dark:text-[#FFFFFF] hover:border-[#FF7A00]'
          }`}
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
};

