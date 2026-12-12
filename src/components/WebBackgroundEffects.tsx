import React from 'react';

export const WebBackgroundEffects: React.FC = () => {
  return (
    <div
      className="pointer-events-none fixed inset-0 overflow-hidden select-none"
      aria-hidden="true"
    >
      {/* Dégradé discret noir profond vers bleu nuit */}
      <div
        className="sunga-fade-in absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 48%, rgba(20, 38, 168, 0.22) 0%, rgba(5, 9, 31, 0.78) 48%, #000000 100%)',
        }}
      />

      {/* Lignes lumineuses diagonales discrètes & ondes technologiques */}
      <svg
        className="sunga-fade-in absolute inset-0 h-full w-full"
        style={{ animationDelay: '0.1s' }}
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        fill="none"
      >
        <defs>
          <linearGradient id="webSungaBeam" x1="0%" y1="15%" x2="100%" y2="85%">
            <stop offset="0%" stopColor="#087FF5" stopOpacity="0" />
            <stop offset="45%" stopColor="#1426A8" stopOpacity="0.4" />
            <stop offset="72%" stopColor="#087FF5" stopOpacity="0.24" />
            <stop offset="100%" stopColor="#087FF5" stopOpacity="0" />
          </linearGradient>
        </defs>
        <line
          x1="-120"
          y1="210"
          x2="1520"
          y2="760"
          stroke="url(#webSungaBeam)"
          strokeWidth="1.5"
        />
        <line
          x1="120"
          y1="120"
          x2="1560"
          y2="620"
          stroke="#087FF5"
          strokeOpacity="0.08"
          strokeWidth="1"
        />
      </svg>

      {/* Grand cercle lumineux supérieur droit (partiellement hors écran) */}
      <div className="sunga-orb-top will-change-transform absolute -top-[10vw] -right-[36vw] h-[112vw] w-[112vw] max-h-[680px] max-w-[680px] min-h-[380px] min-w-[380px] sm:-top-[80px] sm:-right-[160px]">
        <svg viewBox="0 0 400 400" className="h-full w-full overflow-visible">
          <defs>
            <radialGradient id="webTopOrb" cx="30%" cy="40%" r="72%">
              <stop offset="0%" stopColor="#1426A8" stopOpacity="0.46" />
              <stop offset="35%" stopColor="#0B1452" stopOpacity="0.58" />
              <stop offset="70%" stopColor="#05091F" stopOpacity="0.88" />
              <stop offset="100%" stopColor="#000000" stopOpacity="0.98" />
            </radialGradient>
          </defs>
          <circle
            cx="200"
            cy="200"
            r="192"
            fill="none"
            stroke="#087FF5"
            strokeOpacity="0.14"
            strokeWidth="1"
            transform="scale(1.12)"
            style={{ transformOrigin: '200px 200px' }}
          />
          <circle
            cx="200"
            cy="200"
            r="176"
            fill="none"
            stroke="#087FF5"
            strokeOpacity="0.16"
            strokeWidth="14"
          />
          <circle
            cx="200"
            cy="200"
            r="176"
            fill="url(#webTopOrb)"
            stroke="#087FF5"
            strokeWidth="5"
          />
        </svg>
      </div>

      {/* Grand cercle lumineux inférieur gauche (partiellement hors écran) */}
      <div className="sunga-orb-bottom will-change-transform absolute -bottom-[14vw] -left-[38vw] h-[108vw] w-[108vw] max-h-[660px] max-w-[660px] min-h-[360px] min-w-[360px] sm:-bottom-[120px] sm:-left-[180px]">
        <svg viewBox="0 0 400 400" className="h-full w-full overflow-visible">
          <defs>
            <radialGradient id="webBottomOrb" cx="70%" cy="40%" r="72%">
              <stop offset="0%" stopColor="#1426A8" stopOpacity="0.44" />
              <stop offset="38%" stopColor="#0B1452" stopOpacity="0.58" />
              <stop offset="72%" stopColor="#05091F" stopOpacity="0.88" />
              <stop offset="100%" stopColor="#000000" stopOpacity="0.98" />
            </radialGradient>
          </defs>
          <circle
            cx="200"
            cy="200"
            r="192"
            fill="none"
            stroke="#087FF5"
            strokeOpacity="0.12"
            strokeWidth="1"
            transform="scale(1.13)"
            style={{ transformOrigin: '200px 200px' }}
          />
          <circle
            cx="200"
            cy="200"
            r="176"
            fill="none"
            stroke="#087FF5"
            strokeOpacity="0.15"
            strokeWidth="14"
          />
          <circle
            cx="200"
            cy="200"
            r="176"
            fill="url(#webBottomOrb)"
            stroke="#087FF5"
            strokeWidth="5"
          />
        </svg>
      </div>
    </div>
  );
};
