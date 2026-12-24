import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Award,
  CheckCircle2,
  MapPin,
  RefreshCw,
  Star,
} from 'lucide-react';
import { fetchTopRatedProvidersLeaderboard } from './videoMediaService';
import { ReputationLeaderboardEntry } from './videoTypes';
import {
  DEFAULT_LEADERBOARD_PAGE_SIZE,
  getReputationTier,
} from './videoValidation';
import { KINSHASA_COMMUNES } from '../data/kinshasaCommunes';
import { SungaLoader } from '../components/SungaLoader';

export interface TopRatedProvidersScreenProps {
  onBack?: () => void;
  onSelectProvider: (providerId: string) => void;
}

export const TopRatedProvidersScreen: React.FC<
  TopRatedProvidersScreenProps
> = ({ onBack, onSelectProvider }) => {
  const [entries, setEntries] = useState<ReputationLeaderboardEntry[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [communeFilter, setCommuneFilter] = useState('');
  const [professionQuery, setProfessionQuery] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadLeaderboard = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    const res = await fetchTopRatedProvidersLeaderboard({
      commune: communeFilter || undefined,
      professionQuery: professionQuery || undefined,
      offset: 0,
      limit: DEFAULT_LEADERBOARD_PAGE_SIZE,
    });
    if (!res.success || !res.data) {
      setError(res.error || 'Impossible de charger le classement.');
      setEntries([]);
      setHasMore(false);
    } else {
      setEntries(res.data.entries);
      setHasMore(res.data.hasMore);
    }
    setIsLoading(false);
  }, [communeFilter, professionQuery]);

  useEffect(() => {
    void loadLeaderboard();
  }, [loadLeaderboard]);

  const handleLoadMore = async () => {
    if (isLoadingMore || !hasMore) return;
    setIsLoadingMore(true);
    const res = await fetchTopRatedProvidersLeaderboard({
      commune: communeFilter || undefined,
      professionQuery: professionQuery || undefined,
      offset: entries.length,
      limit: DEFAULT_LEADERBOARD_PAGE_SIZE,
    });
    if (res.success && res.data) {
      setEntries((prev) => {
        const seen = new Set(prev.map((e) => e.reputation.providerId));
        return [
          ...prev,
          ...res.data!.entries.filter(
            (e) => !seen.has(e.reputation.providerId),
          ),
        ];
      });
      setHasMore(res.data.hasMore);
    }
    setIsLoadingMore(false);
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5 pb-8">
      <header className="flex items-center gap-3 border-b border-[#EAEAE8] dark:border-[#282826] pb-3.5">
        {onBack ? (
          <button
            type="button"
            onClick={onBack}
            aria-label="Retour"
            className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#EAEAE8] dark:border-[#282826] hover:border-[#FF7A00]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          </button>
        ) : null}
        <div>
          <h1 className="text-[1.2rem] font-extrabold tracking-[-0.02em]">
            LES PRESTATAIRES LES MIEUX NOTÉS
          </h1>
          <p className="text-[0.8125rem] text-[#666664] dark:text-[#A3A3A0]">
            Classement basé sur le score de réputation, le nombre d’avis et les missions terminées.
          </p>
        </div>
      </header>

      {/* Filtres Profession & Commune */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <input
          type="search"
          value={professionQuery}
          onChange={(e) => setProfessionQuery(e.target.value)}
          placeholder="Filtrer par métier ou nom…"
          aria-label="Filtrer par profession ou nom"
          className="min-h-[44px] w-full rounded-xl border border-[#EAEAE8] dark:border-[#2E2E2B] bg-[#FFFFFF] dark:bg-[#1C1C1A] px-3.5 text-[0.875rem] focus:border-[#FF7A00] focus:outline-none"
        />
        <select
          value={communeFilter}
          onChange={(e) => setCommuneFilter(e.target.value)}
          aria-label="Filtrer par commune"
          className="min-h-[44px] w-full rounded-xl border border-[#EAEAE8] dark:border-[#2E2E2B] bg-[#FFFFFF] dark:bg-[#1C1C1A] px-3.5 text-[0.875rem] focus:border-[#FF7A00] focus:outline-none"
        >
          <option value="">Toutes les communes</option>
          {KINSHASA_COMMUNES.map((c) => (
            <option key={c.id} value={c.name}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      {isLoading ? (
        <div className="py-16">
          <SungaLoader variant="screen" />
        </div>
      ) : error ? (
        <div className="rounded-3xl border border-[#EAEAE8] dark:border-[#282826] p-8 text-center">
          <AlertCircle className="mx-auto h-8 w-8 text-[#FF7A00]" aria-hidden="true" />
          <p className="mt-3 text-[0.9375rem] font-bold">{error}</p>
          <button
            type="button"
            onClick={() => void loadLeaderboard()}
            className="mt-4 inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-full bg-[#FF7A00] px-5 text-[0.875rem] font-bold text-[#151515]"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>Réessayer</span>
          </button>
        </div>
      ) : entries.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-[#DADAD6] dark:border-[#2E2E2B] px-6 py-14 text-center">
          <Award className="mx-auto h-9 w-9 text-[#FF7A00]" aria-hidden="true" />
          <p className="mt-3 text-[0.95rem] font-bold">
            Aucun prestataire classé pour ces critères
          </p>
          <p className="mt-1 text-[0.8125rem] text-[#666664] dark:text-[#A3A3A0]">
            Modifiez la commune ou la recherche pour explorer d’autres profils.
          </p>
        </div>
      ) : (
        <>
          <ol className="divide-y divide-[#EAEAE8] dark:divide-[#282826] rounded-3xl border border-[#EAEAE8] dark:border-[#282826] bg-[#FFFFFF] dark:bg-[#1A1A19] overflow-hidden">
            {entries.map((entry) => {
              const tier = getReputationTier({
                reputationScore: entry.reputation.reputationScore,
                ratingCount: entry.reputation.ratingCount,
                completedMissionsCount: entry.reputation.completedMissionsCount,
              });
              const initials = entry.displayName
                .split(' ')
                .slice(0, 2)
                .map((p) => p[0] ?? '')
                .join('')
                .toUpperCase() || 'S';

              return (
                <li key={entry.reputation.providerId}>
                  <button
                    type="button"
                    onClick={() => onSelectProvider(entry.reputation.providerId)}
                    className="flex w-full cursor-pointer items-center gap-3.5 px-4 py-4 text-left transition-colors hover:bg-[#FAF9F7] dark:hover:bg-[#222220]"
                  >
                    <span className="w-7 shrink-0 text-center text-[0.9375rem] font-extrabold text-[#FF7A00] tabular-nums">
                      #{entry.rank}
                    </span>

                    {entry.avatarUrl ? (
                      <img
                        src={entry.avatarUrl}
                        alt={entry.displayName}
                        referrerPolicy="no-referrer"
                        className="h-12 w-12 shrink-0 rounded-full object-cover"
                      />
                    ) : (
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#151515] text-[0.875rem] font-bold text-[#FFFFFF]">
                        {initials}
                      </div>
                    )}

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-[0.95rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
                          {entry.displayName}
                        </span>
                        {entry.isVerified ? (
                          <CheckCircle2
                            className="h-4 w-4 shrink-0 text-[#0F5132] dark:text-[#7CE0A0]"
                            aria-label="Identité vérifiée"
                          />
                        ) : null}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[0.75rem] text-[#666664] dark:text-[#A3A3A0]">
                        <span className="inline-flex items-center gap-0.5">
                          <MapPin className="h-3 w-3 text-[#FF7A00]" aria-hidden="true" />
                          {entry.commune}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{tier.label}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">
                          {entry.reputation.completedMissionsCount} missions
                        </span>
                      </div>
                    </div>

                    <div className="shrink-0 text-right tabular-nums">
                      <p className="text-[1rem] font-extrabold text-[#151515] dark:text-[#FFFFFF]">
                        {entry.reputation.reputationScore.toFixed(1)}
                      </p>
                      <p className="flex items-center justify-end gap-1 text-[0.75rem] text-[#666664] dark:text-[#A3A3A0]">
                        <Star className="h-3 w-3 fill-[#FF7A00] text-[#FF7A00]" aria-hidden="true" />
                        <span>
                          {entry.reputation.ratingCount > 0
                            ? `${entry.reputation.ratingAverage.toFixed(1)} (${entry.reputation.ratingCount})`
                            : '—'}
                        </span>
                      </p>
                    </div>
                  </button>
                </li>
              );
            })}
          </ol>

          {hasMore ? (
            <div className="flex justify-center">
              <button
                type="button"
                disabled={isLoadingMore}
                onClick={() => void handleLoadMore()}
                className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-full border border-[#EAEAE8] dark:border-[#2E2E2B] px-5 text-[0.875rem] font-semibold hover:border-[#FF7A00]"
              >
                {isLoadingMore ? <SungaLoader variant="inline" /> : null}
                <span>Afficher plus</span>
              </button>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
};
