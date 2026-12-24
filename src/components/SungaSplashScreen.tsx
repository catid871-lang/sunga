import React, { useEffect, useRef } from 'react';

interface SungaSplashScreenProps {
  onComplete: () => void;
}

const TOTAL_DURATION_MS = 4700;
const LETTERS = ['S', 'U', 'N', 'G', 'A'] as const;
const LOGO_SRC = '/assets/aistudio/logo-sunga-transparent_46e13937.png';

function clamp01(value: number): number {
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

function progress(t: number, start: number, end: number): number {
  return clamp01((t - start) / (end - start));
}

function easeOutCubic(x: number): number {
  return 1 - Math.pow(1 - x, 3);
}

function easeInCubic(x: number): number {
  return x * x * x;
}

function easeInOutCubic(x: number): number {
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function easeOutBack(x: number, overshoot = 1.6): number {
  const c1 = overshoot;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeArc(
  cx: number,
  cy: number,
  r: number,
  startDeg: number,
  endDeg: number,
): string {
  const span = endDeg - startDeg;
  if (span <= 0.1) return '';
  const safeSpan = Math.min(span, 359.5);
  const start = polarToCartesian(cx, cy, r, startDeg);
  const end = polarToCartesian(cx, cy, r, startDeg + safeSpan);
  const largeArc = safeSpan > 180 ? 1 : 0;
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}

export const SungaSplashScreen: React.FC<SungaSplashScreenProps> = ({
  onComplete,
}) => {
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const backdropRef = useRef<HTMLDivElement | null>(null);
  const lockupRef = useRef<HTMLDivElement | null>(null);
  const squareWrapRef = useRef<HTMLDivElement | null>(null);
  const squareRectRef = useRef<SVGRectElement | null>(null);
  const leftWingRef = useRef<HTMLDivElement | null>(null);
  const rightWingRef = useRef<HTMLDivElement | null>(null);
  const leftDotRef = useRef<HTMLDivElement | null>(null);
  const rightDotRef = useRef<HTMLDivElement | null>(null);
  const dropletRef = useRef<HTMLDivElement | null>(null);
  const logoRevealRef = useRef<HTMLDivElement | null>(null);
  const wordmarkRef = useRef<HTMLDivElement | null>(null);
  const letterRefs = useRef<(HTMLSpanElement | null)[]>([]);

  const outroSvgRef = useRef<SVGSVGElement | null>(null);
  const outroDotRef = useRef<SVGCircleElement | null>(null);
  const outroDashRef = useRef<SVGPathElement | null>(null);
  const outroInnerArcRef = useRef<SVGPathElement | null>(null);
  const outroOuterArcRef = useRef<SVGPathElement | null>(null);

  useEffect(() => {
    // Dès le montage du splash React, on retire le fond de démarrage natif
    // pour que l'application sous le balayage circulaire soit déjà sur son thème réel.
    document.documentElement.classList.remove('sunga-boot');

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      onCompleteRef.current();
    };

    if (prefersReducedMotion) {
      const timer = window.setTimeout(finish, 900);
      return () => window.clearTimeout(timer);
    }

    let wordmarkOffsetPx = 0;
    const measureOffset = () => {
      if (!lockupRef.current || !squareWrapRef.current || !wordmarkRef.current) {
        return;
      }
      const lockupRect = lockupRef.current.getBoundingClientRect();
      const squareRect = squareWrapRef.current.getBoundingClientRect();
      const currentSquareCenter = squareRect.left + squareRect.width / 2;
      const lockupCenter = lockupRect.left + lockupRect.width / 2;
      // Mesure indépendante de la transformation courante :
      const style = getComputedStyle(lockupRef.current);
      const gap = parseFloat(style.columnGap || style.gap || '16') || 16;
      const wordWidth = wordmarkRef.current.offsetWidth;
      wordmarkOffsetPx =
        wordWidth > 0 ? (wordWidth + gap) / 2 : lockupCenter - currentSquareCenter;
    };

    measureOffset();
    window.addEventListener('resize', measureOffset);
    let fontsCancelled = false;
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      void document.fonts.ready.then(() => {
        if (!fontsCancelled) measureOffset();
      });
    }

    let startTime: number | null = null;

    const applyFrame = (t: number) => {
      // ------------------------------------------------------------------
      // 1) 0 -> 400 ms : goutte blanche + barre sombre -> carré arrondi #161616
      // ------------------------------------------------------------------
      const wingT = progress(t, 0, 120);
      const wingScale = 1 - easeInCubic(wingT);
      const wingOpacity = wingT < 0.85 ? 1 : 1 - (wingT - 0.85) / 0.15;
      if (leftWingRef.current) {
        leftWingRef.current.style.transform = `translate3d(-100%, -50%, 0) scaleX(${wingScale.toFixed(4)})`;
        leftWingRef.current.style.opacity = `${clamp01(wingOpacity).toFixed(3)}`;
      }
      if (rightWingRef.current) {
        rightWingRef.current.style.transform = `translate3d(0%, -50%, 0) scaleX(${wingScale.toFixed(4)})`;
        rightWingRef.current.style.opacity = `${clamp01(wingOpacity).toFixed(3)}`;
      }

      // Petits points latéraux résiduels (visibles entre 45 et 250 ms)
      const dotFade = progress(t, 45, 250);
      const dotOpacity =
        t < 45 ? 0 : dotFade < 0.35 ? dotFade / 0.35 : 1 - (dotFade - 0.35) / 0.65;
      const dotShift = 0.82 + easeOutCubic(dotFade) * 0.24;
      if (leftDotRef.current) {
        leftDotRef.current.style.opacity = `${clamp01(dotOpacity).toFixed(3)}`;
        leftDotRef.current.style.transform = `translate3d(${(-dotShift * 100).toFixed(2)}%, -50%, 0) scale(${(1 - dotFade * 0.5).toFixed(3)})`;
      }
      if (rightDotRef.current) {
        rightDotRef.current.style.opacity = `${clamp01(dotOpacity).toFixed(3)}`;
        rightDotRef.current.style.transform = `translate3d(${(dotShift * 100).toFixed(2)}%, -50%, 0) scale(${(1 - dotFade * 0.5).toFixed(3)})`;
      }

      // Barre sombre qui s'étire verticalement puis se pose en carré arrondi #161616
      if (squareRectRef.current) {
        let w: number;
        let h: number;
        let rx: number;

        if (t <= 170) {
          const p = easeOutCubic(progress(t, 0, 170));
          // Part d'une barre horizontale pill (74 × 18) vers un bloc vertical rebondi (78 × 104)
          w = 74 + (78 - 74) * p;
          h = 18 + (104 - 18) * p;
          rx = 9 + (34 - 9) * p;
        } else if (t <= 310) {
          const p = easeInOutCubic(progress(t, 170, 310));
          // Se tasse en carré arrondi 96 × 96 (marge visuelle dans viewBox 120×120)
          w = 78 + (104 - 78) * p;
          h = 104 + (92 - 104) * p;
          rx = 34 + (25 - 34) * p;
        } else {
          const p = easeOutBack(progress(t, 310, 420), 1.35);
          // Rebond léger vers le carré parfait 100 × 100, coins 24
          w = 104 + (100 - 104) * p;
          h = 92 + (100 - 92) * p;
          rx = 25 + (24 - 25) * p;
        }

        const x = (120 - w) / 2;
        const y = (120 - h) / 2;
        squareRectRef.current.setAttribute('x', x.toFixed(2));
        squareRectRef.current.setAttribute('y', y.toFixed(2));
        squareRectRef.current.setAttribute('width', Math.max(0, w).toFixed(2));
        squareRectRef.current.setAttribute('height', Math.max(0, h).toFixed(2));
        squareRectRef.current.setAttribute('rx', Math.max(0, rx).toFixed(2));
      }

      // Goutte blanche qui monte puis redescend dans le carré
      if (dropletRef.current) {
        if (t <= 410) {
          let yPct: number;
          let sx: number;
          let sy: number;
          let op = 1;

          if (t <= 190) {
            const p = easeOutCubic(progress(t, 0, 190));
            // Monte haut au-dessus de la barre sombre
            yPct = -15 - 120 * p;
            // Légèrement étirée au décollage puis ronde à l'apogée
            sx = 0.72 + 0.28 * p;
            sy = 1.24 - 0.24 * p;
          } else {
            const p = easeInCubic(progress(t, 190, 395));
            // Redescend rapidement se fondre dans le carré
            yPct = -135 + 135 * p;
            sx = 1 - 0.16 * p;
            sy = 1 + 0.12 * p;
            op = p > 0.72 ? 1 - (p - 0.72) / 0.28 : 1;
          }

          dropletRef.current.style.opacity = `${clamp01(op).toFixed(3)}`;
          dropletRef.current.style.transform = `translate3d(-50%, ${yPct.toFixed(2)}%, 0) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`;
        } else {
          dropletRef.current.style.opacity = '0';
        }
      }

      // ------------------------------------------------------------------
      // 2) 400 -> 900 ms : révélation du logo de haut en bas dans le carré
      // ------------------------------------------------------------------
      if (logoRevealRef.current) {
        const revealP = easeOutCubic(progress(t, 400, 900));
        const bottomInset = (1 - revealP) * 100;
        logoRevealRef.current.style.clipPath = `inset(0% 0% ${bottomInset.toFixed(2)}% 0%)`;
        logoRevealRef.current.style.opacity = t >= 395 ? '1' : '0';
        const innerScale = 0.92 + 0.08 * easeOutCubic(progress(t, 400, 900));
        logoRevealRef.current.style.transform = `scale(${innerScale.toFixed(4)})`;
      }

      // ------------------------------------------------------------------
      // 3) 2000 -> 2500 ms : glissement vers la gauche + lettres S U N G A
      // ------------------------------------------------------------------
      const slideP = easeInOutCubic(progress(t, 2000, 2460));
      const tx = wordmarkOffsetPx * (1 - slideP);
      if (squareWrapRef.current) {
        squareWrapRef.current.style.transform = `translate3d(${tx.toFixed(2)}px, 0, 0)`;
      }

      LETTERS.forEach((_, idx) => {
        const el = letterRefs.current[idx];
        if (!el) return;
        const start = 2050 + idx * 72;
        const end = start + 260;
        if (t < start) {
          el.style.opacity = '0';
          el.style.transform = 'translate3d(-6px, 4px, 0) scale(0.18)';
          return;
        }
        const lp = progress(t, start, end);
        const popScale = easeOutBack(lp, 2.05);
        const fade = clamp01(lp * 2.6);
        const rise = (1 - easeOutCubic(lp)) * 6;
        const slideX = (1 - easeOutCubic(lp)) * -5;
        el.style.opacity = `${fade.toFixed(3)}`;
        el.style.transform = `translate3d(${slideX.toFixed(2)}px, ${rise.toFixed(2)}px, 0) scale(${popScale.toFixed(3)})`;
      });

      // ------------------------------------------------------------------
      // 4) 4000 -> 4700 ms : balayage circulaire horaire + traits sombres
      //    qui révèle directement l'application SUNGA dessous
      // ------------------------------------------------------------------
      if (lockupRef.current) {
        if (t >= 3980) {
          const outLockP = easeInCubic(progress(t, 3980, 4120));
          lockupRef.current.style.opacity = `${(1 - outLockP).toFixed(3)}`;
          lockupRef.current.style.transform = `scale(${(1 - 0.12 * outLockP).toFixed(4)})`;
        } else {
          lockupRef.current.style.opacity = '1';
          lockupRef.current.style.transform = 'scale(1)';
        }
      }

      if (backdropRef.current) {
        if (t >= 4040) {
          const wipeP = easeInOutCubic(progress(t, 4040, 4680));
          const deg = wipeP * 360;
          const featherStart = Math.max(0, deg - 0.65);
          const maskValue = `conic-gradient(from 0deg at 50% 50%, transparent 0deg ${featherStart.toFixed(2)}deg, #000 ${deg.toFixed(2)}deg 360deg)`;
          backdropRef.current.style.maskImage = maskValue;
          backdropRef.current.style.setProperty('-webkit-mask-image', maskValue);
        } else {
          backdropRef.current.style.maskImage = 'none';
          backdropRef.current.style.setProperty('-webkit-mask-image', 'none');
        }
      }

      // Traits sombres centraux qui accompagnent le balayage circulaire (comme la vidéo)
      if (outroSvgRef.current) {
        if (t >= 4040 && t <= TOTAL_DURATION_MS) {
          const oP = progress(t, 4040, 4680);
          const eased = easeInOutCubic(oP);
          const globalFade =
            oP < 0.08
              ? oP / 0.08
              : oP > 0.84
                ? 1 - (oP - 0.84) / 0.16
                : 1;
          outroSvgRef.current.style.opacity = `${clamp01(globalFade).toFixed(3)}`;

          // 1) Petit point sombre orbital qui suit le front du balayage
          const dotAngle = eased * 360 - 12;
          const dotRadius = 24 + Math.sin(oP * Math.PI) * 18;
          const dotPos = polarToCartesian(110, 110, dotRadius, dotAngle);
          if (outroDotRef.current) {
            outroDotRef.current.setAttribute('cx', dotPos.x.toFixed(2));
            outroDotRef.current.setAttribute('cy', dotPos.y.toFixed(2));
            outroDotRef.current.setAttribute(
              'r',
              (2.8 + Math.sin(oP * Math.PI) * 2.6).toFixed(2),
            );
          }

          // 2) Petit trait court épais courbé juste derrière le front
          if (outroDashRef.current) {
            const dashEnd = eased * 360 - 26;
            const dashSpan = 10 + Math.sin(oP * Math.PI) * 28;
            const dashPath = describeArc(110, 110, 32, dashEnd - dashSpan, dashEnd);
            outroDashRef.current.setAttribute('d', dashPath);
          }

          // 3) Arc fin sombre qui s'enroule sous le centre (visible à la fin de la vidéo)
          if (outroInnerArcRef.current) {
            const arcEnd = 36 + eased * 290;
            const arcSpan = Math.sin(Math.pow(oP, 0.85) * Math.PI) * 88;
            const innerPath = describeArc(110, 110, 50, arcEnd - arcSpan, arcEnd);
            outroInnerArcRef.current.setAttribute('d', innerPath);
          }

          // 4) Second petit trait fin décalé près du centre
          if (outroOuterArcRef.current) {
            const arc2End = -35 + eased * 335;
            const arc2Span = Math.sin(oP * Math.PI) * 34;
            const outerPath = describeArc(110, 110, 17, arc2End - arc2Span, arc2End);
            outroOuterArcRef.current.setAttribute('d', outerPath);
          }
        } else {
          outroSvgRef.current.style.opacity = '0';
        }
      }
    };

    const tick = (now: number) => {
      if (startTime === null) {
        startTime = now;
        measureOffset();
      }
      const elapsed = now - startTime;
      applyFrame(elapsed);

      if (elapsed >= TOTAL_DURATION_MS) {
        finish();
        return;
      }
      rafId = window.requestAnimationFrame(tick);
    };

    applyFrame(0);
    rafId = window.requestAnimationFrame(tick);

    return () => {
      fontsCancelled = true;
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', measureOffset);
    };
  }, []);

  return (
    <div
      role="status"
      aria-label="Chargement de SUNGA"
      dir="ltr"
      className="fixed inset-0 z-[100] flex items-center justify-center overflow-hidden select-none"
    >
      {/* Fond dégradé orange masqué en balayage circulaire à 4,0 -> 4,7 s */}
      <div
        ref={backdropRef}
        className="absolute inset-0"
        style={{
          background: 'linear-gradient(180deg, #FF8F12 0%, #F05E00 100%)',
          willChange: 'mask-image, -webkit-mask-image',
        }}
      >
        {/* Lockup centré : carré arrondi #161616 + logo + nom SUNGA */}
        <div
          ref={lockupRef}
          className="flex h-full w-full items-center justify-center gap-[clamp(12px,3.6vw,20px)] px-6"
          style={{ willChange: 'transform, opacity' }}
        >
          {/* Conteneur du carré animé + ailettes + goutte blanche */}
          <div
            ref={squareWrapRef}
            className="relative flex h-[clamp(93px,26vw,123px)] w-[clamp(93px,26vw,123px)] shrink-0 items-center justify-center"
            style={{ willChange: 'transform' }}
          >
            {/* Fines lignes horizontales latérales au tout début (0 -> 0,12 s) */}
            <div
              ref={leftWingRef}
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-[18%] h-[2.5px] w-[58%] origin-right rounded-full bg-[#161616]"
            />
            <div
              ref={rightWingRef}
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 right-[18%] h-[2.5px] w-[58%] origin-left rounded-full bg-[#161616]"
            />

            {/* Petits points latéraux éphémères */}
            <div
              ref={leftDotRef}
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-0 h-[3.5px] w-[3.5px] rounded-full bg-[#161616] opacity-0"
            />
            <div
              ref={rightDotRef}
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 right-0 h-[3.5px] w-[3.5px] rounded-full bg-[#161616] opacity-0"
            />

            {/* Goutte blanche qui monte puis redescend */}
            <div
              ref={dropletRef}
              aria-hidden="true"
              className="pointer-events-none absolute left-1/2 top-1/2 h-[32%] w-[32%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#FFFFFF]"
              style={{ willChange: 'transform, opacity' }}
            />

            {/* Carré arrondi sombre #161616 animé proprement en SVG */}
            <svg
              viewBox="0 0 120 120"
              aria-hidden="true"
              className="pointer-events-none absolute inset-[-10%] h-[120%] w-[120%] max-w-none overflow-visible"
            >
              <rect
                ref={squareRectRef}
                x="23"
                y="51"
                width="74"
                height="18"
                rx="9"
                fill="#161616"
              />
            </svg>

            {/* Ancien logo SUNGA révélé de haut en bas dans le carré (85 % de la largeur, sans déformation) */}
            <div
              ref={logoRevealRef}
              className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-0"
              style={{
                clipPath: 'inset(0% 0% 100% 0%)',
                willChange: 'clip-path, transform, opacity',
              }}
            >
              <img
                src={LOGO_SRC}
                alt="SUNGA"
                draggable={false}
                className="h-[85%] w-[85%] object-contain"
              />
            </div>
          </div>

          {/* Mot-symbole SUNGA en Manrope 800 blanc, lettres révélées une par une */}
          <div
            ref={wordmarkRef}
            aria-label="SUNGA"
            className="flex shrink-0 items-center font-['Manrope',sans-serif] text-[clamp(38px,10.8vw,54px)] font-extrabold leading-none tracking-[0.02em] text-[#FFFFFF]"
          >
            {LETTERS.map((letter, idx) => (
              <span
                key={letter}
                ref={(el) => {
                  letterRefs.current[idx] = el;
                }}
                className="inline-block opacity-0"
                style={{
                  transformOrigin: '50% 70%',
                  willChange: 'transform, opacity',
                }}
              >
                {letter}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Petits traits sombres au centre pendant le balayage circulaire */}
      <svg
        ref={outroSvgRef}
        viewBox="0 0 220 220"
        aria-hidden="true"
        className="pointer-events-none relative z-10 h-[clamp(180px,46vw,260px)] w-[clamp(180px,46vw,260px)] opacity-0"
        style={{ willChange: 'opacity' }}
      >
        <circle ref={outroDotRef} cx="110" cy="86" r="3" fill="#161616" />
        <path
          ref={outroDashRef}
          d=""
          fill="none"
          stroke="#161616"
          strokeWidth="6.5"
          strokeLinecap="round"
        />
        <path
          ref={outroInnerArcRef}
          d=""
          fill="none"
          stroke="#161616"
          strokeWidth="3.2"
          strokeLinecap="round"
        />
        <path
          ref={outroOuterArcRef}
          d=""
          fill="none"
          stroke="#161616"
          strokeWidth="4.2"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
};
