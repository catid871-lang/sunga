import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Compass,
  Film,
  Hash,
  Play,
  RefreshCw,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { DemoProvider, SERVICE_CATEGORIES } from '../../data/sungaMockData';
import {
  INITIAL_SEARCH_FILTERS,
  ProviderSearchFilters,
} from '../../utils/sungaLogic';
import { normalizeSearchQuery } from '../../utils/discoverySearchUtils';
import {
  DEFAULT_SEARCH_PAGE_SIZE,
  RemoteCategoryOption,
} from '../../services/providerService';
import {
  DiscoverFeedItem,
  formatHashtagDisplay,
  searchHashtags,
  SungaHashtagRecord,
} from '../../video';
import {
  fetchDiscoverVideoFeedWithCache,
  fetchPopularHashtagsWithCache,
  readCachedDiscoverFeed,
  readCachedProviderSearch,
  searchProvidersResultWithCache,
} from '../../offline/offlineReadCache';
import { WebProviderCard } from './WebProviderCard';
import { WebSearchFilters } from './WebSearchFilters';
import { SungaLoadBoundary, SungaLoader } from '../SungaLoader';
import {
  getSearchScreenExtraCopy,
  getUiChromeCopy,
  normalizeUserFacingError,
  useSungaI18n,
} from '../../i18n';

type SearchTabId = 'all' | 'providers' | 'publications' | 'hashtags';

interface WebSearchScreenProps {
  filters: ProviderSearchFilters;
  currentUserId?: string | null;
  onChangeFilters: (next: ProviderSearchFilters) => void;
  onSelectProvider: (provider: DemoProvider) => void;
  onOpenDiscoveryMedia?: (mediaId: string, hashtag?: string | null) => void;
  onBack?: () => void;
}

const PUBLICATIONS_PAGE_SIZE = 8;

export const WebSearchScreen: React.FC<WebSearchScreenProps> = ({
  filters,
  currentUserId = null,
  onChangeFilters,
  onSelectProvider,
  onOpenDiscoveryMedia,
  onBack,
}) => {
  const { language } = useSungaI18n();
  const sCopy = getSearchScreenExtraCopy(language);
  const chromeCopy = getUiChromeCopy(language);
  const [activeTab, setActiveTab] = useState<SearchTabId>('all');
  const [filtersVisible, setFiltersVisible] = useState(false);

  // Prestataires
  const [providers, setProviders] = useState<DemoProvider[]>([]);
  const [remoteCategories, setRemoteCategories] = useState<RemoteCategoryOption[]>([]);
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [hasMoreProviders, setHasMoreProviders] = useState(false);
  const [isLoadingProviders, setIsLoadingProviders] = useState(true);
  const [isLoadingMoreProviders, setIsLoadingMoreProviders] = useState(false);
  const [isConfigured, setIsConfigured] = useState<boolean>(true);
  const [providersError, setProvidersError] = useState<string | null>(null);

  // Publications Discovery approuvées (vidéos & photos)
  const [publications, setPublications] = useState<DiscoverFeedItem[]>([]);
  const [hasMorePublications, setHasMorePublications] = useState(false);
  const [isLoadingPublications, setIsLoadingPublications] = useState(false);
  const [isLoadingMorePublications, setIsLoadingMorePublications] = useState(false);
  const [publicationsError, setPublicationsError] = useState<string | null>(null);

  // Hashtags réels (sunga_hashtags)
  const [popularHashtags, setPopularHashtags] = useState<SungaHashtagRecord[]>([]);
  const [hashtags, setHashtags] = useState<SungaHashtagRecord[]>([]);
  const [isLoadingHashtags, setIsLoadingHashtags] = useState(false);
  const [hashtagsError, setHashtagsError] = useState<string | null>(null);

  const [debouncedFilters, setDebouncedFilters] = useState<ProviderSearchFilters>(filters);
  const requestIdRef = useRef(0);
  const pubRequestIdRef = useRef(0);
  const tagRequestIdRef = useRef(0);

  // Charger les suggestions réelles de hashtags populaires au montage (avec cache SWR)
  useEffect(() => {
    let active = true;
    void fetchPopularHashtagsWithCache(10, currentUserId).then((res) => {
      if (active && res.success) {
        setPopularHashtags(res.data);
      }
    });
    return () => {
      active = false;
    };
  }, [currentUserId]);

  // Débounce léger sur les champs texte/numériques, immédiat sur sélecteurs et cases à cocher
  useEffect(() => {
    const textOrPriceChanged =
      filters.query !== debouncedFilters.query ||
      filters.quartier !== debouncedFilters.quartier ||
      filters.minPriceFc !== debouncedFilters.minPriceFc ||
      filters.maxPriceFc !== debouncedFilters.maxPriceFc;

    if (!textOrPriceChanged) {
      setDebouncedFilters(filters);
      return;
    }

    const timer = window.setTimeout(() => {
      setDebouncedFilters(filters);
    }, 250);
    return () => {
      window.clearTimeout(timer);
    };
  }, [
    filters,
    debouncedFilters.query,
    debouncedFilters.quartier,
    debouncedFilters.minPriceFc,
    debouncedFilters.maxPriceFc,
  ]);

  const executeProviderSearch = useCallback(
    async (targetFilters: ProviderSearchFilters, targetPage: number, append: boolean) => {
      const reqId = ++requestIdRef.current;
      const cleanQuery = targetFilters.query.trim().replace(/^#+/, '');
      const normalizedFilters: ProviderSearchFilters = {
        ...targetFilters,
        query: cleanQuery,
      };
      const pagination = {
        page: targetPage,
        pageSize: DEFAULT_SEARCH_PAGE_SIZE,
      };

      let hadCached = false;
      if (!append) {
        const cached = await readCachedProviderSearch(
          normalizedFilters,
          pagination,
          currentUserId,
        );
        if (reqId !== requestIdRef.current) return;
        if (cached && cached.providers.length > 0) {
          hadCached = true;
          setProviders(cached.providers);
          setTotalCount(cached.totalCount);
          setHasMoreProviders(cached.hasMore);
          if (cached.categories.length > 0) {
            setRemoteCategories(cached.categories);
          }
          setIsLoadingProviders(false);
        } else {
          setIsLoadingProviders(true);
        }
      } else {
        setIsLoadingMoreProviders(true);
      }
      setProvidersError(null);

      try {
        const res = await searchProvidersResultWithCache(normalizedFilters, pagination, {
          accountId: currentUserId,
        });
        if (reqId !== requestIdRef.current) return;

        setIsConfigured(res.isConfigured);
        if (res.categories.length > 0) {
          setRemoteCategories(res.categories);
        }

        if (res.error) {
          const safeMsg = normalizeUserFacingError({ message: res.error }, { language }).message;
          if (!append && !hadCached) {
            setProvidersError(safeMsg);
            setProviders([]);
            setTotalCount(0);
            setHasMoreProviders(false);
          } else if (append) {
            setProvidersError(safeMsg);
          }
          return;
        }

        setProviders((prev) => {
          if (!append) return res.providers;
          const seen = new Set(prev.map((p) => p.id));
          const merged = [...prev];
          for (const item of res.providers) {
            if (!seen.has(item.id)) {
              seen.add(item.id);
              merged.push(item);
            }
          }
          return merged;
        });
        setPage(res.page);
        setTotalCount(res.totalCount);
        setHasMoreProviders(res.hasMore);
      } catch {
        if (reqId !== requestIdRef.current) return;
        if (!append && !hadCached) {
          setProvidersError(sCopy.loadProvidersError);
          setProviders([]);
          setTotalCount(0);
          setHasMoreProviders(false);
        }
      } finally {
        if (reqId === requestIdRef.current) {
          setIsLoadingProviders(false);
          setIsLoadingMoreProviders(false);
        }
      }
    },
    [currentUserId, language, sCopy.loadProvidersError],
  );

  const executePublicationSearch = useCallback(
    async (rawQuery: string, offset: number, append: boolean) => {
      const reqId = ++pubRequestIdRef.current;
      const isExplicitHashtag = rawQuery.trim().startsWith('#');
      const feedParams = {
        offset,
        limit: PUBLICATIONS_PAGE_SIZE,
        currentUserId,
        mediaTypes: ['video', 'photo'] as const,
        hashtagFilter: isExplicitHashtag ? rawQuery.trim() : null,
        searchQuery: isExplicitHashtag ? null : rawQuery.trim() || null,
      };

      let hadCached = false;
      if (!append) {
        const cached = await readCachedDiscoverFeed(feedParams);
        if (reqId !== pubRequestIdRef.current) return;
        if (cached && cached.items.length > 0) {
          hadCached = true;
          setPublications(cached.items);
          setHasMorePublications(cached.hasMore);
          setIsLoadingPublications(false);
        } else {
          setIsLoadingPublications(true);
        }
      } else {
        setIsLoadingMorePublications(true);
      }
      setPublicationsError(null);

      try {
        const res = await fetchDiscoverVideoFeedWithCache(feedParams);
        if (reqId !== pubRequestIdRef.current) return;

        if (!res.success || !res.data) {
          if (!append && !hadCached) {
            setPublicationsError(
              res.error
                ? normalizeUserFacingError({ message: res.error }, { language }).message
                : sCopy.loadPublicationsError,
            );
            setPublications([]);
            setHasMorePublications(false);
          }
          return;
        }

        setPublications((prev) => {
          if (!append) return res.data!.items;
          const seen = new Set(prev.map((p) => p.media.id));
          return [...prev, ...res.data!.items.filter((i) => !seen.has(i.media.id))];
        });
        setHasMorePublications(res.data.hasMore);
      } catch {
        if (reqId !== pubRequestIdRef.current) return;
        if (!append && !hadCached) {
          setPublicationsError(sCopy.loadPublicationsError);
          setPublications([]);
          setHasMorePublications(false);
        }
      } finally {
        if (reqId === pubRequestIdRef.current) {
          setIsLoadingPublications(false);
          setIsLoadingMorePublications(false);
        }
      }
    },
    [currentUserId, language, sCopy.loadPublicationsError],
  );

  const executeHashtagSearch = useCallback(
    async (rawQuery: string) => {
      const reqId = ++tagRequestIdRef.current;
      setIsLoadingHashtags(true);
      setHashtagsError(null);
      try {
        const cleaned = normalizeSearchQuery(rawQuery);
        const res = cleaned
          ? await searchHashtags(cleaned, 16)
          : await fetchPopularHashtagsWithCache(16, currentUserId);
        if (reqId !== tagRequestIdRef.current) return;
        if (!res.success) {
          setHashtags([]);
          setHashtagsError(
            res.tableMissing
              ? null
              : res.error
                ? normalizeUserFacingError({ message: res.error }, { language }).message
                : sCopy.loadHashtagsError,
          );
          return;
        }
        setHashtags(res.data);
      } catch {
        if (reqId !== tagRequestIdRef.current) return;
        setHashtags([]);
        setHashtagsError(sCopy.loadHashtagsError);
      } finally {
        if (reqId === tagRequestIdRef.current) {
          setIsLoadingHashtags(false);
        }
      }
    },
    [currentUserId, language, sCopy.loadHashtagsError],
  );

  useEffect(() => {
    void executeProviderSearch(debouncedFilters, 1, false);
  }, [debouncedFilters, executeProviderSearch]);

  useEffect(() => {
    void executePublicationSearch(debouncedFilters.query, 0, false);
  }, [debouncedFilters.query, executePublicationSearch]);

  useEffect(() => {
    void executeHashtagSearch(debouncedFilters.query);
  }, [debouncedFilters.query, executeHashtagSearch]);

  const normalizedQuery = normalizeSearchQuery(filters.query);
  const hasActiveCriteria = Boolean(
    normalizedQuery ||
      filters.categoryId !== 'all' ||
      filters.commune.trim() ||
      filters.quartier.trim() ||
      filters.minPriceFc.trim() ||
      filters.maxPriceFc.trim() ||
      filters.minRating > 0 ||
      filters.verifiedOnly ||
      filters.availableOnly,
  );

  const displayedTotal = totalCount > 0 ? totalCount : providers.length;
  const isInitialLoading =
    activeTab === 'providers'
      ? isLoadingProviders
      : activeTab === 'publications'
        ? isLoadingPublications
        : activeTab === 'hashtags'
          ? isLoadingHashtags
          : isLoadingProviders && isLoadingPublications;

  const tabs: ReadonlyArray<{ id: SearchTabId; label: string }> = [
    { id: 'all', label: sCopy.tabAll },
    { id: 'providers', label: sCopy.tabProviders },
    { id: 'publications', label: sCopy.tabPublications },
    { id: 'hashtags', label: sCopy.tabHashtags },
  ];

  const categorySuggestions = remoteCategories.length > 0
    ? remoteCategories.slice(0, 6)
    : SERVICE_CATEGORIES.slice(0, 6).map((c) => ({ id: c.id, slug: c.id, label: c.label }));

  const handleApplySuggestion = (value: string) => {
    onChangeFilters({ ...filters, query: value });
  };

  const handleSelectHashtag = (tag: string) => {
    onChangeFilters({ ...filters, query: formatHashtagDisplay(tag) });
    setActiveTab('publications');
  };

  const handleRetryAll = () => {
    void executeProviderSearch(debouncedFilters, 1, false);
    void executePublicationSearch(debouncedFilters.query, 0, false);
    void executeHashtagSearch(debouncedFilters.query);
  };

  const showProviders = activeTab === 'all' || activeTab === 'providers';
  const showPublications = activeTab === 'all' || activeTab === 'publications';
  const showHashtags = activeTab === 'all' || activeTab === 'hashtags';

  return (
    <div className="mx-auto w-full max-w-3xl space-y-3.5 pb-6">
      {/* En-tête avec bouton retour vers l'accueil */}
      <header className="flex items-center gap-2.5">
        {onBack ? (
          <button
            type="button"
            onClick={onBack}
            aria-label={sCopy.backHomeAria}
            className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#1E1E1E] text-[#151515] dark:text-[#FFFFFF] transition-colors hover:border-[#FF7A00] hover:text-[#FF7A00] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7A00]"
          >
            <ArrowLeft className="h-5 w-5 rtl:rotate-180" strokeWidth={2.2} aria-hidden="true" />
          </button>
        ) : null}

        <div className="min-w-0 flex-1">
          <h1 className="truncate text-[1.25rem] font-extrabold text-[#151515] dark:text-[#FFFFFF]">
            {sCopy.title}
          </h1>
        </div>

        {!isLoadingProviders && providers.length > 0 && showProviders ? (
          <span className="shrink-0 text-[0.75rem] font-semibold text-[#6E6E6E] dark:text-[#A3A3A3]">
            {displayedTotal} {displayedTotal > 1 ? sCopy.proPlural : sCopy.proSingular}
          </span>
        ) : null}
      </header>

      {/* Barre de recherche principale */}
      <div className="flex min-w-0 items-center gap-2">
        <div className="flex min-h-[44px] min-w-0 flex-1 items-center gap-2.5 rounded-full border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#F6F6F6] dark:bg-[#1E1E1E] pl-3.5 pr-1.5 transition-colors focus-within:border-[#FF7A00] focus-within:bg-[#FFFFFF] dark:focus-within:bg-[#242424]">
          <Search
            className="h-4 w-4 shrink-0 text-[#6E6E6E] dark:text-[#A3A3A3]"
            aria-hidden="true"
          />
          <input
            type="text"
            value={filters.query}
            onChange={(e) => onChangeFilters({ ...filters, query: e.target.value })}
            placeholder={sCopy.placeholder}
            aria-label={sCopy.searchAria}
            className="min-h-[40px] min-w-0 flex-1 bg-transparent text-[0.9375rem] text-[#151515] dark:text-[#FFFFFF] placeholder:text-[#6E6E6E] dark:placeholder:text-[#A3A3A3] focus:outline-none"
          />
          {filters.query.length > 0 ? (
            <button
              type="button"
              onClick={() => onChangeFilters({ ...filters, query: '' })}
              aria-label={sCopy.clearSearch}
              className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#151515] dark:text-[#FFFFFF] hover:bg-[#E5E5E5] dark:hover:bg-[#2E2E2E]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : null}
        </div>

        <button
          type="button"
          onClick={() => setFiltersVisible((prev) => !prev)}
          aria-expanded={filtersVisible}
          aria-label={sCopy.toggleFilters}
          className={`flex h-[44px] w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7A00] ${
            filtersVisible
              ? 'border-[#FF7A00] bg-[#FF7A00] text-[#FFFFFF]'
              : 'border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#1E1E1E] text-[#151515] dark:text-[#FFFFFF] hover:border-[#FF7A00]'
          }`}
        >
          <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {filtersVisible ? (
        <WebSearchFilters
          filters={filters}
          onChangeFilters={onChangeFilters}
          categories={remoteCategories}
        />
      ) : null}

      {/* Suggestions pertinentes lorsque le champ est vide */}
      {!normalizedQuery ? (
        <div className="flex items-center gap-2 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {categorySuggestions.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => handleApplySuggestion(cat.label)}
              className="shrink-0 cursor-pointer rounded-full border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#1E1E1E] px-3 py-1.5 text-[0.75rem] font-semibold text-[#151515] dark:text-[#FFFFFF] transition-colors hover:border-[#FF7A00] hover:text-[#FF7A00]"
            >
              {cat.label}
            </button>
          ))}
          {popularHashtags.slice(0, 4).map((tag) => (
            <button
              key={tag.id}
              type="button"
              onClick={() => handleSelectHashtag(tag.tag)}
              className="shrink-0 cursor-pointer rounded-full bg-[#FFF2E5] dark:bg-[#2A1D12] px-3 py-1.5 text-[0.75rem] font-bold text-[#FF7A00] transition-opacity hover:opacity-85"
            >
              {formatHashtagDisplay(tag.tag)}
            </button>
          ))}
        </div>
      ) : null}

      {/* Onglets soulignés sobres */}
      <div
        role="tablist"
        aria-label={sCopy.tabsAria}
        className="flex items-center justify-between gap-2 overflow-x-auto border-b border-[#E5E5E5] dark:border-[#2E2E2E] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              role="tab"
              type="button"
              aria-selected={isActive}
              onClick={() => setActiveTab(tab.id)}
              className={`relative flex min-h-[40px] shrink-0 cursor-pointer items-center justify-center px-2 text-[0.8125rem] whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#FF7A00] ${
                isActive
                  ? 'font-bold text-[#FF7A00]'
                  : 'font-medium text-[#6E6E6E] dark:text-[#A3A3A3] hover:text-[#151515] dark:hover:text-[#FFFFFF]'
              }`}
            >
              <span>{tab.label}</span>
              {isActive ? (
                <span
                  aria-hidden="true"
                  className="absolute bottom-0 inset-x-2 h-[2px] rounded-full bg-[#FF7A00]"
                />
              ) : null}
            </button>
          );
        })}
      </div>

      <SungaLoadBoundary loading={isInitialLoading} mode="screen">
        <div className="space-y-6">
          {/* Hashtags correspondants */}
          {showHashtags && (hashtags.length > 0 || activeTab === 'hashtags') ? (
            <section aria-label={sCopy.tabHashtags} className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-1.5 text-[0.875rem] font-extrabold text-[#151515] dark:text-[#FFFFFF]">
                  <Hash className="h-4 w-4 text-[#FF7A00]" aria-hidden="true" />
                  <span>{normalizedQuery ? sCopy.matchingHashtags : sCopy.popularHashtags}</span>
                </h2>
              </div>

              {hashtagsError ? (
                <p className="text-[0.8125rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
                  {hashtagsError}
                </p>
              ) : hashtags.length === 0 ? (
                <p className="text-[0.8125rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
                  {sCopy.noHashtags}
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {hashtags.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectHashtag(item.tag)}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#1E1E1E] px-3 py-1.5 text-[0.8125rem] font-semibold text-[#151515] dark:text-[#FFFFFF] transition-colors hover:border-[#FF7A00] hover:text-[#FF7A00]"
                    >
                      <span>{formatHashtagDisplay(item.tag)}</span>
                      {item.usageCount > 0 ? (
                        <span className="text-[0.6875rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
                          {item.usageCount}
                        </span>
                      ) : null}
                    </button>
                  ))}
                </div>
              )}
            </section>
          ) : null}

          {/* Publications Discovery correspondantes */}
          {showPublications && (publications.length > 0 || activeTab === 'publications' || (publicationsError && activeTab === 'all')) ? (
            <section aria-label={sCopy.publicationsTitle} className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="text-[0.875rem] font-extrabold text-[#151515] dark:text-[#FFFFFF]">
                  {sCopy.publicationsTitle}
                </h2>
              </div>

              {publicationsError && publications.length === 0 ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#E5E5E5] dark:border-[#2E2E2E] px-4 py-3 text-[0.8125rem] text-[#151515] dark:text-[#FFFFFF]">
                  <span className="flex items-center gap-2">
                    <AlertCircle className="h-4 w-4 text-[#FF7A00]" aria-hidden="true" />
                    <span>{publicationsError}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => void executePublicationSearch(debouncedFilters.query, 0, false)}
                    className="cursor-pointer font-bold text-[#FF7A00] underline"
                  >
                    {chromeCopy.retryLabel}
                  </button>
                </div>
              ) : publications.length === 0 ? (
                <p className="py-4 text-center text-[0.8125rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
                  {sCopy.noPublications}
                </p>
              ) : (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3">
                    {publications.map((item) => {
                      const isVideo = item.media.mediaType === 'video';
                      return (
                        <button
                          key={item.media.id}
                          type="button"
                          onClick={() =>
                            onOpenDiscoveryMedia?.(
                              item.media.id,
                              filters.query.trim().startsWith('#') ? filters.query.trim() : null,
                            )
                          }
                          className="group relative aspect-[4/5] w-full cursor-pointer overflow-hidden rounded-2xl bg-[#151515] text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7A00]"
                        >
                          {item.media.signedUrl ? (
                            isVideo ? (
                              <video
                                src={item.media.signedUrl}
                                preload="metadata"
                                muted
                                playsInline
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <img
                                src={item.media.signedUrl}
                                alt={item.media.caption || item.provider.displayName}
                                loading="lazy"
                                decoding="async"
                                className="h-full w-full object-cover"
                              />
                            )
                          ) : (
                            <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-[#1E1E1E] px-2 text-center text-[#FFFFFF]/70">
                              <Film className="h-6 w-6 text-[#FF7A00]" aria-hidden="true" />
                              <span className="line-clamp-1 text-[0.6875rem] font-medium">
                                {item.media.caption || (isVideo ? sCopy.videoLabel : sCopy.photoLabel)}
                              </span>
                            </div>
                          )}
                          {isVideo ? (
                            <span
                              aria-hidden="true"
                              className="pointer-events-none absolute top-2 right-2 flex h-6 w-6 items-center justify-center rounded-full bg-[#151515]/65 text-[#FFFFFF]"
                            >
                              <Play className="ml-0.5 h-3 w-3 fill-[#FFFFFF]" />
                            </span>
                          ) : null}
                          <div
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-[#151515]/85 to-transparent"
                          />
                          <div className="pointer-events-none absolute inset-x-0 bottom-0 p-2">
                            <p className="truncate text-[0.75rem] font-bold text-[#FFFFFF]">
                              {item.provider.displayName}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {hasMorePublications ? (
                    <div className="flex justify-center pt-1">
                      <button
                        type="button"
                        disabled={isLoadingMorePublications}
                        onClick={() =>
                          void executePublicationSearch(
                            debouncedFilters.query,
                            publications.length,
                            true,
                          )
                        }
                        className="inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-2 rounded-full border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#1E1E1E] px-5 text-[0.8125rem] font-bold text-[#151515] dark:text-[#FFFFFF] hover:border-[#FF7A00] hover:text-[#FF7A00] disabled:opacity-60"
                      >
                        {isLoadingMorePublications ? (
                          <SungaLoader variant="button" />
                        ) : (
                          <span>{sCopy.loadMore}</span>
                        )}
                      </button>
                    </div>
                  ) : null}
                </div>
              )}
            </section>
          ) : null}

          {/* Prestataires */}
          {showProviders ? (
            <section aria-label={sCopy.providersTitle} className="space-y-2.5">
              {activeTab === 'all' && providers.length > 0 ? (
                <h2 className="text-[0.875rem] font-extrabold text-[#151515] dark:text-[#FFFFFF]">
                  {sCopy.providersTitle}
                </h2>
              ) : null}

              {providersError && providers.length === 0 ? (
                <div className="flex flex-col items-center justify-center px-4 py-10 text-center">
                  <AlertCircle className="h-6 w-6 text-[#FF7A00]" aria-hidden="true" />
                  <p className="mt-2 text-[0.9375rem] font-semibold text-[#151515] dark:text-[#FFFFFF]">
                    {providersError}
                  </p>
                  <button
                    type="button"
                    onClick={handleRetryAll}
                    className="mt-3 inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-full bg-[#FF7A00] px-4 py-2 text-[0.8125rem] font-bold text-[#FFFFFF] hover:bg-[#E56D00]"
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{chromeCopy.retryLabel}</span>
                  </button>
                </div>
              ) : providers.length === 0 ? (
                activeTab === 'all' && (publications.length > 0 || hashtags.length > 0) ? null : hasActiveCriteria ? (
                  <div className="flex flex-col items-center justify-center px-4 py-12 text-center">
                    <Search
                      className="h-6 w-6 text-[#6E6E6E] dark:text-[#A3A3A3]"
                      aria-hidden="true"
                    />
                    <p className="mt-2.5 text-[0.9375rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
                      {sCopy.noResultsTitle}
                    </p>
                    <p className="mt-1 text-[0.8125rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
                      {sCopy.noResultsHint}
                    </p>
                    <button
                      type="button"
                      onClick={() => onChangeFilters(INITIAL_SEARCH_FILTERS)}
                      className="mt-3.5 inline-flex min-h-[40px] cursor-pointer items-center justify-center rounded-full bg-[#FF7A00] px-4 py-2 text-[0.8125rem] font-bold text-[#FFFFFF] hover:bg-[#E56D00]"
                    >
                      {sCopy.clearSearch}
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center px-4 py-12 text-center">
                    <Compass className="h-6 w-6 text-[#FF7A00]" aria-hidden="true" />
                    <p className="mt-2.5 text-[0.9375rem] font-semibold text-[#151515] dark:text-[#FFFFFF]">
                      {sCopy.directoryTitle}
                    </p>
                    <p className="mt-1 max-w-xs text-[0.8125rem] leading-5 text-[#6E6E6E] dark:text-[#A3A3A3]">
                      {!isConfigured
                        ? sCopy.remoteNotConnected
                        : sCopy.noProvidersAvailable}
                    </p>
                  </div>
                )
              ) : (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
                    {providers.map((provider) => (
                      <WebProviderCard
                        key={provider.id}
                        provider={provider}
                        onViewProfile={onSelectProvider}
                      />
                    ))}
                  </div>

                  {hasMoreProviders ? (
                    <div className="flex flex-col items-center gap-2 pt-1">
                      <button
                        type="button"
                        disabled={isLoadingMoreProviders}
                        onClick={() =>
                          void executeProviderSearch(debouncedFilters, page + 1, true)
                        }
                        className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-full border border-[#151515] bg-[#151515] px-5 py-2 text-[0.875rem] font-bold text-[#FFFFFF] transition-colors hover:bg-[#2E2E2E] disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {isLoadingMoreProviders ? (
                          <SungaLoader variant="button" />
                        ) : (
                          <span>{sCopy.loadMore}</span>
                        )}
                      </button>
                      <span className="text-[0.75rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
                        {sCopy.shownCountTpl
                          .replace('{shown}', String(providers.length))
                          .replace('{total}', String(displayedTotal))}
                      </span>
                    </div>
                  ) : null}
                </div>
              )}
            </section>
          ) : null}
        </div>
      </SungaLoadBoundary>
    </div>
  );
};
