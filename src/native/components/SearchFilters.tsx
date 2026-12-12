import React from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { KINSHASA_COMMUNES } from '../../data/kinshasaCommunes';
import { SERVICE_CATEGORIES, ServiceCategoryId } from '../../data/sungaMockData';
import {
  INITIAL_SEARCH_FILTERS,
  ProviderSearchFilters,
  ProviderSortBy,
} from '../../utils/sungaLogic';
import { SUNGA_COLORS, SUNGA_SURFACES } from '../theme/colors';
import { SUNGA_FONTS, SUNGA_TYPOGRAPHY } from '../theme/typography';

interface SearchFiltersProps {
  filters: ProviderSearchFilters;
  onChangeFilters: (next: ProviderSearchFilters) => void;
}

const SORT_OPTIONS: readonly { id: ProviderSortBy; label: string }[] = [
  { id: 'relevance', label: 'Pertinence' },
  { id: 'nearest', label: 'Plus proches' },
  { id: 'rating', label: 'Mieux notés' },
  { id: 'price_asc', label: 'Prix croissant' },
] as const;

const RATING_OPTIONS: readonly number[] = [0, 4, 4.5, 4.8];

export const SearchFilters: React.FC<SearchFiltersProps> = ({
  filters,
  onChangeFilters,
}) => {
  const update = (patch: Partial<ProviderSearchFilters>) => {
    onChangeFilters({ ...filters, ...patch });
  };

  return (
    <View style={styles.panel}>
      <View style={styles.panelHeader}>
        <Text style={[SUNGA_TYPOGRAPHY.label, styles.panelTitle]}>Filtres et tri</Text>
        <Pressable
          onPress={() => onChangeFilters({ ...INITIAL_SEARCH_FILTERS, query: filters.query })}
          style={styles.resetBtn}
          accessibilityRole="button"
          accessibilityLabel="Réinitialiser les filtres"
        >
          <Text style={SUNGA_TYPOGRAPHY.link}>Réinitialiser</Text>
        </Pressable>
      </View>

      {/* Tri */}
      <Text style={styles.groupLabel}>Trier par</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipsRow}
      >
        {SORT_OPTIONS.map((opt) => {
          const active = filters.sortBy === opt.id;
          return (
            <Pressable
              key={opt.id}
              onPress={() => update({ sortBy: opt.id })}
              style={[styles.chip, active && styles.chipActive]}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>
                {opt.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* Catégorie */}
      <Text style={styles.groupLabel}>Catégorie</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipsRow}
      >
        <Pressable
          onPress={() => update({ categoryId: 'all' })}
          style={[styles.chip, filters.categoryId === 'all' && styles.chipActive]}
        >
          <Text
            style={[
              styles.chipText,
              filters.categoryId === 'all' && styles.chipTextActive,
            ]}
          >
            Toutes
          </Text>
        </Pressable>
        {SERVICE_CATEGORIES.map((cat) => {
          const active = filters.categoryId === cat.id;
          return (
            <Pressable
              key={cat.id}
              onPress={() => update({ categoryId: cat.id as ServiceCategoryId })}
              style={[styles.chip, active && styles.chipActive]}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>
                {cat.shortLabel}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* Commune */}
      <Text style={styles.groupLabel}>Commune</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipsRow}
      >
        <Pressable
          onPress={() => update({ commune: '' })}
          style={[styles.chip, filters.commune === '' && styles.chipActive]}
        >
          <Text style={[styles.chipText, filters.commune === '' && styles.chipTextActive]}>
            Toutes
          </Text>
        </Pressable>
        {KINSHASA_COMMUNES.map((c) => {
          const active = filters.commune === c.name;
          return (
            <Pressable
              key={c.id}
              onPress={() => update({ commune: c.name })}
              style={[styles.chip, active && styles.chipActive]}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>
                {c.name}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* Quartier & Prix */}
      <View style={styles.twoColRow}>
        <View style={styles.col}>
          <Text style={styles.groupLabel}>Quartier</Text>
          <TextInput
            value={filters.quartier}
            onChangeText={(quartier) => update({ quartier })}
            placeholder="Ex. Socimat"
            placeholderTextColor={SUNGA_SURFACES.placeholder}
            style={styles.smallInput}
          />
        </View>
        <View style={styles.col}>
          <Text style={styles.groupLabel}>Note minimale</Text>
          <View style={styles.ratingRow}>
            {RATING_OPTIONS.map((r) => {
              const active = filters.minRating === r;
              return (
                <Pressable
                  key={r}
                  onPress={() => update({ minRating: r })}
                  style={[styles.ratingPill, active && styles.chipActive]}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>
                    {r === 0 ? 'Toutes' : `${r}+`}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>

      <View style={styles.twoColRow}>
        <View style={styles.col}>
          <Text style={styles.groupLabel}>Prix min (FC)</Text>
          <TextInput
            value={filters.minPriceFc}
            onChangeText={(minPriceFc) => update({ minPriceFc: minPriceFc.replace(/\D/g, '') })}
            placeholder="Ex. 10000"
            placeholderTextColor={SUNGA_SURFACES.placeholder}
            keyboardType="numeric"
            style={styles.smallInput}
          />
        </View>
        <View style={styles.col}>
          <Text style={styles.groupLabel}>Prix max (FC)</Text>
          <TextInput
            value={filters.maxPriceFc}
            onChangeText={(maxPriceFc) => update({ maxPriceFc: maxPriceFc.replace(/\D/g, '') })}
            placeholder="Ex. 35000"
            placeholderTextColor={SUNGA_SURFACES.placeholder}
            keyboardType="numeric"
            style={styles.smallInput}
          />
        </View>
      </View>

      {/* Toggles Vérifié & Disponibilité */}
      <View style={styles.switchRow}>
        <Text style={styles.switchLabel}>Prestataires vérifiés uniquement</Text>
        <Switch
          value={filters.verifiedOnly}
          onValueChange={(verifiedOnly) => update({ verifiedOnly })}
          trackColor={{ false: SUNGA_COLORS.slateBlue, true: SUNGA_COLORS.electricBlue }}
          thumbColor={SUNGA_COLORS.luminousWhite}
        />
      </View>

      <View style={styles.switchRow}>
        <Text style={styles.switchLabel}>Disponibles immédiatement</Text>
        <Switch
          value={filters.availableOnly}
          onValueChange={(availableOnly) => update({ availableOnly })}
          trackColor={{ false: SUNGA_COLORS.slateBlue, true: SUNGA_COLORS.electricBlue }}
          thumbColor={SUNGA_COLORS.luminousWhite}
        />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  panel: {
    backgroundColor: 'rgba(5, 9, 31, 0.88)',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: SUNGA_COLORS.slateBlue,
    padding: 14,
    marginBottom: 14,
  },
  panelHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  panelTitle: {
    fontSize: 15,
  },
  resetBtn: {
    minHeight: 36,
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  groupLabel: {
    fontFamily: SUNGA_FONTS.medium,
    fontSize: 12,
    color: SUNGA_SURFACES.textSecondary,
    marginTop: 8,
    marginBottom: 6,
  },
  chipsRow: {
    gap: 8,
    paddingBottom: 4,
  },
  chip: {
    minHeight: 36,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: SUNGA_COLORS.slateBlue,
    backgroundColor: 'rgba(0, 0, 0, 0.25)',
    justifyContent: 'center',
  },
  chipActive: {
    borderColor: SUNGA_COLORS.electricBlue,
    backgroundColor: 'rgba(8, 127, 245, 0.2)',
  },
  chipText: {
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 12.5,
    color: SUNGA_SURFACES.textSecondary,
  },
  chipTextActive: {
    fontFamily: SUNGA_FONTS.medium,
    color: SUNGA_COLORS.luminousWhite,
  },
  twoColRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  col: {
    flex: 1,
  },
  smallInput: {
    minHeight: 42,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: SUNGA_COLORS.slateBlue,
    backgroundColor: 'rgba(0, 0, 0, 0.28)',
    paddingHorizontal: 10,
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 13.5,
    color: SUNGA_COLORS.luminousWhite,
  },
  ratingRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  ratingPill: {
    minHeight: 36,
    paddingHorizontal: 9,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: SUNGA_COLORS.slateBlue,
    justifyContent: 'center',
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 44,
    marginTop: 6,
  },
  switchLabel: {
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 13.5,
    color: SUNGA_COLORS.luminousWhite,
  },
});
