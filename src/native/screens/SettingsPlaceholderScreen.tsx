import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { GlassCard } from '../components/GlassCard';
import { SUNGA_COLORS, SUNGA_SURFACES } from '../theme/colors';
import { SUNGA_FONTS, SUNGA_TYPOGRAPHY } from '../theme/typography';

interface SettingsPlaceholderScreenProps {
  onBackToLogin?: () => void;
}

/**
 * Écran temporaire propre pour l'onglet 5 (Paramètres), prévu pour le lot suivant.
 */
export const SettingsPlaceholderScreen: React.FC<SettingsPlaceholderScreenProps> = ({
  onBackToLogin,
}) => {
  return (
    <View style={styles.container}>
      <GlassCard>
        <View style={styles.iconBox}>
          <Ionicons name="settings-outline" size={30} color={SUNGA_COLORS.orangePrimary} />
        </View>
        <Text style={SUNGA_TYPOGRAPHY.title}>Paramètres</Text>
        <Text style={[SUNGA_TYPOGRAPHY.subtitle, styles.subtitle]}>
          Cette section arrivera prochainement dans le prochain lot de développement
          SUNGA.
        </Text>

        {onBackToLogin ? (
          <Pressable
            onPress={onBackToLogin}
            style={styles.loginBtn}
            accessibilityRole="button"
          >
            <Text style={styles.loginBtnText}>Revenir à l'écran de connexion</Text>
          </Pressable>
        ) : null}
      </GlassCard>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  iconBox: {
    width: 60,
    height: 60,
    borderRadius: 18,
    backgroundColor: SUNGA_SURFACES.infoSurface,
    borderWidth: 1.5,
    borderColor: SUNGA_COLORS.orangePrimary,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginBottom: 16,
  },
  subtitle: {
    marginTop: 10,
    alignSelf: 'center',
    maxWidth: 320,
  },
  loginBtn: {
    marginTop: 22,
    minHeight: 48,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: SUNGA_COLORS.orangeBright,
    backgroundColor: SUNGA_COLORS.orangePrimary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  loginBtnText: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 16,
    color: SUNGA_COLORS.white,
  },
});
