import React from 'react';

interface WebBrandHeaderProps {
  showTagline?: boolean;
}

export const WebBrandHeader: React.FC<WebBrandHeaderProps> = ({ showTagline = true }) => {
  return (
    <header
      className={`sunga-fade-up flex flex-col items-center text-center ${
        showTagline ? 'mb-6 sm:mb-7' : 'mb-5'
      }`}
      style={{ animationDelay: '0.18s' }}
    >
      <div className="flex items-center justify-center gap-2.5">
        <svg
          width="30"
          height="30"
          viewBox="0 0 28 28"
          fill="none"
          aria-hidden="true"
          className="shrink-0"
        >
          <circle
            cx="14"
            cy="14"
            r="11.5"
            stroke="#087FF5"
            strokeWidth="1.6"
            strokeOpacity="0.45"
          />
          <path
            d="M8.5 17.5C10.1 19.6 12.1 20.5 14 20.5C16.8 20.5 19.2 18.7 19.8 16.1"
            stroke="#087FF5"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <path
            d="M19.5 10.5C17.9 8.4 15.9 7.5 14 7.5C11.2 7.5 8.8 9.3 8.2 11.9"
            stroke="#F5F7FF"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <circle cx="14" cy="14" r="2.4" fill="#087FF5" />
        </svg>

        <h1 className="text-[30px] font-bold tracking-[0.14em] text-[#F5F7FF] leading-tight">
          SUNGA
        </h1>
      </div>

      {showTagline ? (
        <p className="mt-2 max-w-[300px] text-[14px] font-normal leading-5 text-[#F5F7FF]/75">
          Trouvez la bonne personne pour vous aider.
        </p>
      ) : null}
    </header>
  );
};
