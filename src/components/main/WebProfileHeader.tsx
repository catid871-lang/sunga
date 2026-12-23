import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { LogOut, MoreVertical, Pencil, User } from 'lucide-react';
import { UserProfileState } from '../../data/sungaMockData';
import { getSungaAvatarPublicUrl } from '../../services/supabaseClient';
import { getProfileHeaderSummary } from '../../utils/sungaLogic';

interface WebProfileHeaderProps {
  profile: UserProfileState;
  onEditProfile?: () => void;
  onRequestSignOut?: () => void;
}

const SCALLOP_12_PATH =
  'M 11.23 3.08 A 2.95 2.95 0 0 1 16.77 3.08 A 2.95 2.95 0 0 1 21.56 5.84 A 2.95 2.95 0 0 1 24.32 10.63 A 2.95 2.95 0 0 1 24.32 16.17 A 2.95 2.95 0 0 1 21.56 20.96 A 2.95 2.95 0 0 1 16.77 23.72 A 2.95 2.95 0 0 1 11.23 23.72 A 2.95 2.95 0 0 1 6.44 20.96 A 2.95 2.95 0 0 1 3.68 16.17 A 2.95 2.95 0 0 1 3.68 10.63 A 2.95 2.95 0 0 1 6.44 5.84 A 2.95 2.95 0 0 1 11.23 3.08 Z';

const BADGE_SIZE_PX = 18;
const BADGE_GAP_PX = 5;
const MAX_NAME_FONT_PX = 22;
const MIN_NAME_FONT_PX = 6;

const ProfileVerifiedBadge: React.FC = () => {
  const uid = useId().replace(/:/g, '');
  const bodyGradId = `sunga-pv-body-${uid}`;
  const rimGradId = `sunga-pv-rim-${uid}`;
  const glossGradId = `sunga-pv-gloss-${uid}`;
  const clipId = `sunga-pv-clip-${uid}`;

  return (
    <span
      role="img"
      aria-label="Utilisateur vérifié"
      title="Utilisateur vérifié"
      className="inline-flex shrink-0 items-center justify-center self-center"
      style={{ width: `${BADGE_SIZE_PX}px`, height: `${BADGE_SIZE_PX}px` }}
    >
      <svg
        width={BADGE_SIZE_PX}
        height={BADGE_SIZE_PX}
        viewBox="0 0 28 28"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="block h-full w-full select-none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={bodyGradId} x1="6" y1="2" x2="22" y2="25" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#4FB8FF" />
            <stop offset="52%" stopColor="#1B82F2" />
            <stop offset="100%" stopColor="#0C59BE" />
          </linearGradient>
          <linearGradient id={rimGradId} x1="14" y1="12" x2="14" y2="27" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#0B4B9E" />
            <stop offset="100%" stopColor="#07316E" />
          </linearGradient>
          <linearGradient id={glossGradId} x1="14" y1="2" x2="14" y2="12" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
          <clipPath id={clipId}>
            <path d={SCALLOP_12_PATH} />
          </clipPath>
        </defs>

        {/* Tranche 3D discrète en dessous */}
        <path d={SCALLOP_12_PATH} transform="translate(0, 0.9)" fill={`url(#${rimGradId})`} />

        {/* Corps dentelé (12 dents arrondies) avec dégradé bleu */}
        <path d={SCALLOP_12_PATH} fill={`url(#${bodyGradId})`} />

        {/* Reflet discret en haut */}
        <g clipPath={`url(#${clipId})`}>
          <ellipse cx="14" cy="5.8" rx="9.2" ry="4.8" fill={`url(#${glossGradId})`} />
        </g>

        {/* Légère bordure interne */}
        <path
          d={SCALLOP_12_PATH}
          stroke="#FFFFFF"
          strokeOpacity="0.14"
          strokeWidth="0.55"
          fill="none"
        />

        {/* Ombre discrète sous la coche */}
        <path
          d="M 9.6 13.7 L 12.6 16.7 L 18.6 10.3"
          transform="translate(0, 0.45)"
          stroke="#062F6E"
          strokeOpacity="0.24"
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />

        {/* Coche blanche */}
        <path
          d="M 9.6 13.7 L 12.6 16.7 L 18.6 10.3"
          stroke="#FFFFFF"
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      </svg>
    </span>
  );
};

export const WebProfileHeader: React.FC<WebProfileHeaderProps> = ({
  profile,
  onEditProfile,
  onRequestSignOut,
}) => {
  const [imgError, setImgError] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [nameFontSize, setNameFontSize] = useState<number>(MAX_NAME_FONT_PX);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const nameContainerRef = useRef<HTMLDivElement | null>(null);
  const nameTextRef = useRef<HTMLHeadingElement | null>(null);

  const summary = getProfileHeaderSummary(profile);
  const isVisitor = summary.roleView === 'visitor';
  const avatarSrc = isVisitor
    ? null
    : profile.avatarPublicUrl || getSungaAvatarPublicUrl(profile.avatarPath);

  const fitNameToContainer = useCallback(() => {
    const container = nameContainerRef.current;
    const textEl = nameTextRef.current;
    if (!container || !textEl) return;

    const availableWidth = container.clientWidth;
    if (availableWidth <= 0) return;

    const reservedBadgeWidth = summary.showVerifiedBadge
      ? BADGE_SIZE_PX + BADGE_GAP_PX
      : 0;
    const maxTextWidth = Math.max(1, availableWidth - reservedBadgeWidth);

    textEl.style.fontSize = `${MAX_NAME_FONT_PX}px`;
    const widthAtMax = textEl.getBoundingClientRect().width;

    if (widthAtMax <= maxTextWidth) {
      setNameFontSize((prev) => (prev === MAX_NAME_FONT_PX ? prev : MAX_NAME_FONT_PX));
      return;
    }

    let low = MIN_NAME_FONT_PX;
    let high = MAX_NAME_FONT_PX;
    let best = MIN_NAME_FONT_PX;

    for (let i = 0; i < 14; i += 1) {
      const mid = (low + high) / 2;
      textEl.style.fontSize = `${mid}px`;
      if (textEl.getBoundingClientRect().width <= maxTextWidth) {
        best = mid;
        low = mid;
      } else {
        high = mid;
      }
    }

    let finalSize = Math.floor(best * 2) / 2;
    textEl.style.fontSize = `${finalSize}px`;

    while (finalSize > MIN_NAME_FONT_PX && textEl.getBoundingClientRect().width > maxTextWidth) {
      finalSize -= 0.5;
      textEl.style.fontSize = `${finalSize}px`;
    }

    const finalWidth = textEl.getBoundingClientRect().width;
    if (finalWidth > maxTextWidth && finalWidth > 0) {
      finalSize = Math.max(4, Math.floor(finalSize * (maxTextWidth / finalWidth) * 10) / 10);
      textEl.style.fontSize = `${finalSize}px`;
    }

    setNameFontSize((prev) => (prev === finalSize ? prev : finalSize));
  }, [summary.showVerifiedBadge]);

  useLayoutEffect(() => {
    fitNameToContainer();
  }, [fitNameToContainer, summary.fullName]);

  useEffect(() => {
    const container = nameContainerRef.current;
    if (!container) return;

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => {
        fitNameToContainer();
      });
      observer.observe(container);
    }

    let cancelled = false;
    const handleFontsDone = () => {
      if (!cancelled) {
        fitNameToContainer();
      }
    };

    if (typeof document !== 'undefined' && document.fonts) {
      if (typeof document.fonts.load === 'function') {
        void document.fonts
          .load(`800 ${MAX_NAME_FONT_PX}px "Plus Jakarta Sans"`)
          .then(handleFontsDone)
          .catch(() => {
            /* ignore font load error */
          });
      }
      if (document.fonts.ready) {
        void document.fonts.ready.then(handleFontsDone);
      }
      if (typeof document.fonts.addEventListener === 'function') {
        document.fonts.addEventListener('loadingdone', handleFontsDone);
      }
    }

    return () => {
      cancelled = true;
      observer?.disconnect();
      if (typeof document !== 'undefined' && document.fonts?.removeEventListener) {
        document.fonts.removeEventListener('loadingdone', handleFontsDone);
      }
    };
  }, [fitNameToContainer, summary.fullName]);

  useEffect(() => {
    if (!menuOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

  return (
    <header className="flex items-start gap-3.5 border-b border-[#E5E5E5] dark:border-[#2E2E2E] pb-4">
      <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#151515] dark:bg-[#2A2A2A] text-[1.0625rem] font-bold text-[#FFFFFF]">
        {isVisitor ? (
          <User className="h-6 w-6 text-[#FFFFFF]" aria-hidden="true" />
        ) : avatarSrc && !imgError ? (
          <img
            src={avatarSrc}
            alt={`Photo de profil de ${summary.fullName}`}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="h-full w-full object-cover"
          />
        ) : (
          <span>{summary.initials}</span>
        )}
      </div>

      <div className="min-w-0 flex-1">
        <div ref={nameContainerRef} className="w-full min-w-0">
          <div className="inline-flex flex-nowrap items-center gap-[5px] whitespace-nowrap">
            <h1
              ref={nameTextRef}
              style={{
                fontFamily: "'Plus Jakarta Sans', sans-serif",
                fontWeight: 800,
                letterSpacing: '-0.02em',
                fontSize: `${nameFontSize}px`,
                whiteSpace: 'nowrap',
              }}
              className="leading-[1.15] text-[#151515] dark:text-[#FFFFFF]"
            >
              {summary.fullName}
            </h1>
            {summary.showVerifiedBadge ? <ProfileVerifiedBadge /> : null}
          </div>
        </div>

        <p className="mt-0.5 text-[0.8125rem] font-medium text-[#6E6E6E] dark:text-[#A3A3A3]">
          {summary.roleLabel}
        </p>

        {!isVisitor && (onEditProfile || onRequestSignOut) ? (
          <div className="mt-2.5 flex items-center gap-1.5">
            {onEditProfile ? (
              <button
                type="button"
                onClick={onEditProfile}
                aria-label="Modifier le profil"
                className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-full border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#1E1E1E] px-3 py-1.5 text-[0.8125rem] font-semibold text-[#151515] dark:text-[#FFFFFF] transition-colors hover:border-[#FF7A00] hover:text-[#FF7A00]"
              >
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Modifier</span>
              </button>
            ) : null}

            {onRequestSignOut ? (
              <div ref={menuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setMenuOpen((prev) => !prev)}
                  aria-haspopup="menu"
                  aria-expanded={menuOpen}
                  aria-label="Menu du compte"
                  className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-[#6E6E6E] dark:text-[#A3A3A3] transition-colors hover:bg-[#F6F6F6] dark:hover:bg-[#242424] hover:text-[#151515] dark:hover:text-[#FFFFFF]"
                >
                  <MoreVertical className="h-4 w-4" aria-hidden="true" />
                </button>

                {menuOpen ? (
                  <div
                    role="menu"
                    aria-label="Options du compte"
                    className="absolute start-0 top-full z-30 mt-1 w-48 rounded-xl border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#1E1E1E] py-1 shadow-lg"
                  >
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        onRequestSignOut();
                      }}
                      className="flex w-full cursor-pointer items-center gap-2.5 px-3.5 py-2.5 text-left text-[0.8125rem] font-medium text-[#151515] dark:text-[#FFFFFF] transition-colors hover:bg-[#FFF4EB] dark:hover:bg-[#2A1E17] hover:text-[#FF7A00]"
                    >
                      <LogOut className="h-4 w-4 shrink-0 text-[#FF7A00]" aria-hidden="true" />
                      <span>Se déconnecter</span>
                    </button>
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </header>
  );
};
