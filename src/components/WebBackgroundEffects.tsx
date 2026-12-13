import React from 'react';
import { useSungaTheme } from '../theme/ThemeContext';

export const WebBackgroundEffects: React.FC = () => {
  const { isDark } = useSungaTheme();

  return (
    <div
      className="pointer-events-none fixed inset-0 overflow-hidden select-none"
      aria-hidden="true"
    >
      {/* Fond principal adaptable clair/sombre — motif et géométrie conservés intégralement */}
      <div
        className="absolute inset-0 transition-colors duration-300"
        style={{
          background: isDark
            ? 'radial-gradient(circle at 50% 30%, #0A0E1A 0%, #0A0E1A 64%, #121829 100%)'
            : 'radial-gradient(circle at 50% 30%, #FFFFFF 0%, #FFFFFF 64%, #F2F2F2 100%)',
        }}
      />

      {/* Grand cercle périphérique supérieur droit — géométrie conservée, palette Orange + Noir + Blanc */}
      <div className="sunga-orb-top absolute -top-[22vw] -right-[42vw] h-[95vw] w-[95vw] max-h-[560px] max-w-[560px] min-h-[300px] min-w-[300px] opacity-80 sm:-top-[190px] sm:-right-[210px]">
        <svg viewBox="0 0 400 400" className="h-full w-full overflow-visible">
          <defs>
            <radialGradient id="webTopOrbOrange" cx="35%" cy="40%" r="72%">
              <stop offset="0%" stopColor="#FF7900" stopOpacity={isDark ? '0.18' : '0.14'} />
              <stop offset="58%" stopColor={isDark ? '#121829' : '#F2F2F2'} stopOpacity="0.55" />
              <stop offset="100%" stopColor={isDark ? '#0A0E1A' : '#FFFFFF'} stopOpacity="0" />
            </radialGradient>
          </defs>
          <circle
            cx="200"
            cy="200"
            r="176"
            fill="url(#webTopOrbOrange)"
            stroke="#FF7900"
            strokeOpacity="0.45"
            strokeWidth="2.5"
          />
          <circle
            cx="200"
            cy="200"
            r="194"
            fill="none"
            stroke={isDark ? '#FFFFFF' : '#000000'}
            strokeOpacity="0.12"
            strokeWidth="1.2"
          />
        </svg>
      </div>

      {/* Grand cercle périphérique inférieur gauche — géométrie conservée */}
      <div className="sunga-orb-bottom absolute -bottom-[24vw] -left-[44vw] h-[92vw] w-[92vw] max-h-[540px] max-w-[540px] min-h-[290px] min-w-[290px] opacity-75 sm:-bottom-[200px] sm:-left-[220px]">
        <svg viewBox="0 0 400 400" className="h-full w-full overflow-visible">
          <defs>
            <radialGradient id="webBottomOrbOrange" cx="65%" cy="45%" r="72%">
              <stop offset="0%" stopColor="#FF922E" stopOpacity={isDark ? '0.18' : '0.14'} />
              <stop offset="60%" stopColor={isDark ? '#121829' : '#F2F2F2'} stopOpacity="0.5" />
              <stop offset="100%" stopColor={isDark ? '#0A0E1A' : '#FFFFFF'} stopOpacity="0" />
            </radialGradient>
          </defs>
          <circle
            cx="200"
            cy="200"
            r="176"
            fill="url(#webBottomOrbOrange)"
            stroke={isDark ? '#FFFFFF' : '#000000'}
            strokeOpacity="0.18"
            strokeWidth="2.5"
          />
        </svg>
      </div>
    </div>
  );
};
