import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

export const SUNGA_MOTION_TOKENS = {
  microMs: 150,
  componentMs: 220,
  panelMs: 280,
  counterMs: 360,
  maxStaggerItems: 8,
  staggerStepMs: 28,
  easingOut: 'cubic-bezier(0.22, 1, 0.36, 1)',
} as const;

export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReduced(mq.matches);
    sync();
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', sync);
      return () => mq.removeEventListener('change', sync);
    }
    return undefined;
  }, []);

  return reduced;
}

export function computeStaggerDelayMs(index: number): number {
  const safeIndex = Math.max(0, Math.min(index, SUNGA_MOTION_TOKENS.maxStaggerItems));
  return safeIndex * SUNGA_MOTION_TOKENS.staggerStepMs;
}

export const SungaScreenTransition: React.FC<{
  transitionKey?: string;
  className?: string;
  children: React.ReactNode;
}> = ({ transitionKey, className = '', children }) => (
  <div key={transitionKey} className={`sunga-screen-enter ${className}`}>
    {children}
  </div>
);

export const SungaListReveal: React.FC<{
  index: number;
  className?: string;
  children: React.ReactNode;
}> = ({ index, className = '', children }) => {
  const delayMs = computeStaggerDelayMs(index);
  return (
    <div
      className={`sunga-list-item-enter ${className}`}
      style={{ animationDelay: `${delayMs}ms` }}
    >
      {children}
    </div>
  );
};

export const SungaAnimatedCounter: React.FC<{
  value: number;
  format?: (val: number) => string;
  className?: string;
}> = ({ value, format, className = '' }) => {
  const reducedMotion = usePrefersReducedMotion();
  const safeTarget = Number.isFinite(value) ? value : 0;
  const [displayValue, setDisplayValue] = useState<number>(safeTarget);
  const animatedOnceRef = useRef(false);
  const lastTargetRef = useRef(safeTarget);

  useEffect(() => {
    if (reducedMotion || typeof window === 'undefined' || typeof window.requestAnimationFrame !== 'function') {
      setDisplayValue(safeTarget);
      lastTargetRef.current = safeTarget;
      return;
    }

    const from = animatedOnceRef.current ? lastTargetRef.current : 0;
    const shouldAnimate = !animatedOnceRef.current ? safeTarget > 0 : from !== safeTarget;

    if (!shouldAnimate) {
      setDisplayValue(safeTarget);
      lastTargetRef.current = safeTarget;
      animatedOnceRef.current = true;
      return;
    }

    animatedOnceRef.current = true;
    const startTime = window.performance.now();
    const duration = SUNGA_MOTION_TOKENS.counterMs;
    let frameId = 0;

    const tick = (now: number) => {
      const elapsed = Math.max(0, now - startTime);
      const progress = Math.min(1, elapsed / duration);
      // Natural cubic ease-out, zero bounce
      const eased = 1 - Math.pow(1 - progress, 3);
      const next = Math.round(from + (safeTarget - from) * eased);
      setDisplayValue(progress >= 1 ? safeTarget : next);
      if (progress < 1) {
        frameId = window.requestAnimationFrame(tick);
      } else {
        lastTargetRef.current = safeTarget;
      }
    };

    frameId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(frameId);
      lastTargetRef.current = safeTarget;
    };
  }, [safeTarget, reducedMotion]);

  const rendered = format ? format(displayValue) : String(displayValue);
  return <span className={`tabular-nums ${className}`}>{rendered}</span>;
};

export type SungaButtonVariant = 'primary' | 'dark' | 'outline' | 'ghost' | 'danger';
export type SungaButtonSize = 'sm' | 'md' | 'lg';

export interface SungaPressButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: SungaButtonVariant;
  size?: SungaButtonSize;
  fullWidth?: boolean;
}

const BUTTON_VARIANT_CLASSES: Record<SungaButtonVariant, string> = {
  primary:
    'bg-[#FF7A00] text-[#FFFFFF] hover:bg-[#E86E00] disabled:bg-[#F3B071] disabled:text-[#FFFFFF]/90',
  dark:
    'bg-[#151515] text-[#FFFFFF] hover:bg-[#2A2A2A] dark:bg-[#FFFFFF] dark:text-[#151515] dark:hover:bg-[#ECECEC] disabled:opacity-50',
  outline:
    'border border-[#E3E3E0] dark:border-[#32322F] bg-[#FFFFFF] dark:bg-[#1E1E1D] text-[#151515] dark:text-[#FFFFFF] hover:border-[#C8C8C4] hover:bg-[#F7F7F5] dark:hover:border-[#454542] dark:hover:bg-[#262624] disabled:opacity-50',
  ghost:
    'bg-transparent text-[#595957] dark:text-[#A3A3A0] hover:bg-[#F4F4F2] hover:text-[#151515] dark:hover:bg-[#242422] dark:hover:text-[#FFFFFF] disabled:opacity-50',
  danger:
    'bg-[#B42318] text-[#FFFFFF] hover:bg-[#991B1B] disabled:opacity-50',
};

const BUTTON_SIZE_CLASSES: Record<SungaButtonSize, string> = {
  sm: 'min-h-[38px] px-3.5 py-1.5 text-[0.8125rem] gap-1.5 rounded-full',
  md: 'min-h-[44px] px-5 py-2 text-[0.875rem] gap-2 rounded-full',
  lg: 'min-h-[48px] px-6 py-2.5 text-[0.9375rem] gap-2 rounded-full',
};

export const SungaPressButton: React.FC<SungaPressButtonProps> = ({
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  className = '',
  type = 'button',
  children,
  ...rest
}) => (
  <button
    type={type}
    className={`sunga-pressable inline-flex cursor-pointer items-center justify-center whitespace-nowrap font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7A00] disabled:cursor-not-allowed ${BUTTON_VARIANT_CLASSES[variant]} ${BUTTON_SIZE_CLASSES[size]} ${fullWidth ? 'w-full' : ''} ${className}`}
    {...rest}
  >
    {children}
  </button>
);

export type SungaFeedbackTone = 'success' | 'error' | 'info';

export interface SungaActionFeedbackProps {
  tone: SungaFeedbackTone;
  message: string;
  detail?: string;
  onDismiss?: () => void;
  className?: string;
}

export const SungaActionFeedback: React.FC<SungaActionFeedbackProps> = ({
  tone,
  message,
  detail,
  onDismiss,
  className = '',
}) => {
  const Icon =
    tone === 'success' ? CheckCircle2 : tone === 'error' ? AlertCircle : Info;

  const toneClasses =
    tone === 'success'
      ? 'border-[#D5E6DC] bg-[#F5FAF7] text-[#154A30] dark:border-[#244132] dark:bg-[#16241C] dark:text-[#A3E2BD]'
      : tone === 'error'
        ? 'border-[#F2CECA] bg-[#FDF5F4] text-[#9A2218] dark:border-[#4B2320] dark:bg-[#271615] dark:text-[#F8ACA4]'
        : 'border-[#E6E6E3] bg-[#F8F8F7] text-[#151515] dark:border-[#30302D] dark:bg-[#1E1E1D] dark:text-[#EAEAE8]';

  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      aria-live={tone === 'error' ? 'assertive' : 'polite'}
      className={`sunga-feedback-enter flex items-start gap-2.5 rounded-2xl border px-3.5 py-3 text-[0.8125rem] ${toneClasses} ${className}`}
    >
      <Icon className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.9} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="font-semibold leading-snug">{message}</p>
        {detail ? (
          <p className="mt-0.5 text-[0.75rem] leading-relaxed opacity-85">{detail}</p>
        ) : null}
      </div>
      {onDismiss ? (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Fermer le message"
          className="flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-full opacity-70 transition-opacity hover:opacity-100"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
};
