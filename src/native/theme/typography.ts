import { Platform, TextStyle } from 'react-native';
import { SUNGA_COLORS, SUNGA_SURFACES } from './colors';

/**
 * Familles de police Roboto (@expo-google-fonts/roboto).
 * Sur Android, Roboto est disponible nativement en repli immédiat.
 */
export const SUNGA_FONTS = {
  regular: Platform.select({
    ios: 'Roboto_400Regular',
    android: 'Roboto_400Regular',
    default: 'Roboto',
  }),
  medium: Platform.select({
    ios: 'Roboto_500Medium',
    android: 'Roboto_500Medium',
    default: 'Roboto',
  }),
  bold: Platform.select({
    ios: 'Roboto_700Bold',
    android: 'Roboto_700Bold',
    default: 'Roboto',
  }),
} as const;

/**
 * Échelle typographique haute lisibilité SUNGA (Noir sur Blanc / Gris clair) :
 * - Titres principaux : 28 à 32 sp
 * - Titres de cartes : 18 à 20 sp
 * - Texte courant : >= 16 sp
 * - Descriptions & libellés : >= 15 sp
 */
export const SUNGA_TYPOGRAPHY: Record<string, TextStyle> = {
  brandName: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 32,
    lineHeight: 38,
    letterSpacing: 3.5,
    color: SUNGA_COLORS.black,
  },
  brandTagline: {
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 16,
    lineHeight: 23,
    color: SUNGA_SURFACES.textSecondary,
    textAlign: 'center',
  },
  title: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 28,
    lineHeight: 34,
    letterSpacing: 0.2,
    color: SUNGA_COLORS.black,
    textAlign: 'center',
  },
  subtitle: {
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 16,
    lineHeight: 22,
    color: SUNGA_SURFACES.textSecondary,
    textAlign: 'center',
  },
  cardTitle: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 18,
    lineHeight: 24,
    color: SUNGA_COLORS.black,
  },
  label: {
    fontFamily: SUNGA_FONTS.medium,
    fontSize: 15,
    lineHeight: 20,
    letterSpacing: 0.15,
    color: SUNGA_COLORS.black,
  },
  input: {
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 16,
    lineHeight: 22,
    color: SUNGA_COLORS.black,
  },
  countryDial: {
    fontFamily: SUNGA_FONTS.medium,
    fontSize: 16,
    lineHeight: 22,
    color: SUNGA_COLORS.black,
  },
  button: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 16,
    lineHeight: 22,
    letterSpacing: 0.25,
    color: SUNGA_COLORS.white,
  },
  link: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 15,
    lineHeight: 21,
    color: SUNGA_COLORS.orangePrimary,
  },
  footerText: {
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 15,
    lineHeight: 21,
    color: SUNGA_SURFACES.textSecondary,
  },
  errorText: {
    fontFamily: SUNGA_FONTS.medium,
    fontSize: 14,
    lineHeight: 19,
    color: SUNGA_SURFACES.errorText,
  },
  noticeText: {
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 15,
    lineHeight: 21,
    color: SUNGA_COLORS.black,
  },
};
