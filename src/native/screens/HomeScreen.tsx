import React, { useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  DEMO_PROVIDERS,
  DemoProvider,
  SERVICE_CATEGORIES,
  ServiceCategoryId,
} from '../../data/sungaMockData';
import { ProviderCard } from '../components/ProviderCard';
import { ServiceCategoryCard } from '../components/ServiceCategoryCard';
import { SUNGA_COLORS, SUNGA_SURFACES } from '../theme/colors';
import { SUNGA_FONTS } from '../theme/typography';

interface HomeScreenProps {
  firstName: string;
  onSearchSubmit: (query: string, categoryId?: ServiceCategoryId) => void;
  onSelectProvider: (provider: DemoProvider) => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  firstName,
  onSearchSubmit,
  onSelectProvider,
}) => {
  const { width } = useWindowDimensions();
  const compact = width < 360;

  const [searchDraft, setSearchDraft] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<ServiceCategoryId | null>(null);
  const [showNotificationBanner, setShowNotificationBanner] = useState(false);

  const recommendedProviders = useMemo(
    () =>
      DEMO_PROVIDERS.filter(
        (p) =>
          p.isRecommended &&
          (selectedCategory === null || p.categoryId === selectedCategory),
      ),
    [selectedCategory],
  );

  const topRatedProviders = useMemo(
    () =>
      [...DEMO_PROVIDERS]
        .filter((p) => selectedCategory === null || p.categoryId === selectedCategory)
        .sort((a, b) => b.rating - a.rating || b.reviewCount - a.reviewCount)
        .slice(0, 4),
    [selectedCategory],
  );

  return (
    <ScrollView
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
    >
      {/* En-tête Accueil */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Text style={styles.brandMark}>SUNGA</Text>
          <Text style={styles.greeting}>
            Bonjour{firstName ? ` ${firstName}` : ''} !
          </Text>
          <Text style={styles.subtitle}>De quoi avez-vous besoin aujourd'hui ?</Text>
        </View>

        <Pressable
          onPress={() => setShowNotificationBanner((prev) => !prev)}
          style={styles.notifBtn}
          accessibilityRole="button"
          accessibilityLabel="Notifications"
        >
          <Ionicons
            name="notifications-outline"
            size={21}
            color={SUNGA_COLORS.luminousWhite}
          />
        </Pressable>
      </View>

      {showNotificationBanner ? (
        <View style={styles.notifBanner}>
          <Ionicons name="information-circle-outline" size={18} color={SUNGA_COLORS.electricBlue} />
          <Text style={styles.notifText}>
            Aucune alerte serveur pour le moment. Les notifications en temps réel seront
            connectées ultérieurement.
          </Text>
        </View>
      ) : null}

      {/* Barre de recherche rapide */}
      <View style={styles.searchBar}>
        <Ionicons name="search-outline" size={18} color={SUNGA_SURFACES.textMuted} />
        <TextInput
          value={searchDraft}
          onChangeText={setSearchDraft}
          placeholder="Quel service recherchez-vous ?"
          placeholderTextColor={SUNGA_SURFACES.placeholder}
          selectionColor={SUNGA_COLORS.electricBlue}
          returnKeyType="search"
          onSubmitEditing={() => onSearchSubmit(searchDraft, selectedCategory ?? undefined)}
          style={styles.searchInput}
        />
        <Pressable
          onPress={() => onSearchSubmit(searchDraft, selectedCategory ?? undefined)}
          style={styles.searchGoBtn}
          accessibilityRole="button"
          accessibilityLabel="Rechercher ce service"
        >
          <Ionicons name="arrow-forward" size={18} color={SUNGA_COLORS.luminousWhite} />
        </Pressable>
      </View>

      {/* Catégories */}
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Catégories</Text>
        {selectedCategory ? (
          <Pressable
            onPress={() => setSelectedCategory(null)}
            style={styles.clearLink}
          >
            <Text style={styles.clearText}>Tout afficher</Text>
          </Pressable>
        ) : null}
      </View>

      <View style={styles.categoriesGrid}>
        {SERVICE_CATEGORIES.map((category) => (
          <ServiceCategoryCard
            key={category.id}
            category={category}
            compact={compact}
            selected={selectedCategory === category.id}
            onPress={() =>
              setSelectedCategory((prev) =>
                prev === category.id ? null : category.id,
              )
            }
          />
        ))}
      </View>

      {/* Prestataires recommandés */}
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Prestataires recommandés</Text>
        <Text style={styles.demoTag}>Démo Kinshasa</Text>
      </View>

      {recommendedProviders.map((provider, index) => (
        <ProviderCard
          key={provider.id}
          provider={provider}
          onViewProfile={onSelectProvider}
          entranceDelayMs={60 + index * 50}
        />
      ))}

      {/* Les mieux notés */}
      <View style={[styles.sectionHeader, { marginTop: 12 }]}>
        <Text style={styles.sectionTitle}>Les mieux notés</Text>
        <Text style={styles.demoTag}>Notes fictives</Text>
      </View>

      {topRatedProviders.map((provider, index) => (
        <ProviderCard
          key={`top-${provider.id}`}
          provider={provider}
          onViewProfile={onSelectProvider}
          entranceDelayMs={120 + index * 50}
        />
      ))}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  scrollContent: {
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 24,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 16,
  },
  headerLeft: {
    flex: 1,
  },
  brandMark: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 13,
    letterSpacing: 3,
    color: SUNGA_COLORS.electricBlue,
    marginBottom: 4,
  },
  greeting: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 24,
    lineHeight: 30,
    color: SUNGA_COLORS.luminousWhite,
  },
  subtitle: {
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 14,
    lineHeight: 20,
    color: SUNGA_SURFACES.textSecondary,
    marginTop: 2,
  },
  notifBtn: {
    width: 44,
    height: 44,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: SUNGA_COLORS.slateBlue,
    backgroundColor: SUNGA_SURFACES.glassBackground,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notifBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: SUNGA_SURFACES.infoBorder,
    backgroundColor: SUNGA_SURFACES.infoSurface,
    padding: 12,
    marginBottom: 14,
  },
  notifText: {
    flex: 1,
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 13,
    lineHeight: 18,
    color: SUNGA_COLORS.luminousWhite,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 52,
    borderRadius: 16,
    borderWidth: 1.2,
    borderColor: SUNGA_COLORS.slateBlue,
    backgroundColor: SUNGA_SURFACES.glassBackground,
    paddingLeft: 14,
    paddingRight: 6,
    marginBottom: 22,
  },
  searchInput: {
    flex: 1,
    minHeight: 44,
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 14.5,
    color: SUNGA_COLORS.luminousWhite,
  },
  searchGoBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: SUNGA_COLORS.electricBlue,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  sectionTitle: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 17,
    color: SUNGA_COLORS.luminousWhite,
  },
  demoTag: {
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 12,
    color: SUNGA_SURFACES.textMuted,
  },
  clearLink: {
    minHeight: 32,
    justifyContent: 'center',
  },
  clearText: {
    fontFamily: SUNGA_FONTS.medium,
    fontSize: 13,
    color: SUNGA_COLORS.electricBlue,
  },
  categoriesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 10,
    marginBottom: 24,
  },
});
