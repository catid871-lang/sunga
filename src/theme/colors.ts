/**
 * Palette officielle SUNGA — Orange (#FF7A00) + Blanc (#FFFFFF) + Noir (#151515).
 * Centralise toutes les couleurs et surfaces de l'application (React Native & Web).
 */
export const SUNGA_COLORS = {
  orangePrimary: '#FF7A00',
  orangeBright: '#FF9433',
  orangeHover: '#E56D00',
  black: '#151515',
  white: '#FFFFFF',
  lightGray: '#F6F6F6',
  mediumGray: '#6E6E6E',
  darkGray: '#4A4A4A',
  border: '#E5E5E5',

  // Aliases sémantiques centralisés
  primaryBg: '#FFFFFF',
  secondaryBg: '#F6F6F6',
  cardBg: '#FFFFFF',
  inputBg: '#FFFFFF',
  divider: '#E5E5E5',
  textPrimary: '#151515',
  textSecondary: '#4A4A4A',
  textMuted: '#6E6E6E',
} as const;

export const SUNGA_SURFACES = {
  primaryBackground: '#FFFFFF',
  secondaryBackground: '#F6F6F6',
  cardBackground: '#FFFFFF',
  cardAltBackground: '#F6F6F6',
  cardSelectedBackground: '#FFF4EB',
  cardEdgeHighlight: '#FF7A00',
  inputBackground: '#FFFFFF',
  inputFocusBackground: '#FFFFFF',
  inputBorderDefault: '#E5E5E5',
  inputBorderFocused: '#FF7A00',
  divider: '#E5E5E5',
  textPrimary: '#151515',
  textSecondary: '#4A4A4A',
  textMuted: '#6E6E6E',
  placeholder: '#6E6E6E',
  accentText: '#FF7A00',
  disabledButtonBg: '#F6F6F6',
  disabledButtonBorder: '#E5E5E5',
  disabledButtonText: '#6E6E6E',
  errorText: '#B42318',
  errorBorder: '#B42318',
  errorBg: '#FEF3F2',
  infoSurface: '#FFF4EB',
  infoBorder: '#FF7A00',
  receivedBubbleBg: '#F6F6F6',
  badgeHighlightBg: '#FF7A00',
  badgeHighlightText: '#FFFFFF',
  modalBackdrop: 'rgba(21, 21, 21, 0.6)',
} as const;

export type SungaColorKey = keyof typeof SUNGA_COLORS;
