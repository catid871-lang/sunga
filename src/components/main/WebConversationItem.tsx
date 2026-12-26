import React, { useEffect, useRef, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  CheckCheck,
  FileText,
  Film,
  Image as ImageIcon,
  Mic,
  MoreVertical,
  Paperclip,
  Trash2,
} from 'lucide-react';
import { ChatAttachmentKind } from '../../chat/chatTypes';
import { DemoConversation } from '../../data/sungaMockData';
import { getConversationLastMessagePreview } from '../../utils/sungaLogic';
import { UserDisplayName } from '../UserDisplayName';

interface WebConversationItemProps {
  conversation: DemoConversation;
  active?: boolean;
  menuOpenUpward?: boolean;
  onSelect: (conversation: DemoConversation) => void;
  onMarkAsRead?: (conversationId: string) => void;
  onToggleArchive?: (conversationId: string, archived: boolean) => void;
  onRequestDelete?: (conversation: DemoConversation) => void;
}

function renderPreviewIcon(kind?: ChatAttachmentKind) {
  const cls = 'h-3.5 w-3.5 shrink-0 text-[#6E6E6E] dark:text-[#A3A3A3]';
  switch (kind) {
    case 'image':
      return <ImageIcon className={cls} aria-hidden="true" />;
    case 'video':
      return <Film className={cls} aria-hidden="true" />;
    case 'pdf':
    case 'word':
      return <FileText className={cls} aria-hidden="true" />;
    case 'audio':
      return <Mic className={cls} aria-hidden="true" />;
    default:
      return <Paperclip className={cls} aria-hidden="true" />;
  }
}

export const WebConversationItem: React.FC<WebConversationItemProps> = ({
  conversation,
  active = false,
  menuOpenUpward = false,
  onSelect,
  onMarkAsRead,
  onToggleArchive,
  onRequestDelete,
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setImgFailed(false);
  }, [conversation.id, conversation.avatarUrl]);

  const hasUnread = conversation.unreadCount > 0;
  const isArchived = Boolean(conversation.isArchived);
  const showOnlineDot =
    conversation.availabilityKnown === true && conversation.isOnline === true;
  const preview = getConversationLastMessagePreview(conversation);
  const hasContextActions = Boolean(
    (hasUnread && onMarkAsRead) || onToggleArchive || onRequestDelete,
  );

  useEffect(() => {
    if (!menuOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(event.target as Node)
      ) {
        setMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

  return (
    <div
      className={`relative flex w-full items-center gap-2.5 py-2.5 transition-colors ${
        active
          ? 'bg-[#FFF4EB]/60 dark:bg-[#241B14]/70'
          : 'bg-[#FFFFFF] dark:bg-[#151515] hover:bg-[#F6F6F6]/70 dark:hover:bg-[#1E1E1E]'
      }`}
    >
      <button
        type="button"
        onClick={() => onSelect(conversation)}
        className="flex min-h-[56px] min-w-0 flex-1 cursor-pointer items-center gap-3 py-0.5 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7A00]"
      >
        <div className="relative h-12 w-12 shrink-0">
          <div className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-full bg-[#151515] dark:bg-[#2A2A2A] text-[0.9375rem] font-bold text-[#FFFFFF]">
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
              className="absolute right-0 bottom-0 h-3 w-3 rounded-full border-2 border-[#FFFFFF] dark:border-[#151515] bg-[#FF7A00]"
            />
          ) : null}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-2">
            <UserDisplayName
              name={conversation.participantName}
              isVerified={conversation.isVerified}
              size="sm"
            />
            <span
              className={`shrink-0 text-[0.72rem] tabular-nums ${
                hasUnread
                  ? 'font-semibold text-[#FF7A00]'
                  : 'font-normal text-[#6E6E6E] dark:text-[#A3A3A3]'
              }`}
            >
              {conversation.lastTime}
            </span>
          </div>

          <div className="mt-0.5 flex items-center justify-between gap-2">
            <p
              className={`flex min-w-0 flex-1 items-center gap-1 text-[0.8125rem] leading-snug ${
                hasUnread
                  ? 'font-medium text-[#151515] dark:text-[#E5E5E5]'
                  : 'text-[#6E6E6E] dark:text-[#A3A3A3]'
              }`}
            >
              {preview.isAttachment ? renderPreviewIcon(preview.attachmentKind) : null}
              <span className="block min-w-0 truncate">{preview.text}</span>
            </p>

            {hasUnread ? (
              <span
                aria-label={`${conversation.unreadCount} non lus`}
                className="inline-flex h-[18px] min-w-[18px] shrink-0 items-center justify-center rounded-full bg-[#FF7A00] px-1 text-[0.65rem] font-bold leading-none text-[#FFFFFF]"
              >
                {conversation.unreadCount > 9 ? '9+' : conversation.unreadCount}
              </span>
            ) : null}
          </div>
        </div>
      </button>

      {hasContextActions ? (
        <div ref={menuContainerRef} className="relative shrink-0">
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            aria-label={`Actions pour ${conversation.participantName}`}
            className="flex h-9 w-8 cursor-pointer items-center justify-center rounded-full text-[#6E6E6E] dark:text-[#A3A3A3] transition-colors hover:bg-[#F6F6F6] dark:hover:bg-[#242424] hover:text-[#151515] dark:hover:text-[#FFFFFF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7A00]"
          >
            <MoreVertical className="h-4 w-4" aria-hidden="true" />
          </button>

          {menuOpen ? (
            <div
              role="menu"
              aria-label={`Options de discussion avec ${conversation.participantName}`}
              className={`absolute right-0 z-30 w-48 rounded-xl border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#1E1E1E] py-1 shadow-lg ${
                menuOpenUpward ? 'bottom-full mb-1' : 'top-full mt-1'
              }`}
            >
              {hasUnread && onMarkAsRead ? (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onMarkAsRead(conversation.id);
                  }}
                  className="flex w-full cursor-pointer items-center gap-2.5 px-3.5 py-2.5 text-left text-[0.8125rem] font-medium text-[#151515] dark:text-[#FFFFFF] transition-colors hover:bg-[#F6F6F6] dark:hover:bg-[#2A2A2A]"
                >
                  <CheckCheck className="h-4 w-4 shrink-0 text-[#FF7A00]" aria-hidden="true" />
                  <span>Marquer comme lu</span>
                </button>
              ) : null}

              {onToggleArchive ? (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onToggleArchive(conversation.id, !isArchived);
                  }}
                  className="flex w-full cursor-pointer items-center gap-2.5 px-3.5 py-2.5 text-left text-[0.8125rem] font-medium text-[#151515] dark:text-[#FFFFFF] transition-colors hover:bg-[#F6F6F6] dark:hover:bg-[#2A2A2A]"
                >
                  {isArchived ? (
                    <ArchiveRestore className="h-4 w-4 shrink-0 text-[#151515] dark:text-[#FFFFFF]" aria-hidden="true" />
                  ) : (
                    <Archive className="h-4 w-4 shrink-0 text-[#151515] dark:text-[#FFFFFF]" aria-hidden="true" />
                  )}
                  <span>{isArchived ? 'Désarchiver' : 'Archiver'}</span>
                </button>
              ) : null}

              {onRequestDelete ? (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onRequestDelete(conversation);
                  }}
                  className="flex w-full cursor-pointer items-center gap-2.5 px-3.5 py-2.5 text-left text-[0.8125rem] font-medium text-[#151515] dark:text-[#FFFFFF] transition-colors hover:bg-[#FFF4EB] dark:hover:bg-[#2A1E17] hover:text-[#FF7A00]"
                >
                  <Trash2 className="h-4 w-4 shrink-0 text-[#FF7A00]" aria-hidden="true" />
                  <span>Supprimer</span>
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
};
