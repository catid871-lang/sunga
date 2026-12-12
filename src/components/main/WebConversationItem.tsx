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
  const hasUnread = conversation.unreadCount > 0;

  return (
    <button
      type="button"
      onClick={() => onSelect(conversation)}
      className={`flex min-h-[78px] w-full cursor-pointer items-center gap-3.5 rounded-2xl border-[1.5px] p-4 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7900] ${
        active
          ? 'border-[#FF7900] bg-[#FF7900]/[0.08]'
          : hasUnread
            ? 'border-[#FF7900] bg-[#FFFFFF] hover:bg-[#F2F2F2]'
            : 'border-[#D9D9D9] bg-[#FFFFFF] hover:border-[#FF7900]'
      }`}
    >
      <div className="relative flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-2xl border-[1.5px] border-[#D9D9D9] bg-[#000000] text-[1.125rem] font-bold text-[#FFFFFF]">
        {conversation.initials}
        {conversation.isOnline ? (
          <span
            aria-label="En ligne (démo)"
            className="absolute -right-0.5 -bottom-0.5 h-3.5 w-3.5 rounded-full border-2 border-[#FFFFFF] bg-[#FF7900]"
          />
        ) : null}
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <span className="truncate text-[1.0625rem] font-bold text-[#000000]">
            {conversation.participantName}
          </span>
          <span className="shrink-0 text-[0.875rem] font-medium text-[#737373]">
            {conversation.lastTime}
          </span>
        </div>

        <p className="truncate text-[0.9375rem] font-bold text-[#FF7900]">
          {conversation.participantRole}
        </p>

        <div className="mt-1 flex items-center justify-between gap-2">
          <p
            className={`truncate text-[0.9375rem] ${
              hasUnread ? 'font-medium text-[#000000]' : 'text-[#4D4D4D]'
            }`}
          >
            {conversation.lastMessage}
          </p>
          {hasUnread ? (
            <span className="flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full border border-[#FFFFFF] bg-[#FF7900] px-1.5 text-[0.8125rem] font-bold text-[#FFFFFF]">
              {conversation.unreadCount}
            </span>
          ) : null}
        </div>
      </div>
    </button>
  );
};
