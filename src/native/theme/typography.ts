import { Platform, TextStyle } from 'react-native';
import { SUNGA_COLORS, SUNGA_SURFACES } from './colors';

/**
 * Familles de police Roboto (@expo-google-fonts/roboto).
 * Sur Android, Roboto est également disponible en police système native
 * en repli immédiat pendant le chargement des polices Expo.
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

export const SUNGA_TYPOGRAPHY: Record<string, TextStyle> = {
  brandName: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 30,
    lineHeight: 36,
    letterSpacing: 4,
    color: SUNGA_COLORS.luminousWhite,
  },
  brandTagline: {
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 14,
    lineHeight: 20,
    color: SUNGA_SURFACES.textSecondary,
    textAlign: 'center',
  },
  title: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 25,
    lineHeight: 31,
    letterSpacing: 0.2,
    color: SUNGA_COLORS.luminousWhite,
    textAlign: 'center',
  },
  subtitle: {
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 14,
    lineHeight: 20,
    color: SUNGA_SURFACES.textSecondary,
    textAlign: 'center',
  },
  label: {
    fontFamily: SUNGA_FONTS.medium,
    fontSize: 13,
    lineHeight: 18,
    letterSpacing: 0.2,
    color: SUNGA_COLORS.luminousWhite,
  },
  input: {
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 15,
    lineHeight: 20,
    color: SUNGA_COLORS.luminousWhite,
  },
  countryDial: {
    fontFamily: SUNGA_FONTS.medium,
    fontSize: 15,
    lineHeight: 20,
    color: SUNGA_COLORS.luminousWhite,
  },
  button: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 16,
    lineHeight: 22,
    letterSpacing: 0.3,
    color: SUNGA_COLORS.luminousWhite,
  },
  link: {
    fontFamily: SUNGA_FONTS.medium,
    fontSize: 13.5,
    lineHeight: 19,
    color: SUNGA_COLORS.electricBlue,
  },
  footerText: {
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 13.5,
    lineHeight: 19,
    color: SUNGA_SURFACES.textSecondary,
  },
  errorText: {
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 12.5,
    lineHeight: 17,
    color: SUNGA_SURFACES.errorText,
  },
  noticeText: {
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 13,
    lineHeight: 18,
    color: SUNGA_COLORS.luminousWhite,
  },
};
