import React from 'react';
import { DemoConversation } from '../../data/sungaMockData';

interface WebConversationItemProps {
  conversation: DemoConversation;
  active?: boolean;
  onSelect: (conversation: DemoConversation) => void;
}

export const WebConversationItem: React.FC<WebConversationItemProps> = ({
  conversation,
  active = false,
  onSelect,
}) => {
  return (
    <button
      type="button"
      onClick={() => onSelect(conversation)}
      className={`flex min-h-[72px] w-full cursor-pointer items-center gap-3 rounded-2xl border p-3.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#087FF5] ${
        active
          ? 'border-[#087FF5] bg-[#087FF5]/[0.14]'
          : 'border-[#343B5C]/80 bg-[#05091F]/80 hover:border-[#087FF5]/60'
      }`}
    >
      <div className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-[#087FF5]/45 bg-[#1426A8] text-[15px] font-bold text-[#F5F7FF]">
        {conversation.initials}
        {conversation.isOnline ? (
          <span
            aria-label="En ligne (démo)"
            className="absolute -right-0.5 -bottom-0.5 h-3 w-3 rounded-full border-2 border-[#05091F] bg-[#087FF5]"
          />
        ) : null}
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <span className="truncate text-[15px] font-bold text-[#F5F7FF]">
            {conversation.participantName}
          </span>
          <span className="shrink-0 text-[11.5px] text-[#F5F7FF]/55">
            {conversation.lastTime}
          </span>
        </div>

        <p className="truncate text-[12px] font-medium text-[#087FF5]">
          {conversation.participantRole}
        </p>

        <div className="mt-1 flex items-center justify-between gap-2">
          <p className="truncate text-[13px] text-[#F5F7FF]/70">
            {conversation.lastMessage}
          </p>
          {conversation.unreadCount > 0 ? (
            <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-[#087FF5] px-1.5 text-[11px] font-bold text-[#F5F7FF]">
              {conversation.unreadCount}
            </span>
          ) : null}
        </div>
      </div>
    </button>
  );
};
