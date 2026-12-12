/**
 * Palette officielle de l'application SUNGA.
 * Aucune couleur décorative étrangère (jaune, violet, etc.) n'est autorisée.
 */
export const SUNGA_COLORS = {
  deepBlack: '#000000',
  midnightBlue: '#05091F',
  electricBlue: '#087FF5',
  deepNeonBlue: '#1426A8',
  luminousWhite: '#F5F7FF',
  slateBlue: '#343B5C',
} as const;

export const SUNGA_SURFACES = {
  glassBackground: 'rgba(5, 9, 31, 0.78)',
  glassHighlightBorder: 'rgba(245, 247, 255, 0.14)',
  glassBlueEdge: 'rgba(8, 127, 245, 0.28)',
  inputBackground: 'rgba(5, 9, 31, 0.68)',
  inputFocusBackground: 'rgba(8, 127, 245, 0.08)',
  inputBorderDefault: '#343B5C',
  inputBorderFocused: '#087FF5',
  textPrimary: '#F5F7FF',
  textSecondary: 'rgba(245, 247, 255, 0.72)',
  textMuted: 'rgba(245, 247, 255, 0.50)',
  placeholder: 'rgba(245, 247, 255, 0.42)',
  disabledButtonBg: 'rgba(52, 59, 92, 0.55)',
  disabledButtonText: 'rgba(245, 247, 255, 0.48)',
  errorText: '#FF7A85',
  errorBorder: 'rgba(255, 122, 133, 0.72)',
  errorBg: 'rgba(255, 122, 133, 0.08)',
  infoSurface: 'rgba(8, 127, 245, 0.12)',
  infoBorder: 'rgba(8, 127, 245, 0.35)',
} as const;

export type SungaColorKey = keyof typeof SUNGA_COLORS;
