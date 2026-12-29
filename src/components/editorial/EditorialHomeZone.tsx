import React, { useEffect, useState } from 'react';
import { ArrowRight, Play, X } from 'lucide-react';
import {
  EditorialItem,
  EditorialTargetAudience,
  isExternalEditorialUrl,
  sanitizeEditorialUrl,
} from '../../services/editorialService';
import {
  fetchEditorialFeedWithCache,
  readCachedEditorialFeed,
} from '../../offline/offlineReadCache';
import { getEditorialPreviewFeed } from '../../data/editorialPreviewData';

interface EditorialHomeZoneProps {
  audience: EditorialTargetAudience;
  onNavigateCta?: (url: string, item: EditorialItem) => void;
  /** Optionnel : utile pour le rendu déterministe en tests SSR. */
  initialFeed?: { banner: EditorialItem | null; circles: EditorialItem[] };
  /** Optionnel : utile pour tester l'ouverture de modale en SSR. */
  initialSelectedItem?: EditorialItem | null;
  /** Active les contenus d'aperçu si Supabase ne renvoie rien (temporaire pour prévisualisation). */
  usePreviewWhenEmpty?: boolean;
  /** Variante d'espacement compacte utilisée sur l'accueil client mobile. */
  variant?: 'default' | 'client';
}

function getBadgeLabel(item: EditorialItem): string {
  return item.contentType === 'ad' ? 'Publicité' : 'Annonce';
}

export const EditorialHomeZone: React.FC<EditorialHomeZoneProps> = ({
  audience,
  onNavigateCta,
  initialFeed,
  initialSelectedItem = null,
  usePreviewWhenEmpty = true,
  variant = 'default',
}) => {
  const isClientCompact = variant === 'client';
  const [banner, setBanner] = useState<EditorialItem | null>(
    initialFeed?.banner ?? null,
  );
  const [circles, setCircles] = useState<EditorialItem[]>(
    initialFeed?.circles ?? [],
  );
  const [selectedItem, setSelectedItem] = useState<EditorialItem | null>(initialSelectedItem);
  const [isLoading, setIsLoading] = useState<boolean>(!initialFeed);

  useEffect(() => {
    if (initialFeed) {
      setBanner(initialFeed.banner);
      setCircles(initialFeed.circles);
      setIsLoading(false);
      return;
    }

    let active = true;
    async function load() {
      const cached = await readCachedEditorialFeed(audience);
      if (!active) return;
      if (cached && (cached.banner || cached.circles.length > 0)) {
        setBanner(cached.banner);
        setCircles(cached.circles);
        setIsLoading(false);
      } else {
        setIsLoading(true);
      }
      try {
        const res = await fetchEditorialFeedWithCache(audience);
        if (!active) return;
        if (res.banner || res.circles.length > 0) {
          setBanner(res.banner);
          setCircles(res.circles);
        } else if (!cached && usePreviewWhenEmpty) {
          const preview = getEditorialPreviewFeed(audience);
          setBanner(preview.banner);
          setCircles(preview.circles);
        } else if (!cached) {
          setBanner(null);
          setCircles([]);
        }
      } catch {
        if (!active) return;
        if (!cached && usePreviewWhenEmpty) {
          const preview = getEditorialPreviewFeed(audience);
          setBanner(preview.banner);
          setCircles(preview.circles);
        } else if (!cached) {
          setBanner(null);
          setCircles([]);
        }
      } finally {
        if (active) setIsLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [audience, initialFeed, usePreviewWhenEmpty]);

  useEffect(() => {
    if (!selectedItem || typeof window === 'undefined') return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setSelectedItem(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedItem]);

  // Si aucun contenu actif n'existe ou en cours de chargement sans contenu, masquer proprement
  if (isLoading || (!banner && circles.length === 0)) {
    return null;
  }

  const handleOpenItem = (item: EditorialItem) => {
    setSelectedItem(item);
  };

  const renderCtaAction = (item: EditorialItem, fullWidth = false) => {
    if (!item.ctaLabel && !item.ctaUrl) return null;
    const label = item.ctaLabel || 'En savoir plus';
    const safeUrl = sanitizeEditorialUrl(item.ctaUrl);

    const baseClasses = fullWidth
      ? 'inline-flex flex-1 min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#FF7A00] px-4 py-3 text-sm font-bold text-[#FFFFFF] transition-opacity hover:opacity-90 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7A00]'
      : 'inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[#FF7A00] px-4 py-2 text-sm font-bold text-[#FFFFFF] transition-opacity hover:opacity-90 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7A00]';

    if (safeUrl && isExternalEditorialUrl(safeUrl)) {
      return (
        <a
          href={safeUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(event) => event.stopPropagation()}
          className={baseClasses}
        >
          <span>{label}</span>
          <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
        </a>
      );
    }

    if (safeUrl && onNavigateCta) {
      return (
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            onNavigateCta(safeUrl, item);
          }}
          className={baseClasses}
        >
          <span>{label}</span>
          <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
        </button>
      );
    }

    if (!fullWidth) {
      return (
        <button
          type="button"
          onClick={() => handleOpenItem(item)}
          className={baseClasses}
        >
          <span>{label}</span>
          <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
        </button>
      );
    }

    return null;
  };

  return (
    <section
      aria-label="Annonces et actualités SUNGA"
      className="w-full max-w-full overflow-hidden bg-[#FFFFFF] dark:bg-[#151515] text-[#151515] dark:text-[#FFFFFF]"
    >
      {/* A. Grande bannière éditoriale */}
      {banner ? (
        <div
          className={`relative w-full overflow-hidden rounded-2xl bg-[#151515] ${
            isClientCompact ? 'mb-3' : 'mb-4'
          }`}
          data-testid="editorial-banner"
        >
          <div
            className={
              isClientCompact
                ? 'relative aspect-[16/9] w-full max-h-[192px] sm:aspect-[21/9] sm:max-h-[240px]'
                : 'relative aspect-[16/9] w-full max-h-[280px] sm:aspect-[21/9]'
            }
          >
            {banner.mediaType === 'video' ? (
              <video
                src={banner.mediaPath}
                poster={banner.thumbnailPath}
                preload="metadata"
                className="h-full w-full object-cover"
                muted
                playsInline
                loop
                autoPlay
                aria-label={banner.title}
              />
            ) : (
              <img
                src={banner.mediaPath}
                alt={banner.title}
                loading="eager"
                decoding="async"
                className="h-full w-full object-cover"
              />
            )}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#151515]/95 via-[#151515]/55 to-transparent"
            />
          </div>

          <div className={isClientCompact ? 'absolute inset-x-0 bottom-0 p-3.5 sm:p-5' : 'absolute inset-x-0 bottom-0 p-4 sm:p-6'}>
            <span className="mb-1.5 inline-block rounded-full bg-[#FF7A00] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#FFFFFF]">
              {getBadgeLabel(banner)}
            </span>
            <h2
              className={
                isClientCompact
                  ? 'text-[1.0625rem] font-extrabold leading-tight tracking-tight text-[#FFFFFF] sm:text-xl line-clamp-2'
                  : 'text-lg font-extrabold leading-tight tracking-tight text-[#FFFFFF] sm:text-2xl line-clamp-2'
              }
            >
              {banner.title}
            </h2>
            {banner.description ? (
              <p
                className={
                  isClientCompact
                    ? 'mt-0.5 max-w-xl text-[0.75rem] font-normal leading-snug text-[#FFFFFF]/85 sm:text-[0.8125rem] line-clamp-1'
                    : 'mt-1 max-w-xl text-xs font-normal leading-snug text-[#FFFFFF]/85 sm:text-sm line-clamp-2'
                }
              >
                {banner.description}
              </p>
            ) : null}
            {banner.ctaLabel || banner.ctaUrl ? (
              <div className={isClientCompact ? 'mt-2' : 'mt-3'}>{renderCtaAction(banner, false)}</div>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* B. Rangée horizontale de cercles (Annonces et publicités) */}
      {circles.length > 0 ? (
        <div
          className={`w-full overflow-x-auto ${isClientCompact ? 'pb-1' : 'pb-2'} snap-x snap-mandatory [scrollbar-width:none] [&::-webkit-scrollbar]:hidden`}
          data-testid="editorial-circles"
        >
          <div
            className={
              isClientCompact
                ? 'flex min-w-full justify-between gap-1.5 px-0.5 sm:justify-start sm:gap-4'
                : 'flex w-max gap-3.5 px-0.5'
            }
          >
            {circles.map((item) => {
              const previewImage =
                item.mediaType === 'image' ? item.mediaPath : item.thumbnailPath;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleOpenItem(item)}
                  className={
                    isClientCompact
                      ? 'snap-start flex min-w-[74px] flex-1 shrink-0 touch-manipulation cursor-pointer flex-col items-center rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7A00] sm:flex-none sm:w-[78px]'
                      : 'snap-start flex w-[76px] shrink-0 touch-manipulation cursor-pointer flex-col items-center rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7A00]'
                  }
                >
                  <div
                    className={
                      isClientCompact
                        ? 'h-[58px] w-[58px] rounded-full bg-[#FF7A00] p-[2px] transition-transform active:scale-95 sm:h-[68px] sm:w-[68px] sm:p-[2.5px]'
                        : 'h-[72px] w-[72px] rounded-full bg-[#FF7A00] p-[2.5px] transition-transform active:scale-95'
                    }
                  >
                    <div className="relative h-full w-full overflow-hidden rounded-full border-2 border-[#FFFFFF] dark:border-[#151515] bg-[#151515]">
                      {previewImage ? (
                        <img
                          src={previewImage}
                          alt={item.title}
                          loading="lazy"
                          decoding="async"
                          className="h-full w-full object-cover"
                        />
                      ) : null}
                      {item.mediaType === 'video' ? (
                        <span
                          aria-hidden="true"
                          className="absolute inset-0 flex items-center justify-center bg-[#151515]/35"
                        >
                          <Play className="h-5 w-5 fill-[#FFFFFF] text-[#FFFFFF]" />
                        </span>
                      ) : null}
                    </div>
                  </div>
                  <span
                    className={
                      isClientCompact
                        ? 'mt-1.5 w-full text-center text-[10.5px] font-semibold leading-tight text-[#151515] dark:text-[#FFFFFF] line-clamp-1'
                        : 'mt-1 w-full text-center text-[11px] font-semibold leading-tight text-[#151515] dark:text-[#FFFFFF] line-clamp-1'
                    }
                  >
                    {item.title}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      {/* Modale de détail au toucher d'une annonce ou publicité */}
      {selectedItem ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="editorial-modal-title"
          onClick={() => setSelectedItem(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#151515]/75 p-4"
        >
          <div
            onClick={(event) => event.stopPropagation()}
            className="relative w-full max-w-md overflow-hidden rounded-2xl border border-[#151515]/10 dark:border-[#FFFFFF]/15 bg-[#FFFFFF] dark:bg-[#151515] text-[#151515] dark:text-[#FFFFFF]"
          >
            <div className="relative aspect-[16/10] w-full bg-[#151515]">
              {selectedItem.mediaType === 'video' ? (
                <video
                  src={selectedItem.mediaPath}
                  poster={selectedItem.thumbnailPath}
                  preload="metadata"
                  className="h-full w-full object-cover"
                  controls
                  muted
                  playsInline
                />
              ) : (
                <img
                  src={selectedItem.mediaPath}
                  alt={selectedItem.title}
                  loading="eager"
                  decoding="async"
                  className="h-full w-full object-cover"
                />
              )}
              <button
                type="button"
                onClick={() => setSelectedItem(null)}
                aria-label="Fermer"
                className="absolute right-3 top-3 flex h-10 w-10 items-center justify-center rounded-full bg-[#151515]/80 text-[#FFFFFF] transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7A00]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="p-5 sm:p-6">
              <span className="mb-2 inline-block rounded-full bg-[#FF7A00] px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[#FFFFFF]">
                {getBadgeLabel(selectedItem)}
              </span>
              <h3
                id="editorial-modal-title"
                className="text-lg font-extrabold leading-tight text-[#151515] dark:text-[#FFFFFF] sm:text-xl"
              >
                {selectedItem.title}
              </h3>
              {selectedItem.description ? (
                <p className="mt-2 text-sm leading-relaxed text-[#151515]/75 dark:text-[#FFFFFF]/80">
                  {selectedItem.description}
                </p>
              ) : null}

              <div className="mt-5 flex gap-3">
                {renderCtaAction(selectedItem, true)}
                <button
                  type="button"
                  onClick={() => setSelectedItem(null)}
                  className="min-h-[44px] flex-1 rounded-xl border border-[#151515]/15 dark:border-[#FFFFFF]/20 bg-[#FFFFFF] dark:bg-[#151515] px-4 py-3 text-sm font-bold text-[#151515] dark:text-[#FFFFFF] transition-opacity hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7A00]"
                >
                  Fermer
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
};
