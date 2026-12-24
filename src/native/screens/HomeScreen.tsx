import React, { useEffect, useMemo, useState } from 'react';
import {
  Image,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SUNGA_ICON_192 } from '../../utils/sungaBrandAssets';
import {
  DemoProvider,
  ProviderPromotion,
  ServiceCategoryId,
} from '../../data/sungaMockData';
import { fetchActiveProviders } from '../../services/providerService';
import { fetchActivePromotions } from '../../services/promotionService';
import {
  filterPromotedShowcase,
  getActivePromotedShowcase,
  paginateShowcaseItems,
  ShowcaseMediaFilter,
} from '../../utils/sungaLogic';
import {
  FullscreenVideoModal,
  NativeFullscreenVideoTarget,
} from '../components/media/FullscreenVideoModal';
import { ShowcaseCard } from '../components/ShowcaseCard';
import { SUNGA_COLORS, SUNGA_SURFACES } from '../theme/colors';
import { SUNGA_FONTS } from '../theme/typography';

interface HomeScreenProps {
  firstName?: string;
  userCommune?: string;
  userQuartier?: string;
  onSearchSubmit?: (query: string, categoryId?: ServiceCategoryId) => void;
  onSelectProvider: (provider: DemoProvider) => void;
}

const FILTER_TABS: readonly { id: ShowcaseMediaFilter; label: string }[] = [
  { id: 'all', label: 'Tous' },
  { id: 'photos', label: 'Photos' },
  { id: 'videos', label: 'Vidéos' },
];

const INITIAL_BATCH_SIZE = 4;
const BATCH_INCREMENT = 2;

export const HomeScreen: React.FC<HomeScreenProps> = ({ onSelectProvider }) => {
  const { width } = useWindowDimensions();
  const horizontalPadding = width < 360 ? 10 : 12;
  const columnGap = 10;
  const columnWidth = Math.floor(
    (width - horizontalPadding * 2 - columnGap) / 2,
  );

  const [searchQuery, setSearchQuery] = useState('');
  const [mediaFilter, setMediaFilter] = useState<ShowcaseMediaFilter>('all');
  const [visibleCount, setVisibleCount] = useState(INITIAL_BATCH_SIZE);
  const [fullscreenVideo, setFullscreenVideo] = useState<NativeFullscreenVideoTarget | null>(
    null,
  );

  const [providers, setProviders] = useState<DemoProvider[]>([]);
  const [promotions, setPromotions] = useState<ProviderPromotion[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.all([fetchActiveProviders(), fetchActivePromotions()]).then(([provs, promos]) => {
      if (!active) return;
      setProviders(provs);
      setPromotions(promos);
      setIsLoading(false);
    }).catch(() => {
      if (!active) return;
      setIsLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  // Règle commerciale absolue : uniquement les prestataires payants actifs et non expirés
  const activePromotedItems = useMemo(
    () => getActivePromotedShowcase(providers, promotions, new Date()),
    [providers, promotions],
  );

  const filteredItems = useMemo(
    () => filterPromotedShowcase(activePromotedItems, mediaFilter, searchQuery),
    [activePromotedItems, mediaFilter, searchQuery],
  );

  useEffect(() => {
    setVisibleCount(INITIAL_BATCH_SIZE);
  }, [mediaFilter, searchQuery]);

  const { visibleItems, hasMore, remainingCount } = useMemo(
    () => paginateShowcaseItems(filteredItems, visibleCount),
    [filteredItems, visibleCount],
  );

  const { leftColumnItems, rightColumnItems } = useMemo(() => {
    const left: typeof visibleItems = [];
    const right: typeof visibleItems = [];
    visibleItems.forEach((item, idx) => {
      if (idx % 2 === 0) {
        left.push(item);
      } else {
        right.push(item);
      }
    });
    return { leftColumnItems: left, rightColumnItems: right };
  }, [visibleItems]);

  const handleScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (!hasMore) return;
    const { layoutMeasurement, contentOffset, contentSize } = e.nativeEvent;
    const nearBottom =
      layoutMeasurement.height + contentOffset.y >= contentSize.height - 120;
    if (nearBottom) {
      setVisibleCount((prev) => prev + BATCH_INCREMENT);
    }
  };

  const renderCard = (item: (typeof visibleItems)[number]) => (
    <ShowcaseCard
      key={item.provider.id}
      provider={item.provider}
      promotion={item.promotion}
      columnWidth={columnWidth}
      onOpenVideoFullscreen={() =>
        setFullscreenVideo({
          provider: item.provider,
          videoUrl: item.promotion.mediaUrl,
          title: item.promotion.mediaTitle,
          isPromoted: true,
        })
      }
      onViewProfile={onSelectProvider}
    />
  );

  return (
    <View style={styles.wrapper}>
      {/* En-tête : logo compact SUNGA + recherche + 3 filtres */}
      <View style={[styles.headerContainer, { paddingHorizontal: horizontalPadding }]}>
        <View style={styles.searchRow}>
          <View style={styles.logoPill}>
            <Image
              source={{ uri: SUNGA_ICON_192 }}
              resizeMode="cover"
              style={styles.logoIcon}
              importantForAccessibility="no"
            />
            <Text style={styles.logoText}>SUNGA</Text>
          </View>

          <View style={styles.searchBar}>
            <Ionicons name="search-outline" size={18} color={SUNGA_SURFACES.textMuted} />
            <TextInput
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="Rechercher un prestataire ou un métier"
              placeholderTextColor={SUNGA_SURFACES.placeholder}
              selectionColor={SUNGA_COLORS.orangePrimary}
              returnKeyType="search"
              style={styles.searchInput}
            />
            {searchQuery.length > 0 ? (
              <Pressable
                onPress={() => setSearchQuery('')}
                style={styles.clearBtn}
                accessibilityRole="button"
                accessibilityLabel="Effacer la recherche"
              >
                <Ionicons name="close" size={16} color={SUNGA_COLORS.black} />
              </Pressable>
            ) : null}
          </View>
        </View>

        <View style={styles.filterTabsRow}>
          {FILTER_TABS.map((tab) => {
            const active = mediaFilter === tab.id;
            return (
              <Pressable
                key={tab.id}
                onPress={() => setMediaFilter(tab.id)}
                style={styles.filterTab}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
              >
                <Text style={[styles.filterTabText, active && styles.filterTabTextActive]}>
                  {tab.label}
                </Text>
                {active ? <View style={styles.filterIndicator} /> : null}
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Grille 2 colonnes à défilement vertical continu */}
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingHorizontal: horizontalPadding },
        ]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        onScroll={handleScroll}
        scrollEventThrottle={120}
      >
        {visibleItems.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={styles.emptyTitle}>
              Aucun prestataire mis en avant trouvé
            </Text>
            <Text style={styles.emptyBody}>
              Ajustez votre recherche ou sélectionnez un autre filtre.
            </Text>
            {searchQuery || mediaFilter !== 'all' ? (
              <Pressable
                onPress={() => {
                  setSearchQuery('');
                  setMediaFilter('all');
                }}
                style={styles.resetBtn}
                accessibilityRole="button"
              >
                <Text style={styles.resetBtnText}>Réinitialiser</Text>
              </Pressable>
            ) : null}
          </View>
        ) : (
          <>
            <View style={[styles.masonryGrid, { gap: columnGap }]}>
              <View style={styles.column}>{leftColumnItems.map(renderCard)}</View>
              <View style={styles.column}>{rightColumnItems.map(renderCard)}</View>
            </View>

            {hasMore ? (
              <Pressable
                onPress={() => setVisibleCount((prev) => prev + BATCH_INCREMENT)}
                style={styles.loadMoreBtn}
                accessibilityRole="button"
              >
                <Text style={styles.loadMoreText}>
                  Charger plus ({remainingCount})
                </Text>
              </Pressable>
            ) : null}
          </>
        )}
      </ScrollView>

      <FullscreenVideoModal
        target={fullscreenVideo}
        onClose={() => setFullscreenVideo(null)}
        onViewProfile={onSelectProvider}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    flex: 1,
  },
  headerContainer: {
    paddingTop: 10,
    backgroundColor: SUNGA_COLORS.white,
    borderBottomWidth: 1,
    borderBottomColor: SUNGA_COLORS.border,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 6,
  },
  logoPill: {
    height: 40,
    borderRadius: 20,
    backgroundColor: SUNGA_COLORS.black,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  logoIcon: {
    width: 22,
    height: 22,
    borderRadius: 6,
  },
  logoText: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 11,
    letterSpacing: 1.5,
    color: SUNGA_COLORS.white,
  },
  searchBar: {
    flex: 1,
    minHeight: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: SUNGA_COLORS.border,
    backgroundColor: SUNGA_COLORS.lightGray,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingLeft: 12,
    paddingRight: 6,
  },
  searchInput: {
    flex: 1,
    minHeight: 40,
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 14,
    color: SUNGA_COLORS.black,
  },
  clearBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: SUNGA_COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterTabsRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  filterTab: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  filterTabText: {
    fontFamily: SUNGA_FONTS.medium,
    fontSize: 15,
    color: SUNGA_COLORS.mediumGray,
  },
  filterTabTextActive: {
    fontFamily: SUNGA_FONTS.bold,
    color: SUNGA_COLORS.black,
  },
  filterIndicator: {
    position: 'absolute',
    bottom: 0,
    width: 44,
    height: 3,
    borderRadius: 2,
    backgroundColor: SUNGA_COLORS.orangePrimary,
  },
  scrollContent: {
    paddingTop: 10,
    paddingBottom: 24,
  },
  masonryGrid: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  column: {
    flex: 1,
  },
  emptyBox: {
    marginTop: 18,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: SUNGA_COLORS.border,
    backgroundColor: SUNGA_COLORS.lightGray,
    padding: 20,
    alignItems: 'center',
  },
  emptyTitle: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 16,
    color: SUNGA_COLORS.black,
    textAlign: 'center',
  },
  emptyBody: {
    marginTop: 6,
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 14,
    color: SUNGA_COLORS.mediumGray,
    textAlign: 'center',
  },
  resetBtn: {
    marginTop: 14,
    minHeight: 44,
    borderRadius: 12,
    backgroundColor: SUNGA_COLORS.orangePrimary,
    paddingHorizontal: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resetBtnText: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 14,
    color: SUNGA_COLORS.white,
  },
  loadMoreBtn: {
    alignSelf: 'center',
    marginTop: 8,
    minHeight: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: SUNGA_COLORS.border,
    backgroundColor: SUNGA_COLORS.white,
    paddingHorizontal: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadMoreText: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 14,
    color: SUNGA_COLORS.black,
  },
});
