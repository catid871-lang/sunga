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
import { Ionicons } from '@expo/vector-icons';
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
        <Text style={styles.panelTitle}>Filtres et tri</Text>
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
              {active ? (
                <Ionicons name="checkmark" size={16} color={SUNGA_COLORS.white} />
              ) : null}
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
          accessibilityRole="button"
          accessibilityState={{ selected: filters.categoryId === 'all' }}
        >
          {filters.categoryId === 'all' ? (
            <Ionicons name="checkmark" size={16} color={SUNGA_COLORS.white} />
          ) : null}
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
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
            >
              {active ? (
                <Ionicons name="checkmark" size={16} color={SUNGA_COLORS.white} />
              ) : null}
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
          accessibilityRole="button"
          accessibilityState={{ selected: filters.commune === '' }}
        >
          {filters.commune === '' ? (
            <Ionicons name="checkmark" size={16} color={SUNGA_COLORS.white} />
          ) : null}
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
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
            >
              {active ? (
                <Ionicons name="checkmark" size={16} color={SUNGA_COLORS.white} />
              ) : null}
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
            selectionColor={SUNGA_COLORS.orangePrimary}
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
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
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
            selectionColor={SUNGA_COLORS.orangePrimary}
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
            selectionColor={SUNGA_COLORS.orangePrimary}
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
          trackColor={{ false: SUNGA_COLORS.border, true: SUNGA_COLORS.orangePrimary }}
          thumbColor={SUNGA_COLORS.white}
        />
      </View>

      <View style={styles.switchRow}>
        <Text style={styles.switchLabel}>Disponibles immédiatement</Text>
        <Switch
          value={filters.availableOnly}
          onValueChange={(availableOnly) => update({ availableOnly })}
          trackColor={{ false: SUNGA_COLORS.border, true: SUNGA_COLORS.orangePrimary }}
          thumbColor={SUNGA_COLORS.white}
        />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  panel: {
    backgroundColor: SUNGA_COLORS.lightGray,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: SUNGA_COLORS.border,
    padding: 16,
    marginBottom: 16,
  },
  panelHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  panelTitle: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 18,
    color: SUNGA_COLORS.black,
  },
  resetBtn: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  groupLabel: {
    fontFamily: SUNGA_FONTS.medium,
    fontSize: 15,
    color: SUNGA_COLORS.black,
    marginTop: 10,
    marginBottom: 8,
  },
  chipsRow: {
    gap: 8,
    paddingBottom: 4,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minHeight: 44,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: SUNGA_COLORS.border,
    backgroundColor: SUNGA_COLORS.white,
    justifyContent: 'center',
  },
  chipActive: {
    borderColor: SUNGA_COLORS.orangePrimary,
    backgroundColor: SUNGA_COLORS.orangePrimary,
  },
  chipText: {
    fontFamily: SUNGA_FONTS.medium,
    fontSize: 15,
    color: SUNGA_COLORS.black,
  },
  chipTextActive: {
    fontFamily: SUNGA_FONTS.bold,
    color: SUNGA_COLORS.white,
  },
  twoColRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 6,
  },
  col: {
    flex: 1,
    minWidth: 135,
  },
  smallInput: {
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: SUNGA_COLORS.border,
    backgroundColor: SUNGA_COLORS.white,
    paddingHorizontal: 12,
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 16,
    color: SUNGA_COLORS.black,
  },
  ratingRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  ratingPill: {
    minHeight: 44,
    paddingHorizontal: 11,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: SUNGA_COLORS.border,
    backgroundColor: SUNGA_COLORS.white,
    justifyContent: 'center',
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    minHeight: 48,
    marginTop: 10,
  },
  switchLabel: {
    flex: 1,
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 15,
    lineHeight: 21,
    color: SUNGA_COLORS.black,
  },
});
