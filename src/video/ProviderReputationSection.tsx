import React, { useEffect, useState } from 'react';
import { Award, CheckCircle2, Star } from 'lucide-react';
import { fetchProviderReputation } from './videoMediaService';
import { ProviderReputationRecord } from './videoTypes';
import { getReputationTier } from './videoValidation';
import { SungaLoader } from '../components/SungaLoader';

export interface ProviderReputationSectionProps {
  providerId: string;
  /** Rang éventuel s'il est connu depuis le classement. */
  rank?: number | null;
  /** Statut de vérification réel (affiché séparément de la réputation). */
  isVerified?: boolean;
}

export const ProviderReputationSection: React.FC<
  ProviderReputationSectionProps
> = ({ providerId, rank = null, isVerified = false }) => {
  const [reputation, setReputation] = useState<ProviderReputationRecord | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    setError(null);
    void fetchProviderReputation(providerId).then((res) => {
      if (!active) return;
      if (!res.success) {
        setError(res.error || 'Réputation indisponible.');
      } else {
        setReputation(res.data ?? null);
      }
      setIsLoading(false);
    });
    return () => {
      active = false;
    };
  }, [providerId]);

  if (isLoading) {
    return (
      <div className="flex items-center gap-2 py-3 text-[0.8125rem] text-[#666664]">
        <SungaLoader variant="inline" />
        <span>Chargement de la réputation…</span>
      </div>
    );
  }

  if (error) {
    return (
      <p className="rounded-xl border border-[#EAEAE8] dark:border-[#282826] px-3.5 py-2.5 text-[0.8125rem] text-[#666664] dark:text-[#A3A3A0]">
        {error}
      </p>
    );
  }

  const score = reputation?.reputationScore ?? 0;
  const ratingAverage = reputation?.ratingAverage ?? 0;
  const ratingCount = reputation?.ratingCount ?? 0;
  const completedMissions = reputation?.completedMissionsCount ?? 0;
  const tier = getReputationTier({
    reputationScore: score,
    ratingCount,
    completedMissionsCount: completedMissions,
  });

  return (
    <section
      aria-label="Réputation professionnelle"
      className="rounded-2xl border border-[#EAEAE8] dark:border-[#282826] bg-[#FAF9F7] dark:bg-[#1C1C1A] p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#EAEAE8] dark:border-[#282826]">
        <div className="flex items-center gap-2">
          <Award className="h-4 w-4 text-[#FF7A00]" aria-hidden="true" />
          <h3 className="text-[0.9375rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
            Réputation SUNGA
          </h3>
        </div>
        <div className="flex items-center gap-2 text-[0.75rem] font-semibold text-[#666664] dark:text-[#A3A3A0]">
          <span className="text-[#151515] dark:text-[#FFFFFF]">{tier.label}</span>
          {rank !== null ? (
            <>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">#{rank}</span>
            </>
          ) : null}
          {isVerified ? (
            <>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 text-[#0F5132] dark:text-[#7CE0A0]">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                Vérifié
              </span>
            </>
          ) : null}
        </div>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4 tabular-nums">
        <div>
          <p className="text-[0.72rem] text-[#666664] dark:text-[#A3A3A0]">Note moyenne</p>
          <p className="mt-0.5 flex items-center gap-1 text-[1rem] font-bold">
            <Star className="h-3.5 w-3.5 fill-[#FF7A00] text-[#FF7A00]" aria-hidden="true" />
            <span>{ratingCount > 0 ? ratingAverage.toFixed(1) : '—'}</span>
          </p>
        </div>

        <div>
          <p className="text-[0.72rem] text-[#666664] dark:text-[#A3A3A0]">Évaluations</p>
          <p className="mt-0.5 text-[1rem] font-bold">{ratingCount}</p>
        </div>

        <div>
          <p className="text-[0.72rem] text-[#666664] dark:text-[#A3A3A0]">Missions terminées</p>
          <p className="mt-0.5 text-[1rem] font-bold">{completedMissions}</p>
        </div>

        <div>
          <p className="text-[0.72rem] text-[#666664] dark:text-[#A3A3A0]">Score</p>
          <p className="mt-0.5 text-[1rem] font-bold text-[#FF7A00]">
            {score.toFixed(1)}
          </p>
        </div>
      </div>

      <p className="mt-2.5 text-[0.75rem] text-[#666664] dark:text-[#A3A3A0]">
        {tier.description} Calculée uniquement à partir des missions terminées et des avis vérifiés (indépendante des vues et des J&apos;aime).
      </p>
    </section>
  );
};
