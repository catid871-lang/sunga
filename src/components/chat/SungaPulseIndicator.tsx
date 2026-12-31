import React from 'react';
import { SungaPulseActivity } from '../../chat/sungaPulse';
import { useSungaI18n } from '../../i18n';
import { getSungaPulseCopy } from '../../i18n/locales/pulseNotif25';

interface SungaPulseParticlesProps {
  size?: 'sm' | 'md';
}

/**
 * A. PULSE DOTS — Trois particules orange (#FF7A00) de formes légèrement différentes.
 * Signature visuelle propre à SUNGA (aucune copie d'application tierce).
 */
export const SungaPulseDotsGlyph: React.FC<SungaPulseParticlesProps> = ({ size = 'md' }) => (
  <span
    className={`sunga-pulse-dots ${size === 'sm' ? 'sunga-pulse-dots-sm' : ''}`}
    aria-hidden="true"
  >
    <span className="sunga-pulse-particle sunga-pulse-particle-a" />
    <span className="sunga-pulse-particle sunga-pulse-particle-b" />
    <span className="sunga-pulse-particle sunga-pulse-particle-c" />
  </span>
);

/**
 * B. PULSE WAVE — Petite onde organique lumineuse composée de 5 éléments.
 * Utilisée exclusivement lorsque l'interlocuteur prépare réellement une réponse
 * (réponse ciblée, pièce jointe ou upload en cours).
 */
export const SungaPulseWaveGlyph: React.FC<SungaPulseParticlesProps> = ({ size = 'md' }) => (
  <span
    className={`sunga-pulse-wave ${size === 'sm' ? 'sunga-pulse-wave-sm' : ''}`}
    aria-hidden="true"
  >
    <span className="sunga-pulse-wave-bar sunga-pulse-wave-bar-1" />
    <span className="sunga-pulse-wave-bar sunga-pulse-wave-bar-2" />
    <span className="sunga-pulse-wave-bar sunga-pulse-wave-bar-3" />
    <span className="sunga-pulse-wave-bar sunga-pulse-wave-bar-4" />
    <span className="sunga-pulse-wave-bar sunga-pulse-wave-bar-5" />
  </span>
);

export function getSungaPulseLabel(
  activity: SungaPulseActivity,
  language?: string | null,
): string {
  const copy = getSungaPulseCopy(language ?? 'fr');
  if (activity === 'typing') return copy.typing;
  if (activity === 'preparing') return copy.preparing;
  return '';
}

interface SungaPulseHeaderStatusProps {
  activity: SungaPulseActivity;
}

/**
 * Indicateur discret affiché sous le nom de l'interlocuteur dans l'en-tête.
 */
export const SungaPulseHeaderStatus: React.FC<SungaPulseHeaderStatusProps> = ({
  activity,
}) => {
  const { language } = useSungaI18n();
  if (activity === 'idle') return null;
  const label = getSungaPulseLabel(activity, language);

  return (
    <small
      data-testid="sunga-pulse-header-status"
      data-pulse-activity={activity}
      className="sunga-pulse-enter flex min-w-0 items-center gap-1.5 truncate font-['Inter',sans-serif] text-[13px] leading-[1.25] font-medium text-[#FF7A00] dark:text-[#FF9A3D]"
    >
      {activity === 'typing' ? (
        <SungaPulseDotsGlyph size="sm" />
      ) : (
        <SungaPulseWaveGlyph size="sm" />
      )}
      <span className="truncate">{label}</span>
    </small>
  );
};

interface SungaPulseActivityZoneProps {
  activity: SungaPulseActivity;
  participantName: string;
}

/**
 * Zone d'activité SUNGA Pulse dans le fil de discussion.
 * Palette officielle : blanc dominant, contraste noir, signature #FF7A00,
 * typographie Manrope / Inter, transition douce sans rebond excessif.
 */
export const SungaPulseActivityZone: React.FC<SungaPulseActivityZoneProps> = ({
  activity,
  participantName,
}) => {
  const { language } = useSungaI18n();
  if (activity === 'idle') return null;
  const label = getSungaPulseLabel(activity, language);
  const firstName = participantName.trim().split(/\s+/)[0] || participantName;

  return (
    <div
      data-testid="sunga-pulse-activity-zone"
      data-pulse-activity={activity}
      role="status"
      aria-live="polite"
      aria-label={`${participantName} ${label}`}
      className="sunga-pulse-enter mt-2 flex items-center justify-start"
    >
      <div className="inline-flex max-w-[92%] items-center gap-2.5 rounded-[18px] rounded-bl-[6px] border border-[#F0EAE3] bg-[#FFFFFF] px-3.5 py-2 text-[#151210] shadow-[0_2px_10px_rgba(21,18,16,0.06)] dark:border-[#332E2A] dark:bg-[#1D1A18] dark:text-[#FFFFFF] dark:shadow-[0_2px_12px_rgba(0,0,0,0.35)]">
        {activity === 'typing' ? (
          <SungaPulseDotsGlyph size="md" />
        ) : (
          <SungaPulseWaveGlyph size="md" />
        )}
        <span className="min-w-0 truncate font-['Inter',sans-serif] text-[13px] leading-[1.3] font-medium text-[#151210] dark:text-[#F5F2EF]">
          <span className="font-['Manrope',sans-serif] font-semibold">{firstName}</span>{' '}
          <span className="text-[#FF7A00] dark:text-[#FF9A3D]">{label}</span>
        </span>
      </div>
    </div>
  );
};

interface SungaPulseListPreviewProps {
  activity: SungaPulseActivity;
}

/**
 * Aperçu discret pour la liste de conversations (plusieurs discussions simultanées).
 */
export const SungaPulseListPreview: React.FC<SungaPulseListPreviewProps> = ({ activity }) => {
  const { language } = useSungaI18n();
  if (activity === 'idle') return null;
  const label = getSungaPulseLabel(activity, language);

  return (
    <p
      data-testid="sunga-pulse-list-preview"
      data-pulse-activity={activity}
      className="flex min-w-0 flex-1 items-center gap-1.5 font-['Inter',sans-serif] text-[14px] leading-[1.35] font-medium text-[#FF7A00] dark:text-[#FF9A3D]"
    >
      {activity === 'typing' ? (
        <SungaPulseDotsGlyph size="sm" />
      ) : (
        <SungaPulseWaveGlyph size="sm" />
      )}
      <span className="block min-w-0 flex-1 truncate">{label}</span>
    </p>
  );
};
