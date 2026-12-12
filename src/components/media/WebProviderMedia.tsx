import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ImageOff,
  Play,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { RealisationMediaItem } from '../../data/sungaMockData';

interface WebProviderImageProps {
  src?: string;
  alt: string;
  fallbackInitials?: string;
  fallbackShade?: string;
  className?: string;
  aspectClassName?: string;
}

/**
 * Image de prestataire optimisée (chargement léger, gestion chargement / erreur / absence).
 */
export const WebProviderImage: React.FC<WebProviderImageProps> = ({
  src,
  alt,
  fallbackInitials,
  fallbackShade = '#000000',
  className = '',
  aspectClassName = 'aspect-[16/10]',
}) => {
  const [status, setStatus] = useState<'loading' | 'loaded' | 'error'>(
    src ? 'loading' : 'error',
  );

  useEffect(() => {
    setStatus(src ? 'loading' : 'error');
  }, [src]);

  if (!src || status === 'error') {
    return (
      <div
        className={`relative flex w-full flex-col items-center justify-center overflow-hidden rounded-2xl border border-[#D9D9D9] bg-[#F2F2F2] text-center ${aspectClassName} ${className}`}
        role="img"
        aria-label={alt}
      >
        {fallbackInitials ? (
          <div
            className="flex h-12 w-12 items-center justify-center rounded-2xl text-[1.125rem] font-bold text-[#FFFFFF]"
            style={{ backgroundColor: fallbackShade }}
          >
            {fallbackInitials}
          </div>
        ) : (
          <ImageOff className="h-7 w-7 text-[#737373]" aria-hidden="true" />
        )}
        <span className="mt-2 px-3 text-[0.8125rem] font-medium text-[#4D4D4D]">
          {src ? 'Média indisponible (démo locale)' : 'Aucun média disponible'}
        </span>
      </div>
    );
  }

  return (
    <div
      className={`relative w-full overflow-hidden rounded-2xl border border-[#D9D9D9] bg-[#F2F2F2] ${aspectClassName} ${className}`}
    >
      {status === 'loading' ? (
        <div
          aria-hidden="true"
          className="absolute inset-0 animate-pulse bg-[#F2F2F2]"
        />
      ) : null}
      <img
        src={src}
        alt={alt}
        loading="lazy"
        decoding="async"
        onLoad={() => setStatus('loaded')}
        onError={() => setStatus('error')}
        className={`h-full w-full object-cover transition-opacity duration-200 ${
          status === 'loaded' ? 'opacity-100' : 'opacity-0'
        }`}
      />
    </div>
  );
};

interface WebProviderVideoPreviewProps {
  videoUrl?: string;
  posterUrl?: string;
  title: string;
  durationLabel?: string;
  isPlayingInline: boolean;
  isMuted: boolean;
  onToggleInlineMute?: () => void;
  onOpenFullscreen: () => void;
  aspectClassName?: string;
}

/**
 * Aperçu vidéo de présentation :
 * - Respecte la règle « une seule vidéo active à la fois » via `isPlayingInline`
 * - Lecture automatique silencieuse uniquement si autorisée par l'utilisateur et sans reduced-motion
 * - Bouton de lecture bien visible pour ouvrir le lecteur plein écran
 */
export const WebProviderVideoPreview: React.FC<WebProviderVideoPreviewProps> = ({
  videoUrl,
  posterUrl,
  title,
  durationLabel,
  isPlayingInline,
  isMuted,
  onToggleInlineMute,
  onOpenFullscreen,
  aspectClassName = 'aspect-[16/10]',
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [hasError, setHasError] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = isMuted;
  }, [isMuted]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !videoUrl || hasError) return;

    if (isPlayingInline) {
      const playPromise = video.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          // Lecture silencieuse bloquée par politique navigateur : le bouton lecture reste visible
        });
      }
    } else {
      video.pause();
    }
  }, [isPlayingInline, videoUrl, hasError]);

  if (!videoUrl || hasError) {
    return (
      <div
        className={`relative flex w-full flex-col items-center justify-center rounded-2xl border border-[#D9D9D9] bg-[#F2F2F2] p-4 text-center ${aspectClassName}`}
      >
        <AlertCircle className="h-7 w-7 text-[#737373]" aria-hidden="true" />
        <p className="mt-2 text-[0.875rem] font-medium text-[#4D4D4D]">
          {videoUrl
            ? 'Vidéo de démonstration non lisible sur cet appareil.'
            : 'Aucune vidéo de présentation fournie.'}
        </p>
      </div>
    );
  }

  return (
    <div
      className={`group relative w-full overflow-hidden rounded-2xl border border-[#D9D9D9] bg-[#000000] ${aspectClassName}`}
    >
      <video
        ref={videoRef}
        src={videoUrl}
        poster={posterUrl}
        muted={isMuted}
        loop
        playsInline
        preload="metadata"
        onWaiting={() => setIsBuffering(true)}
        onCanPlay={() => setIsBuffering(false)}
        onError={() => setHasError(true)}
        className="h-full w-full object-cover"
      />

      {!isPlayingInline && posterUrl ? (
        <img
          src={posterUrl}
          alt={title}
          loading="lazy"
          decoding="async"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover"
        />
      ) : null}

      {isBuffering ? (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#000000]/35">
          <span className="rounded-lg bg-[#000000]/80 px-2.5 py-1 text-[0.75rem] font-medium text-[#FFFFFF]">
            Chargement vidéo...
          </span>
        </div>
      ) : null}

      {/* Bouton principal pour ouvrir le lecteur plein écran */}
      <button
        type="button"
        onClick={onOpenFullscreen}
        aria-label={`Lire la vidéo en plein écran : ${title}`}
        className="absolute inset-0 flex cursor-pointer items-center justify-center bg-gradient-to-t from-[#000000]/65 via-transparent to-[#000000]/15 transition-colors hover:bg-[#000000]/30 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7900]"
      >
        <span className="flex h-14 w-14 items-center justify-center rounded-full border-2 border-[#FFFFFF] bg-[#FF7900] text-[#FFFFFF] shadow-[0_6px_18px_rgba(0,0,0,0.45)] transition-transform group-hover:scale-105">
          <Play className="ml-0.5 h-6 w-6 fill-current" aria-hidden="true" />
        </span>
      </button>

      {/* Indicateurs en bas de la vidéo */}
      <div className="pointer-events-none absolute inset-x-2.5 bottom-2.5 flex items-center justify-between gap-2">
        <span className="rounded-lg bg-[#000000]/80 px-2.5 py-1 text-[0.75rem] font-bold text-[#FFFFFF]">
          Vidéo{durationLabel ? ` · ${durationLabel}` : ''}
        </span>

        {onToggleInlineMute ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleInlineMute();
            }}
            aria-label={isMuted ? 'Activer le son de l’aperçu' : 'Couper le son de l’aperçu'}
            className="pointer-events-auto flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-[#FFFFFF]/30 bg-[#000000]/80 text-[#FFFFFF] transition-colors hover:border-[#FF7900] hover:bg-[#FF7900]"
          >
            {isMuted ? (
              <VolumeX className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Volume2 className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        ) : null}
      </div>
    </div>
  );
};

interface WebRealisationGalleryProps {
  items: readonly RealisationMediaItem[];
  providerName: string;
}

/**
 * Galerie réutilisable des réalisations du prestataire (avec état vide propre).
 */
export const WebRealisationGallery: React.FC<WebRealisationGalleryProps> = ({
  items,
  providerName,
}) => {
  if (!items || items.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border-[1.5px] border-dashed border-[#D9D9D9] bg-[#F2F2F2] p-5 text-center">
        <ImageOff className="h-6 w-6 text-[#737373]" aria-hidden="true" />
        <p className="mt-2 text-[0.9375rem] font-medium text-[#4D4D4D]">
          Aucune photo de réalisation ajoutée pour le moment.
        </p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {items.map((item) => (
        <figure
          key={item.id}
          className="overflow-hidden rounded-2xl border-[1.5px] border-[#D9D9D9] bg-[#FFFFFF] p-2.5"
        >
          <WebProviderImage
            src={item.mediaUrl}
            alt={`${item.title} — réalisation de ${providerName}`}
            aspectClassName="aspect-[16/10]"
          />
          <figcaption className="mt-2 px-1">
            <p className="text-[0.9375rem] font-bold text-[#000000]">{item.title}</p>
            <p className="mt-0.5 text-[0.875rem] text-[#4D4D4D]">{item.caption}</p>
          </figcaption>
        </figure>
      ))}
    </div>
  );
};
