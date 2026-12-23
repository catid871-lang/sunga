import React from 'react';

export const WebBackgroundEffects: React.FC = () => {
  return (
    <div
      className="pointer-events-none fixed inset-0 bg-[#FFFFFF] dark:bg-[#151515] transition-colors duration-200 select-none"
      aria-hidden="true"
    />
  );
};
