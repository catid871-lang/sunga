import React from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { MainTabId } from '../../utils/sungaLogic';
import { SUNGA_COLORS, SUNGA_SURFACES } from '../theme/colors';
import { SUNGA_FONTS } from '../theme/typography';

interface BottomNavigationProps {
  activeTab: MainTabId;
  onSelectTab: (tab: MainTabId) => void;
  unreadChatCount?: number;
}

interface TabItemConfig {
  id: MainTabId;
  label: string;
  icon: string;
  activeIcon: string;
}

const TAB_ITEMS: readonly TabItemConfig[] = [
  { id: 'home', label: 'Accueil', icon: 'home-outline', activeIcon: 'home' },
  { id: 'search', label: 'Recherche', icon: 'search-outline', activeIcon: 'search' },
  { id: 'chat', label: 'Chat', icon: 'chatbubble-ellipses-outline', activeIcon: 'chatbubble-ellipses' },
  { id: 'profile', label: 'Profil', icon: 'person-outline', activeIcon: 'person' },
  { id: 'settings', label: 'Paramètres', icon: 'settings-outline', activeIcon: 'settings' },
] as const;

interface TabButtonProps {
  item: TabItemConfig;
  isActive: boolean;
  badgeCount?: number;
  compact: boolean;
  onPress: () => void;
}

const TabButton: React.FC<TabButtonProps> = ({
  item,
  isActive,
  badgeCount = 0,
  compact,
  onPress,
}) => {
  return (
    <Pressable
      onPress={onPress}
      style={[styles.tabButton, isActive && styles.tabButtonActive]}
      android_ripple={{ color: 'rgba(255, 121, 0, 0.16)' }}
      accessibilityRole="tab"
      accessibilityLabel={item.label}
      accessibilityState={{ selected: isActive }}
    >
      {isActive ? <View style={styles.activeTopIndicator} /> : null}

      <View style={styles.iconWrap}>
        <Ionicons
          name={isActive ? item.activeIcon : item.icon}
          size={compact ? 22 : 24}
          color={isActive ? SUNGA_COLORS.orangePrimary : SUNGA_COLORS.black}
        />
        {badgeCount > 0 ? (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>
              {badgeCount > 9 ? '9+' : badgeCount}
            </Text>
          </View>
        ) : null}
      </View>

      <Text
        numberOfLines={1}
        style={[
          styles.label,
          compact && styles.labelCompact,
          isActive && styles.labelActive,
        ]}
      >
        {item.label}
      </Text>
    </Pressable>
  );
};

/**
 * Barre de navigation inférieure persistante SUNGA (Orange + Noir + Blanc) à 5 onglets :
 * - Fond blanc #FFFFFF avec bordure #D9D9D9
 * - Onglets inactifs : icônes et libellés noirs #000000
 * - Onglet actif : indicateur, bordure et icône orange #FF7900
 */
export const BottomNavigation: React.FC<BottomNavigationProps> = ({
  activeTab,
  onSelectTab,
  unreadChatCount = 0,
}) => {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const compact = width < 360;

  return (
    <View
      style={[
        styles.container,
        { paddingBottom: Math.max(insets.bottom, 10) },
      ]}
    >
      <View style={styles.row}>
        {TAB_ITEMS.map((item) => (
          <TabButton
            key={item.id}
            item={item}
            isActive={activeTab === item.id}
            badgeCount={item.id === 'chat' ? unreadChatCount : 0}
            compact={compact}
            onPress={() => onSelectTab(item.id)}
          />
        ))}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: SUNGA_COLORS.white,
    borderTopWidth: 1.5,
    borderTopColor: SUNGA_COLORS.border,
    paddingTop: 8,
    paddingHorizontal: 6,
    elevation: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
  },
  tabButton: {
    flex: 1,
    minHeight: 56,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
    paddingHorizontal: 2,
    position: 'relative',
  },
  tabButtonActive: {
    backgroundColor: SUNGA_SURFACES.cardSelectedBackground,
    borderWidth: 1,
    borderColor: SUNGA_COLORS.orangePrimary,
  },
  activeTopIndicator: {
    position: 'absolute',
    top: 2,
    width: 26,
    height: 3,
    borderRadius: 2,
    backgroundColor: SUNGA_COLORS.orangePrimary,
  },
  iconWrap: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
    marginBottom: 3,
  },
  badge: {
    position: 'absolute',
    top: -5,
    right: -12,
    minWidth: 19,
    height: 19,
    borderRadius: 10,
    backgroundColor: SUNGA_COLORS.orangePrimary,
    borderWidth: 1.5,
    borderColor: SUNGA_COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  badgeText: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 11,
    color: SUNGA_COLORS.white,
  },
  label: {
    fontFamily: SUNGA_FONTS.medium,
    fontSize: 12.5,
    lineHeight: 16,
    color: SUNGA_COLORS.black,
  },
  labelCompact: {
    fontSize: 11.5,
  },
  labelActive: {
    fontFamily: SUNGA_FONTS.bold,
    color: SUNGA_COLORS.orangePrimary,
  },
});
