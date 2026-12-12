import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  BadgeCheck,
  Pause,
  Play,
  Sparkles,
  UserCheck,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { DemoProvider } from '../../data/sungaMockData';

export interface FullscreenVideoTarget {
  provider: DemoProvider;
  videoUrl: string;
  posterUrl?: string;
  title: string;
  isPromoted?: boolean;
}

interface WebFullscreenVideoModalProps {
  target: FullscreenVideoTarget | null;
  onClose: () => void;
  onViewProfile: (provider: DemoProvider) => void;
}

function formatSeconds(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const whole = Math.floor(sec);
  const mins = Math.floor(whole / 60);
  const secs = whole % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

/**
 * Lecteur vidéo plein écran SUNGA :
 * - Lecture et pause
 * - Contrôle du volume & muet
 * - Bouton Retour
 * - Nom du prestataire, métier et bouton « Voir le profil »
 */
export const WebFullscreenVideoModal: React.FC<WebFullscreenVideoModalProps> = ({
  target,
  onClose,
  onViewProfile,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(true);
  const [isMuted, setIsMuted] = useState(false);
  const [volume, setVolume] = useState(0.8);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    if (!target) return;
    setIsPlaying(true);
    setHasError(false);
    setCurrentTime(0);
    setDuration(0);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === ' ') {
        e.preventDefault();
        togglePlay();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [target, onClose]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !target) return;
    video.volume = volume;
    video.muted = isMuted;
  }, [volume, isMuted, target]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !target) return;
    video.play().catch(() => {
      setIsPlaying(false);
    });
  }, [target]);

  if (!target) return null;

  const togglePlay = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      video
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => setIsPlaying(false));
    } else {
      video.pause();
      setIsPlaying(false);
    }
  };

  const toggleMute = () => {
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    if (!nextMuted && volume === 0) {
      setVolume(0.7);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="fullscreen-video-provider-name"
      className="fixed inset-0 z-50 flex flex-col justify-between bg-[#000000] text-[#FFFFFF]"
    >
      {/* Barre supérieure : Retour + badges */}
      <header className="relative z-10 flex items-center justify-between gap-3 border-b border-[#FFFFFF]/15 bg-[#000000]/85 px-4 py-3 sm:px-6">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex min-h-[46px] cursor-pointer items-center gap-2 rounded-xl border border-[#FFFFFF]/25 bg-[#FFFFFF]/10 px-3.5 py-2 text-[0.9375rem] font-bold text-[#FFFFFF] transition-colors hover:border-[#FF7900] hover:bg-[#FF7900] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7900]"
        >
          <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          <span>Retour</span>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          {target.isPromoted ? (
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#FF7900] px-2.5 py-1 text-[0.8125rem] font-bold text-[#FFFFFF]">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Mis en avant
            </span>
          ) : null}
          {target.provider.isVerified ? (
            <span className="inline-flex items-center gap-1 rounded-lg border border-[#FFFFFF]/25 bg-[#FFFFFF]/10 px-2.5 py-1 text-[0.8125rem] font-medium text-[#FFFFFF]">
              <BadgeCheck className="h-3.5 w-3.5 text-[#FF922E]" aria-hidden="true" />
              Vérifié (démo)
            </span>
          ) : null}
        </div>
      </header>

      {/* Zone vidéo verticale plein écran */}
      <div className="relative flex flex-1 items-center justify-center overflow-hidden bg-[#000000] px-3 py-3 sm:px-6">
        {hasError ? (
          <div className="max-w-sm rounded-2xl border border-[#FFFFFF]/20 bg-[#FFFFFF]/10 p-6 text-center">
            <p className="text-[1rem] font-bold text-[#FFFFFF]">
              Impossible de lire la vidéo de démonstration.
            </p>
            <p className="mt-1.5 text-[0.9375rem] text-[#D9D9D9]">
              Vous pouvez tout de même consulter la fiche complète du prestataire.
            </p>
          </div>
        ) : (
          <div className="relative flex h-full max-h-[68dvh] w-full max-w-[380px] items-center justify-center overflow-hidden rounded-2xl border border-[#FFFFFF]/20 bg-[#0D0D0D] shadow-[0_12px_36px_rgba(0,0,0,0.65)]">
            <video
              ref={videoRef}
              src={target.videoUrl}
              poster={target.posterUrl}
              playsInline
              loop
              onClick={togglePlay}
              onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
              onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
              onPlay={() => setIsPlaying(true)}
              onPause={() => setIsPlaying(false)}
              onError={() => setHasError(true)}
              className="aspect-[9/16] h-full w-full cursor-pointer object-cover"
            />
          </div>
        )}
      </div>

      {/* Contrôles vidéo + identité prestataire + CTA Voir le profil */}
      <footer className="relative z-10 border-t border-[#FFFFFF]/15 bg-[#000000]/92 px-4 py-4 sm:px-6">
        <div className="mx-auto max-w-4xl space-y-4">
          {/* Barre de progression & contrôles */}
          <div className="space-y-2.5">
            <div className="flex items-center gap-3">
              <span className="w-10 text-[0.8125rem] font-medium tabular-nums text-[#D9D9D9]">
                {formatSeconds(currentTime)}
              </span>
              <input
                type="range"
                min={0}
                max={duration || 1}
                step={0.1}
                value={Math.min(currentTime, duration || 1)}
                onChange={(e) => {
                  const next = Number(e.target.value);
                  if (videoRef.current) {
                    videoRef.current.currentTime = next;
                  }
                  setCurrentTime(next);
                }}
                aria-label="Position de lecture"
                className="h-2 flex-1 cursor-pointer accent-[#FF7900]"
              />
              <span className="w-10 text-right text-[0.8125rem] font-medium tabular-nums text-[#D9D9D9]">
                {formatSeconds(duration)}
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={togglePlay}
                  aria-label={isPlaying ? 'Mettre en pause' : 'Lire la vidéo'}
                  className="inline-flex min-h-[46px] cursor-pointer items-center gap-2 rounded-xl border border-[#FF7900] bg-[#FF7900] px-4 py-2 text-[0.9375rem] font-bold text-[#FFFFFF] transition-colors hover:border-[#FF922E] hover:bg-[#FF922E]"
                >
                  {isPlaying ? (
                    <>
                      <Pause className="h-4 w-4 fill-current" aria-hidden="true" />
                      <span>Pause</span>
                    </>
                  ) : (
                    <>
                      <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                      <span>Lecture</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={toggleMute}
                  aria-label={isMuted ? 'Activer le volume' : 'Couper le son'}
                  className="inline-flex min-h-[46px] cursor-pointer items-center gap-2 rounded-xl border border-[#FFFFFF]/25 bg-[#FFFFFF]/10 px-3.5 py-2 text-[0.9375rem] font-medium text-[#FFFFFF] hover:border-[#FF7900]"
                >
                  {isMuted || volume === 0 ? (
                    <VolumeX className="h-4 w-4 text-[#FF922E]" aria-hidden="true" />
                  ) : (
                    <Volume2 className="h-4 w-4 text-[#FF922E]" aria-hidden="true" />
                  )}
                  <span className="hidden sm:inline">
                    {isMuted || volume === 0 ? 'Muet' : 'Volume'}
                  </span>
                </button>

                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={isMuted ? 0 : volume}
                  onChange={(e) => {
                    const nextVol = Number(e.target.value);
                    setVolume(nextVol);
                    setIsMuted(nextVol === 0);
                  }}
                  aria-label="Niveau sonore"
                  className="w-24 cursor-pointer accent-[#FF7900]"
                />
              </div>

              <span className="text-[0.875rem] text-[#D9D9D9]">{target.title}</span>
            </div>
          </div>

          {/* Identité & action profil */}
          <div className="flex flex-col gap-3 rounded-2xl border border-[#FFFFFF]/15 bg-[#FFFFFF]/10 p-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2
                id="fullscreen-video-provider-name"
                className="text-[1.125rem] font-bold text-[#FFFFFF]"
              >
                {target.provider.fullName}
              </h2>
              <p className="text-[0.9375rem] font-bold text-[#FF922E]">
                {target.provider.profession} · {target.provider.commune}
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                onClose();
                onViewProfile(target.provider);
              }}
              className="inline-flex min-h-[48px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#FF7900] bg-[#FF7900] px-5 py-2.5 text-[0.9375rem] font-bold text-[#FFFFFF] transition-colors hover:border-[#FF922E] hover:bg-[#FF922E]"
            >
              <UserCheck className="h-4 w-4" aria-hidden="true" />
              <span>Voir le profil</span>
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
