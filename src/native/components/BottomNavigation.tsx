import React, { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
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
  const reduceMotion = useReducedMotion();
  const indicatorProgress = useSharedValue(isActive ? 1 : 0);
  const pressScale = useSharedValue(1);

  useEffect(() => {
    indicatorProgress.value = withTiming(isActive ? 1 : 0, {
      duration: reduceMotion ? 0 : 200,
      easing: Easing.out(Easing.cubic),
    });
  }, [indicatorProgress, isActive, reduceMotion]);

  const indicatorStyle = useAnimatedStyle(() => ({
    opacity: indicatorProgress.value,
    transform: [{ scaleX: 0.6 + indicatorProgress.value * 0.4 }],
  }));

  const iconScaleStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pressScale.value }],
  }));

  return (
    <Pressable
      onPress={onPress}
      onPressIn={() => {
        if (!reduceMotion) {
          pressScale.value = withSpring(0.92, { damping: 18, stiffness: 320 });
        }
      }}
      onPressOut={() => {
        if (!reduceMotion) {
          pressScale.value = withSpring(1, { damping: 15, stiffness: 280 });
        }
      }}
      style={styles.tabButton}
      accessibilityRole="tab"
      accessibilityLabel={item.label}
      accessibilityState={{ selected: isActive }}
    >
      <Animated.View style={[styles.activeTopIndicator, indicatorStyle]} />

      <Animated.View style={[styles.iconWrap, iconScaleStyle]}>
        <Ionicons
          name={isActive ? item.activeIcon : item.icon}
          size={compact ? 20 : 22}
          color={isActive ? SUNGA_COLORS.electricBlue : SUNGA_SURFACES.textSecondary}
        />
        {badgeCount > 0 ? (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{badgeCount > 9 ? '9+' : badgeCount}</Text>
          </View>
        ) : null}
      </Animated.View>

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
 * Barre de navigation inférieure persistante à 5 onglets (SUNGA Lot 03).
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
        { paddingBottom: Math.max(insets.bottom, 8) },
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
    backgroundColor: 'rgba(5, 9, 31, 0.94)',
    borderTopWidth: 1,
    borderTopColor: 'rgba(52, 59, 92, 0.85)',
    paddingTop: 6,
    paddingHorizontal: 4,
    shadowColor: SUNGA_COLORS.electricBlue,
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.14,
    shadowRadius: 12,
    elevation: 12,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
  },
  tabButton: {
    flex: 1,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
    position: 'relative',
  },
  activeTopIndicator: {
    position: 'absolute',
    top: -6,
    width: 28,
    height: 3,
    borderRadius: 2,
    backgroundColor: SUNGA_COLORS.electricBlue,
  },
  iconWrap: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 3,
  },
  badge: {
    position: 'absolute',
    top: -5,
    right: -10,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: SUNGA_COLORS.electricBlue,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  badgeText: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 9.5,
    color: SUNGA_COLORS.luminousWhite,
  },
  label: {
    fontFamily: SUNGA_FONTS.medium,
    fontSize: 11,
    lineHeight: 14,
    color: SUNGA_SURFACES.textSecondary,
  },
  labelCompact: {
    fontSize: 10,
  },
  labelActive: {
    color: SUNGA_COLORS.electricBlue,
  },
});
