import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ServiceCategory } from '../../data/sungaMockData';
import { SUNGA_COLORS, SUNGA_SURFACES } from '../theme/colors';
import { SUNGA_FONTS } from '../theme/typography';

interface ServiceCategoryCardProps {
  category: ServiceCategory;
  selected?: boolean;
  onPress: () => void;
  compact?: boolean;
}

/**
 * Carte catégorie SUNGA (fond blanc, bordure #D9D9D9, sélection orange #FF7900).
 */
export const ServiceCategoryCard: React.FC<ServiceCategoryCardProps> = ({
  category,
  selected = false,
  onPress,
  compact = false,
}) => {
  return (
    <Pressable
      onPress={onPress}
      android_ripple={{ color: 'rgba(255, 121, 0, 0.2)' }}
      style={[
        styles.wrapper,
        compact && styles.wrapperCompact,
        selected && styles.wrapperSelected,
      ]}
      accessibilityRole="button"
      accessibilityLabel={category.label}
      accessibilityState={{ selected }}
    >
      <View style={styles.topRow}>
        <View style={[styles.iconBox, selected && styles.iconBoxSelected]}>
          <Ionicons
            name={category.iconName}
            size={24}
            color={selected ? SUNGA_COLORS.white : SUNGA_COLORS.black}
          />
        </View>
        {selected ? (
          <Ionicons name="checkmark-circle" size={20} color={SUNGA_COLORS.orangePrimary} />
        ) : null}
      </View>

      <Text numberOfLines={2} style={styles.label}>
        {category.shortLabel}
      </Text>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    width: '48.2%',
    minHeight: 102,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: SUNGA_COLORS.border,
    backgroundColor: SUNGA_COLORS.cardBg,
    paddingHorizontal: 14,
    paddingVertical: 14,
    justifyContent: 'space-between',
  },
  wrapperCompact: {
    width: '48.2%',
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  wrapperSelected: {
    borderColor: SUNGA_COLORS.orangePrimary,
    backgroundColor: SUNGA_SURFACES.cardSelectedBackground,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  iconBox: {
    width: 44,
    height: 44,
    borderRadius: 13,
    backgroundColor: SUNGA_COLORS.lightGray,
    borderWidth: 1,
    borderColor: SUNGA_COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBoxSelected: {
    backgroundColor: SUNGA_COLORS.orangePrimary,
    borderColor: SUNGA_COLORS.orangePrimary,
  },
  label: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 15,
    lineHeight: 20,
    color: SUNGA_COLORS.black,
  },
});
