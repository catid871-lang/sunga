import React from 'react';

interface WebBrandHeaderProps {
  showTagline?: boolean;
  compact?: boolean;
}

export const WebBrandHeader: React.FC<WebBrandHeaderProps> = ({
  showTagline = true,
  compact = false,
}) => {
  return (
    <header
      className={`flex flex-col items-center text-center font-['Manrope',sans-serif] ${
        compact ? 'mb-8 items-start text-start' : showTagline ? 'mb-6 sm:mb-7' : 'mb-5'
      }`}
    >
      <div className={`flex items-center ${compact ? 'gap-2' : 'justify-center gap-3'}`}>
        <svg
          width={compact ? '24' : '34'}
          height={compact ? '24' : '34'}
          viewBox="0 0 28 28"
          fill="none"
          aria-hidden="true"
          className="shrink-0"
        >
          <circle
            cx="14"
            cy="14"
            r="11.5"
            stroke="#E5E5E5"
            strokeWidth="1.8"
          />
          <path
            d="M8.5 17.5C10.1 19.6 12.1 20.5 14 20.5C16.8 20.5 19.2 18.7 19.8 16.1"
            stroke="#FF7A00"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <path
            d="M19.5 10.5C17.9 8.4 15.9 7.5 14 7.5C11.2 7.5 8.8 9.3 8.2 11.9"
            className="stroke-[#151515] dark:stroke-[#FFFFFF]"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <circle cx="14" cy="14" r="2.6" fill="#FF7A00" />
        </svg>

        <span
          className={`font-bold text-[#151515] dark:text-[#FFFFFF] ${
            compact
              ? 'text-[17px] tracking-[0.14em]'
              : 'text-[2rem] leading-tight tracking-[0.12em]'
          }`}
        >
          SUNGA
        </span>
      </div>

      {showTagline && !compact ? (
        <p className="mt-2 max-w-[320px] text-[15px] font-normal leading-6 text-[#6E6E6E] dark:text-[#9CA3AF]">
          Trouvez la bonne personne pour vous aider.
        </p>
      ) : null}
    </header>
  );
};
