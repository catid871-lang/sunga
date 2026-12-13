import React, { useEffect, useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { DemoProvider } from '../../data/sungaMockData';
import {
  filterAndSortProviders,
  INITIAL_SEARCH_FILTERS,
  ProviderSearchFilters,
} from '../../utils/sungaLogic';
import { fetchActiveProviders } from '../../services/providerService';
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
  const [providers, setProviders] = useState<DemoProvider[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetchActiveProviders().then((provs) => {
      if (!active) return;
      setProviders(provs);
      setIsLoading(false);
    }).catch(() => {
      if (!active) return;
      setIsLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const results = useMemo(
    () => filterAndSortProviders(providers, filters),
    [providers, filters],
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
          <Ionicons name="search-outline" size={20} color={SUNGA_SURFACES.textMuted} />
          <TextInput
            value={filters.query}
            onChangeText={(query) => onChangeFilters({ ...filters, query })}
            placeholder="Métier, nom, commune, compétence..."
            placeholderTextColor={SUNGA_SURFACES.placeholder}
            selectionColor={SUNGA_COLORS.orangePrimary}
            style={styles.searchInput}
          />
          {filters.query.length > 0 ? (
            <Pressable
              onPress={() => onChangeFilters({ ...filters, query: '' })}
              style={styles.clearBtn}
              accessibilityRole="button"
              accessibilityLabel="Effacer la recherche"
            >
              <Ionicons name="close-circle" size={20} color={SUNGA_SURFACES.textMuted} />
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
          accessibilityState={{ expanded: filtersVisible } as { selected?: boolean }}
        >
          <Ionicons
            name="options-outline"
            size={22}
            color={filtersVisible ? SUNGA_COLORS.white : SUNGA_COLORS.black}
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
          <Ionicons name="search-outline" size={32} color={SUNGA_COLORS.orangePrimary} />
          <Text style={styles.emptyTitle}>Aucun prestataire trouvé</Text>
          <Text style={styles.emptyBody}>
            Essayez d'élargir votre commune, de modifier le budget ou de réinitialiser les
            filtres.
          </Text>
          <Pressable
            onPress={() => onChangeFilters(INITIAL_SEARCH_FILTERS)}
            style={styles.resetButton}
            accessibilityRole="button"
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
            entranceDelayMs={idx * 35}
          />
        ))
      )}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  scrollContent: {
    paddingHorizontal: 18,
    paddingTop: 16,
    paddingBottom: 28,
  },
  title: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 28,
    lineHeight: 34,
    color: SUNGA_COLORS.black,
  },
  subtitle: {
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 16,
    lineHeight: 22,
    color: SUNGA_SURFACES.textSecondary,
    marginTop: 6,
    marginBottom: 16,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 16,
  },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 52,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: SUNGA_COLORS.border,
    backgroundColor: SUNGA_COLORS.inputBg,
    paddingHorizontal: 12,
  },
  searchInput: {
    flex: 1,
    minHeight: 46,
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 16,
    color: SUNGA_COLORS.black,
  },
  clearBtn: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterToggleBtn: {
    width: 52,
    height: 52,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: SUNGA_COLORS.border,
    backgroundColor: SUNGA_COLORS.cardBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterToggleBtnActive: {
    borderColor: SUNGA_COLORS.orangeBright,
    backgroundColor: SUNGA_COLORS.orangePrimary,
  },
  countText: {
    fontFamily: SUNGA_FONTS.medium,
    fontSize: 15,
    color: SUNGA_SURFACES.textSecondary,
    marginBottom: 12,
  },
  emptyCard: {
    alignItems: 'center',
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: SUNGA_COLORS.border,
    backgroundColor: SUNGA_COLORS.cardBg,
    paddingHorizontal: 22,
    paddingVertical: 30,
    marginTop: 8,
  },
  emptyTitle: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 19,
    color: SUNGA_COLORS.black,
    marginTop: 12,
    textAlign: 'center',
  },
  emptyBody: {
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 16,
    lineHeight: 22,
    color: SUNGA_SURFACES.textSecondary,
    textAlign: 'center',
    marginTop: 8,
  },
  resetButton: {
    marginTop: 18,
    minHeight: 48,
    paddingHorizontal: 20,
    borderRadius: 14,
    backgroundColor: SUNGA_COLORS.orangePrimary,
    borderWidth: 1,
    borderColor: SUNGA_COLORS.orangeBright,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resetButtonText: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 16,
    color: SUNGA_COLORS.white,
  },
});
