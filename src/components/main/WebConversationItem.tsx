import React, { useEffect, useRef, useState } from 'react';
import {
  FileArchive,
  FileCode,
  FileText,
  Film,
  Image as ImageIcon,
  Mic,
  Paperclip,
} from 'lucide-react';
import { getConversationListOutboundStatus } from '../../chat/chatRules';
import { ChatAttachmentKind } from '../../chat/chatTypes';
import { DemoConversation } from '../../data/sungaMockData';
import { getConversationLastMessagePreview } from '../../utils/sungaLogic';
import { SungaPulseActivity } from '../../chat/sungaPulse';
import { SungaPulseListPreview } from '../chat/SungaPulseIndicator';
import { UserDisplayName } from '../UserDisplayName';

export interface ConversationCayoAiBadge {
  label: string;
  tone: 'active' | 'handoff' | 'muted';
}

interface WebConversationItemProps {
  conversation: DemoConversation;
  active?: boolean;
  showDivider?: boolean;
  isTyping?: boolean;
  pulseActivity?: SungaPulseActivity;
  cayoAiBadge?: ConversationCayoAiBadge | null;
  onSelect: (conversation: DemoConversation) => void;
  onOpenContextMenu?: (conversation: DemoConversation) => void;
}

const LONG_PRESS_DURATION_MS = 480;
const LONG_PRESS_MOVE_THRESHOLD_PX = 10;

function renderPreviewIcon(kind?: ChatAttachmentKind, unread = false) {
  const cls = `h-3.5 w-3.5 shrink-0 ${
    unread ? 'text-[#151515] dark:text-[#FFFFFF]' : 'text-[#6E6E6C] dark:text-[#A3A3A0]'
  }`;
  switch (kind) {
    case 'image':
      return <ImageIcon className={cls} aria-hidden="true" />;
    case 'video':
      return <Film className={cls} aria-hidden="true" />;
    case 'pdf':
    case 'word':
      return <FileText className={cls} aria-hidden="true" />;
    case 'archive':
      return <FileArchive className={cls} aria-hidden="true" />;
    case 'code':
      return <FileCode className={cls} aria-hidden="true" />;
    case 'audio':
      return <Mic className={cls} aria-hidden="true" />;
    default:
      return <Paperclip className={cls} aria-hidden="true" />;
  }
}

export const WebConversationItem: React.FC<WebConversationItemProps> = ({
  conversation,
  active = false,
  showDivider = true,
  isTyping = false,
  pulseActivity,
  cayoAiBadge = null,
  onSelect,
  onOpenContextMenu,
}) => {
  const effectivePulseActivity: SungaPulseActivity =
    pulseActivity ?? (isTyping ? 'typing' : 'idle');
  const [imgFailed, setImgFailed] = useState(false);
  const [isPressing, setIsPressing] = useState(false);
  const longPressTimerRef = useRef<number | null>(null);
  const longPressTriggeredRef = useRef(false);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    setImgFailed(false);
  }, [conversation.id, conversation.avatarUrl]);

  useEffect(() => {
    return () => {
      if (longPressTimerRef.current !== null) {
        window.clearTimeout(longPressTimerRef.current);
      }
    };
  }, []);

  const clearLongPressTimer = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const handleTouchStart = (event: React.TouchEvent<HTMLButtonElement>) => {
    setIsPressing(true);
    longPressTriggeredRef.current = false;
    if (!onOpenContextMenu || event.touches.length !== 1) return;

    const touch = event.touches[0];
    touchStartRef.current = { x: touch.clientX, y: touch.clientY };
    clearLongPressTimer();
    longPressTimerRef.current = window.setTimeout(() => {
      longPressTriggeredRef.current = true;
      setIsPressing(false);
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        try {
          navigator.vibrate(12);
        } catch {
          // Vibration non supportée ou bloquée
        }
      }
      onOpenContextMenu(conversation);
    }, LONG_PRESS_DURATION_MS);
  };

  const handleTouchMove = (event: React.TouchEvent<HTMLButtonElement>) => {
    if (!touchStartRef.current || event.touches.length !== 1) return;
    const touch = event.touches[0];
    const dx = Math.abs(touch.clientX - touchStartRef.current.x);
    const dy = Math.abs(touch.clientY - touchStartRef.current.y);
    if (dx > LONG_PRESS_MOVE_THRESHOLD_PX || dy > LONG_PRESS_MOVE_THRESHOLD_PX) {
      clearLongPressTimer();
      setIsPressing(false);
    }
  };

  const handleTouchEndOrCancel = () => {
    clearLongPressTimer();
    setIsPressing(false);
    touchStartRef.current = null;
  };

  const handleClick = () => {
    if (longPressTriggeredRef.current) {
      longPressTriggeredRef.current = false;
      return;
    }
    onSelect(conversation);
  };

  const handleContextMenu = (event: React.MouseEvent<HTMLButtonElement>) => {
    if (!onOpenContextMenu) return;
    event.preventDefault();
    clearLongPressTimer();
    setIsPressing(false);
    onOpenContextMenu(conversation);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (!onOpenContextMenu) return;
    if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) {
      event.preventDefault();
      onOpenContextMenu(conversation);
    }
  };

  const hasUnread = conversation.unreadCount > 0;
  const showOnlineDot =
    conversation.availabilityKnown === true && conversation.isOnline === true;
  const preview = getConversationLastMessagePreview(conversation);
  const outboundStatus = getConversationListOutboundStatus(conversation);

  const rowBgClass = isPressing
    ? 'bg-[#F2F2F0] dark:bg-[#222220]'
    : active
      ? 'bg-[#F7F7F5] dark:bg-[#1D1D1B]'
      : 'bg-[#FFFFFF] dark:bg-[#151515] hover:bg-[#FAFAFA] dark:hover:bg-[#1A1A19] active:bg-[#F2F2F0] dark:active:bg-[#222220]';

  return (
    <div className="bg-[#FFFFFF] dark:bg-[#151515]">
      <button
        type="button"
        onClick={handleClick}
        onContextMenu={handleContextMenu}
        onKeyDown={handleKeyDown}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEndOrCancel}
        onTouchCancel={handleTouchEndOrCancel}
        onPointerDown={(e) => {
          if (e.pointerType !== 'touch') setIsPressing(true);
        }}
        onPointerUp={() => setIsPressing(false)}
        onPointerCancel={() => setIsPressing(false)}
        onPointerLeave={() => setIsPressing(false)}
        className={`sunga-no-callout flex h-[76px] min-h-[76px] w-full cursor-pointer items-center gap-3.5 px-4 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#FF7A00] sm:px-5 ${rowBgClass}`}
      >
        <div className="relative h-14 w-14 shrink-0">
          <div className="flex h-14 w-14 items-center justify-center overflow-hidden rounded-full bg-[#151515] text-[17px] font-bold text-[#FFFFFF] dark:bg-[#2A2A28]">
            {conversation.avatarUrl && !imgFailed ? (
              <img
                src={conversation.avatarUrl}
                alt={conversation.participantName}
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="h-full w-full object-cover"
              />
            ) : (
              <span>{conversation.initials}</span>
            )}
          </div>
          {showOnlineDot ? (
            <span
              aria-label="Disponible"
              title="Disponible"
              className="absolute right-0 bottom-0 h-3.5 w-3.5 rounded-full border-2 border-[#FFFFFF] bg-[#FF7A00] dark:border-[#151515]"
            />
          ) : null}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-2.5">
            <div className="flex min-w-0 flex-1 items-center gap-1.5">
              <UserDisplayName
                name={conversation.participantName}
                isVerified={conversation.isVerified}
                size="md"
                badgeSize="sm"
                className="max-w-full min-w-0 flex-nowrap"
                nameClassName="!text-[17px] !leading-[1.25] !font-bold truncate"
              />
              {cayoAiBadge ? (
                <span
                  className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold leading-none ${
                    cayoAiBadge.tone === 'handoff'
                      ? 'bg-[#FF7A00] text-[#FFFFFF]'
                      : cayoAiBadge.tone === 'active'
                        ? 'bg-[#FFF4EB] text-[#D96500] dark:bg-[#2A1E13] dark:text-[#FFA24C]'
                        : 'bg-[#F3F3F0] text-[#6E6E6A] dark:bg-[#242422] dark:text-[#A3A3A0]'
                  }`}
                >
                  {cayoAiBadge.label}
                </span>
              ) : null}
            </div>
            <span
              className={`shrink-0 text-[13px] leading-none tabular-nums ${
                hasUnread
                  ? 'font-semibold text-[#FF7A00]'
                  : 'font-normal text-[#737370] dark:text-[#9E9E9B]'
              }`}
            >
              {conversation.lastTime}
            </span>
          </div>

          <div className="mt-1 flex items-center justify-between gap-2.5">
            {effectivePulseActivity !== 'idle' ? (
              <SungaPulseListPreview activity={effectivePulseActivity} />
            ) : (
              <p
                className={`flex min-w-0 flex-1 items-center gap-1 text-[14.5px] leading-[1.35] ${
                  hasUnread
                    ? 'font-bold text-[#151515] dark:text-[#FFFFFF]'
                    : 'font-normal text-[#6E6E6C] dark:text-[#A3A3A0]'
                }`}
              >
                {outboundStatus ? (
                  <span
                    className={`shrink-0 ${
                      outboundStatus.tone === 'failed'
                        ? 'font-semibold text-[#D93025] dark:text-[#F87171]'
                        : outboundStatus.tone === 'read'
                          ? 'font-semibold text-[#FF7A00]'
                          : 'font-medium text-[#6E6E6C] dark:text-[#A3A3A0]'
                    }`}
                  >
                    {outboundStatus.label} ·
                  </span>
                ) : null}
                {preview.isAttachment
                  ? renderPreviewIcon(preview.attachmentKind, hasUnread)
                  : null}
                <span className="block min-w-0 flex-1 truncate">{preview.text}</span>
              </p>
            )}

            {hasUnread ? (
              <span
                aria-label={`${conversation.unreadCount} non lus`}
                className="inline-flex h-[20px] min-w-[20px] shrink-0 items-center justify-center rounded-full bg-[#FF7A00] px-1.5 text-[11px] leading-none font-bold tabular-nums text-[#FFFFFF]"
              >
                {conversation.unreadCount > 99 ? '99+' : conversation.unreadCount}
              </span>
            ) : null}
          </div>
        </div>
      </button>

      {showDivider ? (
        <div
          aria-hidden="true"
          className="ml-[86px] h-px bg-[#ECECE9] sm:ml-[90px] dark:bg-[#262624]"
        />
      ) : null}
    </div>
  );
};
