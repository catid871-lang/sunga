import React, { useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { DEMO_PROVIDERS, DemoProvider } from '../../data/sungaMockData';
import {
  filterAndSortProviders,
  INITIAL_SEARCH_FILTERS,
  ProviderSearchFilters,
} from '../../utils/sungaLogic';
import { ProviderCard } from '../components/ProviderCard';
import { SearchFilters } from '../components/SearchFilters';
import { SUNGA_COLORS, SUNGA_SURFACES } from '../theme/colors';
import { SUNGA_FONTS } from '../theme/typography';

interface SearchScreenProps {
  filters: ProviderSearchFilters;
  onChangeFilters: (next: ProviderSearchFilters) => void;
  onSelectProvider: (provider: DemoProvider) => void;
}

export const SearchScreen: React.FC<SearchScreenProps> = ({
  filters,
  onChangeFilters,
  onSelectProvider,
}) => {
  const [filtersVisible, setFiltersVisible] = useState(false);

  const results = useMemo(
    () => filterAndSortProviders(DEMO_PROVIDERS, filters),
    [filters],
  );

  return (
    <ScrollView
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
    >
      <Text style={styles.title}>Trouver un prestataire</Text>
      <Text style={styles.subtitle}>
        Résultats de démonstration à Kinshasa — filtres interactifs locaux.
      </Text>

      {/* Champ recherche + bouton filtres */}
      <View style={styles.searchRow}>
        <View style={styles.searchBox}>
          <Ionicons name="search-outline" size={18} color={SUNGA_SURFACES.textMuted} />
          <TextInput
            value={filters.query}
            onChangeText={(query) => onChangeFilters({ ...filters, query })}
            placeholder="Métier, nom, commune, compétence..."
            placeholderTextColor={SUNGA_SURFACES.placeholder}
            selectionColor={SUNGA_COLORS.electricBlue}
            style={styles.searchInput}
          />
          {filters.query.length > 0 ? (
            <Pressable
              onPress={() => onChangeFilters({ ...filters, query: '' })}
              style={styles.clearBtn}
              accessibilityRole="button"
              accessibilityLabel="Effacer la recherche"
            >
              <Ionicons name="close-circle" size={18} color={SUNGA_SURFACES.textMuted} />
            </Pressable>
          ) : null}
        </View>

        <Pressable
          onPress={() => setFiltersVisible((prev) => !prev)}
          style={[
            styles.filterToggleBtn,
            filtersVisible && styles.filterToggleBtnActive,
          ]}
          accessibilityRole="button"
          accessibilityLabel="Afficher ou masquer les filtres"
        >
          <Ionicons
            name="options-outline"
            size={20}
            color={SUNGA_COLORS.luminousWhite}
          />
        </Pressable>
      </View>

      {filtersVisible ? (
        <SearchFilters filters={filters} onChangeFilters={onChangeFilters} />
      ) : null}

      <Text style={styles.countText}>
        {results.length} {results.length > 1 ? 'prestataires trouvés' : 'prestataire trouvé'}
      </Text>

      {results.length === 0 ? (
        <View style={styles.emptyCard}>
          <Ionicons name="search-outline" size={30} color={SUNGA_COLORS.electricBlue} />
          <Text style={styles.emptyTitle}>Aucun prestataire trouvé</Text>
          <Text style={styles.emptyBody}>
            Essayez d'élargir votre commune, de modifier le budget ou de réinitialiser les
            filtres.
          </Text>
          <Pressable
            onPress={() => onChangeFilters(INITIAL_SEARCH_FILTERS)}
            style={styles.resetButton}
          >
            <Text style={styles.resetButtonText}>Réinitialiser la recherche</Text>
          </Pressable>
        </View>
      ) : (
        results.map((provider, idx) => (
          <ProviderCard
            key={provider.id}
            provider={provider}
            onViewProfile={onSelectProvider}
            entranceDelayMs={idx * 40}
          />
        ))
      )}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  scrollContent: {
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 24,
  },
  title: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 23,
    color: SUNGA_COLORS.luminousWhite,
  },
  subtitle: {
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 13,
    color: SUNGA_SURFACES.textSecondary,
    marginTop: 4,
    marginBottom: 14,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 14,
  },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 50,
    borderRadius: 16,
    borderWidth: 1.2,
    borderColor: SUNGA_COLORS.slateBlue,
    backgroundColor: SUNGA_SURFACES.glassBackground,
    paddingHorizontal: 12,
  },
  searchInput: {
    flex: 1,
    minHeight: 44,
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 14.5,
    color: SUNGA_COLORS.luminousWhite,
  },
  clearBtn: {
    minWidth: 32,
    minHeight: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterToggleBtn: {
    width: 50,
    height: 50,
    borderRadius: 16,
    borderWidth: 1.2,
    borderColor: SUNGA_COLORS.slateBlue,
    backgroundColor: SUNGA_SURFACES.glassBackground,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterToggleBtnActive: {
    borderColor: SUNGA_COLORS.electricBlue,
    backgroundColor: SUNGA_COLORS.electricBlue,
  },
  countText: {
    fontFamily: SUNGA_FONTS.medium,
    fontSize: 13,
    color: SUNGA_SURFACES.textSecondary,
    marginBottom: 10,
  },
  emptyCard: {
    alignItems: 'center',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: SUNGA_COLORS.slateBlue,
    backgroundColor: SUNGA_SURFACES.glassBackground,
    paddingHorizontal: 20,
    paddingVertical: 28,
    marginTop: 8,
  },
  emptyTitle: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 17,
    color: SUNGA_COLORS.luminousWhite,
    marginTop: 12,
  },
  emptyBody: {
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 13.5,
    lineHeight: 19,
    color: SUNGA_SURFACES.textSecondary,
    textAlign: 'center',
    marginTop: 6,
  },
  resetButton: {
    marginTop: 16,
    minHeight: 42,
    paddingHorizontal: 16,
    borderRadius: 12,
    backgroundColor: SUNGA_COLORS.electricBlue,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resetButtonText: {
    fontFamily: SUNGA_FONTS.medium,
    fontSize: 13.5,
    color: SUNGA_COLORS.luminousWhite,
  },
});
