import React from 'react';
import { ChatMessage } from '../../data/sungaMockData';

interface WebMessageBubbleProps {
  message: ChatMessage;
}

export const WebMessageBubble: React.FC<WebMessageBubbleProps> = ({ message }) => {
  const isMe = message.sender === 'me';

  return (
    <div className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}>
      <div
        className={`max-w-[82%] rounded-2xl px-3.5 py-2.5 text-[14px] leading-5 text-[#F5F7FF] sm:max-w-[74%] ${
          isMe
            ? 'rounded-br-sm bg-[#087FF5] shadow-[0_4px_14px_rgba(8,127,245,0.28)]'
            : 'rounded-bl-sm border border-[#343B5C] bg-[#343B5C]/75'
        }`}
      >
        <p className="whitespace-pre-wrap break-words">{message.text}</p>
        <span
          className={`mt-1 block text-right text-[10.5px] ${
            isMe ? 'text-[#F5F7FF]/80' : 'text-[#F5F7FF]/55'
          }`}
        >
          {message.timestamp}
        </span>
      </div>
    </div>
  );
};
