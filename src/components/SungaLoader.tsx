import React, { useEffect, useState } from 'react';

export const DEFAULT_LOADER_DELAY_MS = 300;
export const DEFAULT_CONTENT_FADE_MS = 150;

export type SungaLoaderVariant = 'screen' | 'inline' | 'button';
export type SungaLoaderTone = 'brand' | 'white';

/**
 * Retarde l'affichage visuel du loader (300 ms par défaut) afin d'éviter tout
 * flash visuel sur les opérations rapides (< 300 ms).
 */
export function useDelayedLoading(
  isLoading: boolean,
  delayMs: number = DEFAULT_LOADER_DELAY_MS,
): boolean {
  const [visible, setVisible] = useState<boolean>(() => isLoading && delayMs <= 0);

  useEffect(() => {
    if (!isLoading) {
      setVisible(false);
      return;
    }
    if (delayMs <= 0) {
      setVisible(true);
      return;
    }
    setVisible(false);
    const timer = window.setTimeout(() => {
      setVisible(true);
    }, delayMs);
    return () => {
      window.clearTimeout(timer);
    };
  }, [isLoading, delayMs]);

  return visible;
}

export function resolveSungaLoaderSpec(params: {
  variant?: SungaLoaderVariant;
  size?: number;
  tone?: SungaLoaderTone;
}) {
  const variant = params.variant ?? 'inline';
  const size =
    params.size ?? (variant === 'screen' ? 28 : 18);
  const tone: SungaLoaderTone =
    params.tone ?? (variant === 'button' ? 'white' : 'brand');

  return {
    variant,
    size,
    tone,
    primaryStroke: tone === 'white' ? '#FFFFFF' : '#F5780A',
    secondaryStroke:
      tone === 'white' ? 'rgba(255, 255, 255, 0.55)' : '#FFC98A',
  };
}

interface SungaLoaderSvgProps {
  size: number;
  primaryStroke: string;
  secondaryStroke: string;
  label?: string;
  className?: string;
}

export const SungaLoaderSvg: React.FC<SungaLoaderSvgProps> = ({
  size,
  primaryStroke,
  secondaryStroke,
  label = 'Chargement',
  className = '',
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 28 28"
    fill="none"
    strokeWidth="3"
    strokeLinecap="round"
    role="img"
    aria-label={label}
    className={`shrink-0 ${className}`.trim()}
  >
    <g>
      <path d="M14 3a11 11 0 0 1 11 11" stroke={primaryStroke} />
      <path d="M14 25A11 11 0 0 1 3 14" stroke={secondaryStroke} />
      <animateTransform
        attributeName="transform"
        type="rotate"
        from="0 14 14"
        to="360 14 14"
        dur="0.8s"
        repeatCount="indefinite"
      />
    </g>
  </svg>
);

export interface SungaLoaderProps {
  variant?: SungaLoaderVariant;
  size?: number;
  tone?: SungaLoaderTone;
  active?: boolean;
  delayMs?: number;
  fullHeight?: boolean;
  label?: string;
  className?: string;
  dataTestId?: string;
}

/**
 * Composant de chargement officiel SUNGA :
 * - variant="screen" : 28 px seul, centré au milieu du contenu
 * - variant="inline" : 18 px à l'endroit où l'information va apparaître
 * - variant="button" : 18 px blanc à l'intérieur d'un bouton désactivé
 * Par défaut, n'apparaît visuellement qu'après 300 ms.
 */
export const SungaLoader: React.FC<SungaLoaderProps> = ({
  variant = 'inline',
  size,
  tone,
  active = true,
  delayMs = DEFAULT_LOADER_DELAY_MS,
  fullHeight = false,
  label = 'Chargement',
  className = '',
  dataTestId,
}) => {
  const isVisible = useDelayedLoading(active, delayMs);
  const spec = resolveSungaLoaderSpec({ variant, size, tone });

  if (variant === 'screen') {
    return (
      <div
        role="status"
        aria-live="polite"
        aria-label={label}
        data-testid={dataTestId}
        className={`flex w-full items-center justify-center ${
          fullHeight ? 'min-h-dvh' : 'min-h-[220px] flex-1 py-12'
        } ${className}`.trim()}
      >
        {isVisible ? (
          <div className="sunga-fade-in-150 flex items-center justify-center">
            <SungaLoaderSvg
              size={spec.size}
              primaryStroke={spec.primaryStroke}
              secondaryStroke={spec.secondaryStroke}
              label={label}
            />
          </div>
        ) : (
          <span className="sr-only">{label}</span>
        )}
      </div>
    );
  }

  if (!isVisible) {
    return null;
  }

  return (
    <span
      role="status"
      aria-live="polite"
      data-testid={dataTestId}
      className={`sunga-fade-in-150 inline-flex items-center justify-center ${className}`.trim()}
    >
      <SungaLoaderSvg
        size={spec.size}
        primaryStroke={spec.primaryStroke}
        secondaryStroke={spec.secondaryStroke}
        label={label}
      />
    </span>
  );
};

export interface SungaFadeInProps {
  children: React.ReactNode;
  className?: string;
}

/**
 * Fait apparaître le contenu chargé en fondu doux de 150 ms.
 */
export const SungaFadeIn: React.FC<SungaFadeInProps> = ({
  children,
  className = '',
}) => (
  <div className={`sunga-fade-in-150 ${className}`.trim()}>{children}</div>
);

export interface SungaLoadBoundaryProps {
  loading: boolean;
  mode?: 'screen' | 'inline';
  delayMs?: number;
  fullHeight?: boolean;
  dataTestId?: string;
  className?: string;
  children: React.ReactNode;
}

/**
 * Gère le cycle complet :
 * 1. Pendant `loading`, n'affiche le SungaLoader qu'après 300 ms.
 * 2. Une fois prêt, affiche le contenu avec un fondu de 150 ms.
 */
export const SungaLoadBoundary: React.FC<SungaLoadBoundaryProps> = ({
  loading,
  mode = 'screen',
  delayMs = DEFAULT_LOADER_DELAY_MS,
  fullHeight = false,
  dataTestId,
  className = '',
  children,
}) => {
  if (loading) {
    return (
      <SungaLoader
        variant={mode}
        delayMs={delayMs}
        fullHeight={fullHeight}
        dataTestId={dataTestId}
        className={className}
      />
    );
  }

  return <SungaFadeIn className={className}>{children}</SungaFadeIn>;
};
