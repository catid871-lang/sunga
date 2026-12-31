import React, { useEffect, useMemo, useState } from 'react';
import { getSystemStateDefinition } from './systemStateCatalog';
import { SystemStateIcon } from './SystemStateIcons';
import {
  SystemStateContextPayload,
  SystemStateId,
  SystemStateWaveVariant,
} from './systemStateTypes';
import { SungaLoader } from '../components/SungaLoader';
import { useSungaI18n } from '../i18n';
import { getSystemStateLocalePack } from '../i18n/locales/systemStates25';
import { getNotificationCenterCopy } from '../i18n/locales/pulseNotif25';

export interface SungaSystemStateScreenProps {
  stateId: SystemStateId;
  payload?: SystemStateContextPayload;
  /** Mode plein écran superposé (par défaut) ou intégré dans un conteneur. */
  variant?: 'fullscreen' | 'inline';
  /** Fermeture optionnelle (ignorée si l'état est non dismissable). */
  onDismiss?: () => void;
  /** Force l'affichage d'un chargement sur le bouton principal. */
  isBusy?: boolean;
}

const SystemStateWaves: React.FC<{ variant: SystemStateWaveVariant }> = ({
  variant,
}) => {
  const paths = useMemo(() => {
    if (variant === 1) {
      return [
        { d: 'M-40 245 C 120 220, 260 175, 440 120', stroke: '#FFB95A', opacity: 0.42, width: 1.5 },
        { d: 'M-40 262 C 125 234, 265 186, 440 132', stroke: '#FF9824', opacity: 0.34, width: 1.2 },
        { d: 'M-40 280 C 130 248, 270 198, 440 144', stroke: '#FF7A00', opacity: 0.25, width: 1.1 },
        { d: 'M-40 298 C 138 264, 278 214, 440 160', stroke: '#FFC982', opacity: 0.28, width: 1.0 },
        { d: 'M-40 318 C 148 282, 286 232, 440 178', stroke: '#FF8A00', opacity: 0.18, width: 1.0 },
        { d: 'M-40 165 C 95 215, 290 250, 440 228', stroke: '#FFD296', opacity: 0.3, width: 1.1 },
        { d: 'M-40 185 C 102 232, 295 266, 440 244', stroke: '#FFA63B', opacity: 0.22, width: 1.0 },
      ];
    }
    if (variant === 2) {
      return [
        { d: 'M-40 130 C 110 210, 290 225, 440 138', stroke: '#FFB95A', opacity: 0.4, width: 1.4 },
        { d: 'M-40 152 C 115 224, 285 240, 440 160', stroke: '#FF9119', opacity: 0.3, width: 1.2 },
        { d: 'M-40 176 C 120 238, 280 256, 440 184', stroke: '#FF7A00', opacity: 0.22, width: 1.0 },
        { d: 'M-40 285 C 120 225, 280 225, 440 285', stroke: '#FFC77D', opacity: 0.36, width: 1.3 },
        { d: 'M-40 305 C 125 242, 275 242, 440 305', stroke: '#FFA12E', opacity: 0.26, width: 1.1 },
        { d: 'M-40 326 C 130 262, 270 262, 440 326', stroke: '#FF7A00', opacity: 0.16, width: 1.0 },
      ];
    }
    return [
      { d: 'M-40 210 C 80 140, 210 280, 320 215 C 375 182, 415 162, 440 152', stroke: '#FFB95A', opacity: 0.4, width: 1.4 },
      { d: 'M-40 228 C 85 158, 212 296, 325 232 C 378 200, 415 180, 440 172', stroke: '#FF951C', opacity: 0.32, width: 1.2 },
      { d: 'M-40 248 C 90 178, 215 314, 330 250 C 382 220, 418 200, 440 192', stroke: '#FF7A00', opacity: 0.22, width: 1.0 },
      { d: 'M-40 270 C 98 202, 220 330, 336 270 C 386 244, 420 224, 440 216', stroke: '#FFC985', opacity: 0.26, width: 1.1 },
      { d: 'M-40 178 C 110 260, 270 155, 440 256', stroke: '#FFA83F', opacity: 0.2, width: 1.0 },
    ];
  }, [variant]);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 overflow-hidden"
    >
      <svg
        viewBox="0 0 400 420"
        preserveAspectRatio="xMidYMid slice"
        className="h-[360px] w-full sm:h-[420px] sunga-state-waves-drift"
        fill="none"
      >
        {paths.map((p, idx) => (
          <path
            key={`${variant}-${idx}`}
            d={p.d}
            stroke={p.stroke}
            strokeWidth={p.width}
            strokeOpacity={p.opacity}
            strokeLinecap="round"
          />
        ))}
      </svg>
    </div>
  );
};

export const SungaSystemStateScreen: React.FC<SungaSystemStateScreenProps> = ({
  stateId,
  payload,
  variant = 'fullscreen',
  onDismiss,
  isBusy = false,
}) => {
  const { language } = useSungaI18n();
  const localePack = useMemo(() => getSystemStateLocalePack(language), [language]);
  const notifCopy = useMemo(() => getNotificationCenterCopy(language), [language]);
  const def = getSystemStateDefinition(stateId);
  const localizedDef = localePack.states[stateId] ?? {
    title: def.title,
    message: def.message,
    primaryLabel: def.primaryLabel,
  };
  const [internalBusy, setInternalBusy] = useState(false);
  const [cooldownLeft, setCooldownLeft] = useState<number>(() =>
    stateId === 'rate_limited' && payload?.retryAfterSeconds
      ? Math.max(0, Math.ceil(payload.retryAfterSeconds))
      : 0,
  );

  useEffect(() => {
    if (stateId === 'rate_limited' && payload?.retryAfterSeconds) {
      setCooldownLeft(Math.max(0, Math.ceil(payload.retryAfterSeconds)));
    } else {
      setCooldownLeft(0);
    }
  }, [stateId, payload?.retryAfterSeconds]);

  useEffect(() => {
    if (cooldownLeft <= 0) return;
    const timer = window.setInterval(() => {
      setCooldownLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownLeft]);

  const busy = isBusy || internalBusy;
  const isRateLimitWaiting = stateId === 'rate_limited' && cooldownLeft > 0;

  const secondaryText =
    payload?.secondaryLabel ??
    (def.secondaryLabel ? localePack.secondaryBack : undefined) ??
    (payload?.onSecondary ? localePack.secondaryBack : undefined);

  const handlePrimaryClick = async () => {
    if (busy) return;
    if (payload?.onPrimary) {
      try {
        setInternalBusy(true);
        await payload.onPrimary();
      } finally {
        setInternalBusy(false);
      }
      return;
    }

    // Actions par défaut sûres et réelles si aucun handler spécifique n'est transmis
    switch (def.recoveryStrategy) {
      case 'reload_app':
      case 'refresh_check':
      case 'open_update':
        if (payload?.updateUrl && typeof window !== 'undefined') {
          window.location.assign(payload.updateUrl);
          return;
        }
        if (typeof window !== 'undefined') {
          window.location.reload();
        }
        return;
      case 'navigate_home':
        if (typeof window !== 'undefined' && window.location.pathname !== '/') {
          window.history.pushState({}, '', '/');
        }
        onDismiss?.();
        return;
      case 'contact_support':
        if (payload?.supportChannel && typeof window !== 'undefined') {
          window.location.assign(payload.supportChannel);
          return;
        }
        onDismiss?.();
        return;
      case 'retry_operation':
      case 'reupload_file':
      case 'pick_another_file':
      case 'acknowledge_settings':
      case 'wait_cooldown':
      case 'go_back':
      case 'open_login':
      case 'view_payment_status':
      case 'resend_verification':
      case 'request_new_code':
      default:
        onDismiss?.();
    }
  };

  const contextNote = useMemo(() => {
    if (payload?.detail) return payload.detail;
    if (stateId === 'file_too_large' && payload?.fileName) {
      return payload.fileName;
    }
    if (stateId === 'unsupported_format' && payload?.fileName) {
      return payload.fileName;
    }
    if (stateId === 'upload_interrupted' && payload?.fileName) {
      return payload.fileName;
    }
    if (stateId === 'payment_failed' && payload?.paymentRef) {
      return `ID: ${payload.paymentRef}`;
    }
    if (stateId === 'email_unverified' && payload?.targetEmail) {
      return payload.targetEmail;
    }
    if (stateId === 'permission_required' && payload?.permissionLabel) {
      return payload.permissionLabel;
    }
    if (isRateLimitWaiting) {
      return language === 'fr'
        ? `Nouvel essai possible dans ${cooldownLeft} s`
        : localePack.cooldownWait.replace('{seconds}', String(cooldownLeft));
    }
    return null;
  }, [cooldownLeft, isRateLimitWaiting, language, localePack.cooldownWait, payload, stateId]);

  const wrapperClass =
    variant === 'fullscreen'
      ? 'fixed inset-0 z-[120] flex min-h-dvh w-full flex-col overflow-y-auto bg-[#FFFBF5] dark:bg-[#151515] text-[#151515] dark:text-[#FFFFFF]'
      : 'relative flex min-h-[540px] w-full flex-col overflow-hidden rounded-3xl bg-[#FFFBF5] dark:bg-[#151515] text-[#151515] dark:text-[#FFFFFF]';

  return (
    <section
      role={def.category === 'network' || def.category === 'system' ? 'alertdialog' : 'alert'}
      aria-live="assertive"
      aria-modal={variant === 'fullscreen' ? 'true' : undefined}
      data-system-state-id={def.id}
      data-system-state-number={def.number}
      className={wrapperClass}
      style={{
        backgroundImage:
          'radial-gradient(circle at 50% 42%, rgba(255, 198, 130, 0.22) 0%, rgba(255, 251, 245, 0) 58%)',
      }}
    >
      {/* Ondes orange et or discrètes fidèles à la vidéo de référence */}
      <SystemStateWaves variant={def.waveVariant} />

      <div className="relative z-10 mx-auto flex flex-1 w-full max-w-[440px] flex-col items-center justify-between px-6 pt-16 pb-10 sm:pt-20 sm:pb-12">
        {/* Espace d'équilibre supérieur */}
        <div className="h-4 w-full shrink-0" aria-hidden="true" />

        {/* Emblème circulaire blanc avec halo pêche lumineux + titre + message */}
        <div className="flex w-full flex-col items-center text-center">
          <div className="relative mb-9 flex h-[116px] w-[116px] items-center justify-center sm:h-[126px] sm:w-[126px]">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -inset-7 rounded-full blur-2xl"
              style={{
                background:
                  'radial-gradient(circle, rgba(255, 152, 40, 0.26) 0%, rgba(255, 196, 128, 0.14) 48%, rgba(255, 251, 245, 0) 74%)',
              }}
            />
            <div
              className="relative flex h-full w-full items-center justify-center rounded-full bg-[#FFFFFF] dark:bg-[#1E1E1E] sunga-state-emblem-enter"
              style={{
                boxShadow:
                  '0 18px 46px rgba(255, 122, 0, 0.16), 0 4px 14px rgba(21, 21, 21, 0.04)',
              }}
            >
              <SystemStateIcon
                id={def.id}
                className="h-[52px] w-[52px] sm:h-[56px] sm:w-[56px]"
              />
            </div>
          </div>

          <h1
            className="text-[1.75rem] font-extrabold leading-[1.15] tracking-[-0.02em] text-[#151515] dark:text-[#FFFFFF] sm:text-[1.95rem] sunga-fade-up"
            style={{ textWrap: 'balance' }}
          >
            {localizedDef.title}
          </h1>

          <p className="mt-3 max-w-[330px] text-[0.98rem] leading-[1.55] text-[#666662] dark:text-[#B4B4AE] sunga-fade-up">
            {localizedDef.message}
          </p>

          {contextNote ? (
            <p className="mt-3 max-w-[330px] text-[0.8125rem] font-medium text-[#8C5214] dark:text-[#FFC98A] tabular-nums break-words">
              {contextNote}
            </p>
          ) : null}
        </div>

        {/* Bouton principal pilule dégradé orange chaud + texte noir #151515 */}
        <div className="mt-10 flex w-full flex-col items-center gap-3">
          <button
            type="button"
            disabled={busy}
            onClick={() => void handlePrimaryClick()}
            className="sunga-pressable inline-flex min-h-[54px] w-full cursor-pointer items-center justify-center gap-2.5 rounded-full px-6 py-3.5 text-[1rem] font-bold text-[#151515] transition-opacity focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7A00] disabled:cursor-not-allowed disabled:opacity-75 whitespace-nowrap"
            style={{
              background:
                'linear-gradient(90deg, #FFB547 0%, #FF8A00 50%, #FF6B00 100%)',
              boxShadow: '0 10px 26px rgba(255, 122, 0, 0.24)',
            }}
          >
            {busy ? <SungaLoader variant="button" /> : null}
            <span>
              {isRateLimitWaiting && def.id === 'rate_limited'
                ? localePack.cooldownWait.replace('{seconds}', String(cooldownLeft))
                : localizedDef.primaryLabel}
            </span>
          </button>

          {secondaryText && (payload?.onSecondary || (onDismiss && !payload?.nonDismissable && !def.isBlocking)) ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                if (payload?.onSecondary) {
                  void payload.onSecondary();
                } else {
                  onDismiss?.();
                }
              }}
              className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-full px-4 text-[0.9rem] font-semibold text-[#666662] dark:text-[#A3A3A0] transition-colors hover:text-[#151515] dark:hover:text-[#FFFFFF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7A00]"
            >
              {secondaryText}
            </button>
          ) : null}

          {!payload?.nonDismissable &&
          onDismiss &&
          !secondaryText &&
          def.id !== 'offline' &&
          def.id !== 'maintenance' &&
          def.id !== 'update_required' &&
          def.id !== 'account_suspended' &&
          def.id !== 'unexpected_error' &&
          payload?.onPrimary ? (
            <button
              type="button"
              disabled={busy}
              onClick={onDismiss}
              className="inline-flex min-h-[40px] cursor-pointer items-center justify-center rounded-full px-4 text-[0.875rem] font-medium text-[#7A7A75] dark:text-[#A3A3A0] transition-colors hover:text-[#151515] dark:hover:text-[#FFFFFF]"
            >
              {notifCopy.close}
            </button>
          ) : null}
        </div>
      </div>
    </section>
  );
};
