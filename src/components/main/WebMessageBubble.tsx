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
        className={`max-w-[84%] rounded-2xl px-4 py-3 text-[1rem] leading-6 sm:max-w-[74%] ${
          isMe
            ? 'rounded-br-sm border border-[#FF7900] bg-[#FF7900] text-[#FFFFFF]'
            : 'rounded-bl-sm border-[1.5px] border-[#D9D9D9] bg-[#F2F2F2] text-[#000000]'
        }`}
      >
        <p className="whitespace-pre-wrap break-words">{message.text}</p>
        <span
          className={`mt-1.5 block text-right text-[0.8125rem] font-medium ${
            isMe ? 'text-[#FFFFFF]' : 'text-[#4D4D4D]'
          }`}
        >
          {message.timestamp}
        </span>
      </div>
    </div>
  );
};
