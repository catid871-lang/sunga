import React from 'react';
import {
  Check,
  CheckCheck,
  Download,
  File,
  FileAudio,
  FileText,
  Film,
  Image as ImageIcon,
} from 'lucide-react';
import { formatFileSize, getAttachmentKindLabel } from '../../chat/chatAttachmentUtils';
import { ChatAttachment } from '../../chat/chatTypes';
import { ChatMessage } from '../../data/sungaMockData';

interface WebMessageBubbleProps {
  message: ChatMessage;
  onPreviewImage?: (attachment: ChatAttachment) => void;
}

export const WebMessageBubble: React.FC<WebMessageBubbleProps> = ({
  message,
  onPreviewImage,
}) => {
  const isMe = message.sender === 'me';
  const attachments = message.attachments ?? [];

  const renderDeliveryIcon = () => {
    if (!isMe) return null;
    const isRead = message.deliveryStatus === 'read_local';
    return (
      <span
        className="inline-flex items-center"
        title={isRead ? 'Lu (local)' : 'Envoyé (local)'}
        aria-label={isRead ? 'Lu localement' : 'Envoyé localement'}
      >
        {isRead ? (
          <CheckCheck className="h-3 w-3" aria-hidden="true" />
        ) : (
          <Check className="h-3 w-3" aria-hidden="true" />
        )}
      </span>
    );
  };

  return (
    <div className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}>
      <div
        className={`w-fit max-w-[80%] rounded-[18px] px-3 py-1.5 sm:max-w-[70%] lg:max-w-[65%] ${
          isMe
            ? 'rounded-ee-[5px] bg-[#FF7A00] text-[#FFFFFF]'
            : 'rounded-es-[5px] bg-[#F3F3F3] dark:bg-[#242424] text-[#151515] dark:text-[#FFFFFF]'
        }`}
      >
        {attachments.length > 0 ? (
          <div className={message.text ? 'mb-1.5 space-y-1.5' : 'space-y-1.5'}>
            {attachments.map((att) => (
              <AttachmentBubbleCard
                key={att.id}
                attachment={att}
                isMe={isMe}
                onPreviewImage={onPreviewImage}
              />
            ))}
          </div>
        ) : null}

        {message.text ? (
          <div className="flow-root whitespace-pre-wrap break-words text-[1rem] leading-[1.375]">
            <span>{message.text}</span>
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
      </div>
    </div>
  );
};

const AttachmentBubbleCard: React.FC<{
  attachment: ChatAttachment;
  isMe: boolean;
  onPreviewImage?: (attachment: ChatAttachment) => void;
}> = ({ attachment, isMe, onPreviewImage }) => {
  const cardSurface = isMe
    ? 'border-[#FFFFFF]/25 bg-[#151515]/15 text-[#FFFFFF]'
    : 'border-[#E5E5E5] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#1B1B1B] text-[#151515] dark:text-[#FFFFFF]';

  if (attachment.kind === 'image' && attachment.previewUrl) {
    return (
      <div className={`overflow-hidden rounded-xl border ${cardSurface}`}>
        <button
          type="button"
          onClick={() => onPreviewImage?.(attachment)}
          aria-label={`Agrandir la photo ${attachment.name}`}
          className="block w-full cursor-pointer"
        >
          <img
            src={attachment.previewUrl}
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

  if (attachment.kind === 'video' && attachment.previewUrl) {
    return (
      <div className={`overflow-hidden rounded-xl border ${cardSurface}`}>
        <video
          src={attachment.previewUrl}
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

  if (attachment.kind === 'audio' && attachment.previewUrl) {
    return (
      <div className={`space-y-1.5 rounded-xl border p-2 ${cardSurface}`}>
        <div className="flex items-center gap-2 text-[0.8125rem] font-semibold">
          <FileAudio className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="truncate">{attachment.name}</span>
        </div>
        <audio src={attachment.previewUrl} controls className="w-full max-w-[260px]" />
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
            {!attachment.previewUrl ? ' · Session locale expirée' : ''}
          </p>
        </div>
      </div>

      {attachment.previewUrl ? (
        <a
          href={attachment.previewUrl}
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
      ) : null}
    </div>
  );
};
