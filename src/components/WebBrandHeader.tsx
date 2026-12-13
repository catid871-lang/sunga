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
      style={{ animationDelay: '0.12s' }}
    >
      <div className="flex items-center justify-center gap-3">
        <svg
          width="34"
          height="34"
          viewBox="0 0 28 28"
          fill="none"
          aria-hidden="true"
          className="shrink-0"
        >
          <circle
            cx="14"
            cy="14"
            r="11.5"
            stroke="#D9D9D9"
            strokeWidth="1.8"
          />
          <path
            d="M8.5 17.5C10.1 19.6 12.1 20.5 14 20.5C16.8 20.5 19.2 18.7 19.8 16.1"
            stroke="#FF7900"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <path
            d="M19.5 10.5C17.9 8.4 15.9 7.5 14 7.5C11.2 7.5 8.8 9.3 8.2 11.9"
            className="stroke-[#000000] dark:stroke-[#FFFFFF]"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <circle cx="14" cy="14" r="2.6" fill="#FF7900" />
        </svg>

        <h1 className="text-[2rem] font-bold leading-tight tracking-[0.12em] text-[#000000] dark:text-[#FFFFFF]">
          SUNGA
        </h1>
      </div>

      {showTagline ? (
        <p className="mt-2 max-w-[320px] text-[1rem] font-normal leading-6 text-[#4D4D4D] dark:text-[#CBD5E1]">
          Trouvez la bonne personne pour vous aider.
        </p>
      ) : null}
    </header>
  );
};
