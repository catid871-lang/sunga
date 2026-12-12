import React, { useEffect } from 'react';
import {
  CheckCircle2,
  MapPin,
  MessageCircle,
  PlayCircle,
  Star,
  X,
} from 'lucide-react';
import { DemoProvider } from '../../data/sungaMockData';

interface WebProviderDetailModalProps {
  provider: DemoProvider | null;
  onClose: () => void;
  onStartChat: (provider: DemoProvider) => void;
}

export const WebProviderDetailModal: React.FC<WebProviderDetailModalProps> = ({
  provider,
  onClose,
  onStartChat,
}) => {
  useEffect(() => {
    if (!provider) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [provider, onClose]);

  if (!provider) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="provider-modal-title"
        className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-t-[24px] border border-[#343B5C] bg-[#05091F] p-5 text-[#F5F7FF] shadow-[0_16px_48px_rgba(8,127,245,0.28)] sm:rounded-[24px] sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between border-b border-[#343B5C]/70 pb-3">
          <span className="text-[12px] font-medium uppercase tracking-wider text-[#087FF5]">
            Profil de démonstration
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer la fiche prestataire"
            className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl text-[#F5F7FF]/80 transition-colors hover:bg-[#343B5C]/45 hover:text-[#F5F7FF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#087FF5]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Identité */}
        <div className="flex items-start gap-3.5">
          <div
            className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-[#087FF5]/50 text-[18px] font-bold text-[#F5F7FF]"
            style={{ backgroundColor: provider.accentShade }}
          >
            {provider.initials}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 id="provider-modal-title" className="text-[20px] font-bold text-[#F5F7FF]">
                {provider.fullName}
              </h2>
              {provider.isVerified ? (
                <span className="inline-flex items-center gap-1 text-[12px] font-medium text-[#087FF5]">
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  Vérifié (démo)
                </span>
              ) : null}
            </div>
            <p className="text-[14px] font-medium text-[#087FF5]">{provider.profession}</p>
            <p className="mt-1 flex items-center gap-1 text-[13px] text-[#F5F7FF]/70">
              <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              {provider.commune}, {provider.quartier} · {provider.yearsExperience} ans d'exp.
            </p>
          </div>
        </div>

        {/* Note & tarif */}
        <div className="mt-4 grid grid-cols-2 gap-3 rounded-2xl border border-[#343B5C]/75 bg-black/35 p-3.5">
          <div>
            <p className="text-[11.5px] text-[#F5F7FF]/55">Note fictive</p>
            <p className="mt-0.5 flex items-center gap-1.5 text-[14.5px] font-bold text-[#F5F7FF]">
              <Star className="h-4 w-4 fill-[#087FF5] text-[#087FF5]" aria-hidden="true" />
              {provider.rating.toFixed(1)} ({provider.reviewCount})
            </p>
          </div>
          <div>
            <p className="text-[11.5px] text-[#F5F7FF]/55">Tarif indicatif</p>
            <p className="mt-0.5 text-[14.5px] font-bold text-[#F5F7FF]">
              {provider.priceLabel}
            </p>
          </div>
        </div>

        {/* À propos */}
        <div className="mt-4">
          <h3 className="text-[14px] font-bold text-[#F5F7FF]">À propos</h3>
          <p className="mt-1 text-[13.5px] leading-5 text-[#F5F7FF]/75">{provider.bio}</p>
        </div>

        {/* Compétences */}
        <div className="mt-4">
          <h3 className="text-[14px] font-bold text-[#F5F7FF]">Compétences clés</h3>
          <ul className="mt-1.5 flex flex-wrap gap-2">
            {provider.skills.map((skill) => (
              <li
                key={skill}
                className="rounded-lg border border-[#343B5C] bg-[#05091F] px-2.5 py-1 text-[12.5px] text-[#F5F7FF]/85"
              >
                {skill}
              </li>
            ))}
          </ul>
        </div>

        {/* Emplacements portfolio & vidéo de démonstration */}
        <div className="mt-4 space-y-2 rounded-2xl border border-[#343B5C]/75 bg-black/30 p-3.5">
          <div className="flex items-center gap-2 text-[13px] font-medium text-[#087FF5]">
            <PlayCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{provider.videoDemoTitle}</span>
          </div>
          <p className="text-[12.5px] text-[#F5F7FF]/65">
            Portfolio (démo) : {provider.portfolioPlaceholders.join(' · ')}
          </p>
        </div>

        <button
          type="button"
          onClick={() => onStartChat(provider)}
          className="mt-5 flex min-h-[50px] w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-[#087FF5] px-4 py-3 text-[15px] font-bold text-[#F5F7FF] shadow-[0_8px_22px_rgba(8,127,245,0.36)] transition-all hover:bg-[#087FF5]/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#087FF5]"
        >
          <MessageCircle className="h-5 w-5" aria-hidden="true" />
          <span>Envoyer un message (démo)</span>
        </button>
      </div>
    </div>
  );
};
