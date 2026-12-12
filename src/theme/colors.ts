/**
 * Palette officielle SUNGA — Orange + Noir + Blanc.
 * Centralise toutes les couleurs et surfaces de l'application (React Native & Web).
 */
export const SUNGA_COLORS = {
  orangePrimary: '#FF7900',
  orangeBright: '#FF922E',
  black: '#000000',
  white: '#FFFFFF',
  lightGray: '#F2F2F2',
  mediumGray: '#737373',
  darkGray: '#4D4D4D',
  border: '#D9D9D9',

  // Aliases sémantiques centralisés pour conserver l'architecture existante
  primaryBg: '#FFFFFF',
  secondaryBg: '#F2F2F2',
  cardBg: '#FFFFFF',
  inputBg: '#FFFFFF',
  divider: '#D9D9D9',
  textPrimary: '#000000',
  textSecondary: '#4D4D4D',
  textMuted: '#737373',
} as const;

export const SUNGA_SURFACES = {
  primaryBackground: '#FFFFFF',
  secondaryBackground: '#F2F2F2',
  cardBackground: '#FFFFFF',
  cardAltBackground: '#F2F2F2',
  cardSelectedBackground: '#FFF4EA',
  cardEdgeHighlight: '#FF7900',
  inputBackground: '#FFFFFF',
  inputFocusBackground: '#FFFFFF',
  inputBorderDefault: '#D9D9D9',
  inputBorderFocused: '#FF7900',
  divider: '#D9D9D9',
  textPrimary: '#000000',
  textSecondary: '#4D4D4D',
  textMuted: '#737373',
  placeholder: '#737373',
  accentText: '#FF7900',
  disabledButtonBg: '#F2F2F2',
  disabledButtonBorder: '#D9D9D9',
  disabledButtonText: '#737373',
  errorText: '#C62828',
  errorBorder: '#C62828',
  errorBg: '#FEF2F2',
  infoSurface: '#FFF4EA',
  infoBorder: '#FF7900',
  receivedBubbleBg: '#F2F2F2',
  badgeHighlightBg: '#FF7900',
  badgeHighlightText: '#FFFFFF',
  modalBackdrop: 'rgba(0, 0, 0, 0.55)',
} as const;

export type SungaColorKey = keyof typeof SUNGA_COLORS;
