/**
 * Assets officiels du logo SUNGA (fond orange, non modifiés, non recolorés).
 * Centralisés ici afin que toute l'application (web, PWA, notifications,
 * partages, e-mails et écrans natifs) référence exactement les fichiers fournis.
 */
export const SUNGA_ICON_48 = '/assets/aistudio/sunga-icone-48_482e13f3.png';
export const SUNGA_ICON_192 = '/assets/aistudio/sunga-icone-192_3150cc9a.png';
export const SUNGA_ICON_512 = '/assets/aistudio/sunga-icone-512_b2464aa2.png';
export const SUNGA_ICON_1024 = '/assets/aistudio/sunga-icone-1024_da5e6e33.png';

export type SungaBrandIconSize = 48 | 192 | 512 | 1024;

export function getSungaBrandIconPath(size: SungaBrandIconSize = 192): string {
  switch (size) {
    case 48:
      return SUNGA_ICON_48;
    case 512:
      return SUNGA_ICON_512;
    case 1024:
      return SUNGA_ICON_1024;
    default:
      return SUNGA_ICON_192;
  }
}

export function getSungaBrandIconAbsoluteUrl(
  size: SungaBrandIconSize = 512,
  origin?: string,
): string {
  const path = getSungaBrandIconPath(size);
  const resolvedOrigin =
    origin ??
    (typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : '');
  if (!resolvedOrigin) return path;
  return `${resolvedOrigin.replace(/\/+$/, '')}${path}`;
}

/**
 * Construit les options standard pour toute notification navigateur/push SUNGA
 * avec le logo officiel (icône 192 px + badge 48 px).
 */
export function buildSungaNotificationOptions(
  options: NotificationOptions = {},
): NotificationOptions {
  return {
    ...options,
    icon: options.icon ?? SUNGA_ICON_192,
    badge: options.badge ?? SUNGA_ICON_48,
  };
}

/**
 * Construit l'en-tête HTML de marque réutilisable pour les e-mails envoyés par SUNGA
 * (confirmation, réinitialisation, notifications).
 */
export function buildSungaEmailBrandHeaderHtml(baseUrl = ''): string {
  const logoUrl = getSungaBrandIconAbsoluteUrl(192, baseUrl);
  return `<div style="display:flex;align-items:center;gap:10px;margin-bottom:20px;">
  <img src="${logoUrl}" width="40" height="40" alt="SUNGA" style="display:block;border-radius:10px;border:0;object-fit:cover;" />
  <span style="font-family:Manrope,Roboto,Arial,sans-serif;font-size:20px;font-weight:800;letter-spacing:0.12em;color:#151515;">SUNGA</span>
</div>`;
}
