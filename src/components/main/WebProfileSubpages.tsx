import React, { useState } from 'react';
import {
  ArrowLeft,
  ChevronRight,
  Heart,
  MapPin,
  Pencil,
  Plus,
  ShieldCheck,
  Sparkles,
  Star,
} from 'lucide-react';
import { DemoProvider, UserProfileState } from '../../data/sungaMockData';
import { MissionRecord } from '../../missions/missionTypes';
import {
  getClientHistoryMissions,
  getFavoriteProviders,
  LocalClientReview,
  maskPhoneNumber,
} from '../../utils/sungaLogic';
import { S1Badge } from '../S1Badge';
import { VerifiedBlueBadge } from '../VerifiedBlueBadge';
import { WebProviderImage } from '../media/WebProviderMedia';
import { ProviderPublicProfileView } from '../profile/ProviderPublicProfileView';
import { S1ScreenId } from './S1CenterComponents';

export type ProfileSubPageId =
  | 'qr_code'
  | 'qr_scanner'
  | 'personal_info'
  | 'pro_profile'
  | 'favorites'
  | 'reviews'
  | 'history'
  | 'payments'
  | 'verification'
  | 'activity'
  | 'services';

const SubPageHeader: React.FC<{
  title: string;
  onBack: () => void;
  actionLabel?: string;
  onAction?: () => void;
}> = ({ title, onBack, actionLabel, onAction }) => (
  <div className="flex items-center justify-between gap-2 border-b border-[#E5E5E5] dark:border-[#2E2E2E] pb-3">
    <div className="flex min-w-0 items-center gap-2.5">
      <button
        type="button"
        onClick={onBack}
        aria-label="Retour au profil"
        className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[#F6F6F6] dark:bg-[#242424] text-[#151515] dark:text-[#FFFFFF] transition-colors hover:bg-[#EBEBEB] dark:hover:bg-[#2E2E2E]"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
      </button>
      <h1 className="truncate text-[1.125rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
        {title}
      </h1>
    </div>

    {actionLabel && onAction ? (
      <button
        type="button"
        onClick={onAction}
        className="inline-flex min-h-[36px] shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#1E1E1E] px-3 py-1.5 text-[0.8125rem] font-semibold text-[#151515] dark:text-[#FFFFFF] transition-colors hover:border-[#FF7A00] hover:text-[#FF7A00]"
      >
        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
        <span>{actionLabel}</span>
      </button>
    ) : null}
  </div>
);

const DetailRow: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div className="py-3">
    <dt className="text-[0.75rem] font-medium text-[#6E6E6E] dark:text-[#A3A3A3]">
      {label}
    </dt>
    <dd className="mt-0.5 text-[0.9375rem] font-medium text-[#151515] dark:text-[#FFFFFF]">
      {value}
    </dd>
  </div>
);

export const PersonalInfoSubPage: React.FC<{
  profile: UserProfileState;
  onBack: () => void;
  onEdit: () => void;
}> = ({ profile, onBack, onEdit }) => {
  const fullName = [profile.firstName, profile.middleName, profile.lastName]
    .filter((p) => p.trim().length > 0)
    .join(' ');
  const location =
    [profile.commune, profile.quartier].filter(Boolean).join(' · ') || 'Non renseigné';

  return (
    <div className="space-y-4">
      <SubPageHeader
        title="Informations personnelles"
        onBack={onBack}
        actionLabel="Modifier"
        onAction={onEdit}
      />

      <dl className="divide-y divide-[#E5E5E5]/85 dark:divide-[#2E2E2E]">
        <DetailRow label="Nom complet" value={fullName || 'Non renseigné'} />
        <DetailRow label="Adresse e-mail" value={profile.email || 'Non connectée'} />
        <DetailRow
          label="Téléphone"
          value={maskPhoneNumber(profile.dialCode, profile.phoneDigits)}
        />
        <DetailRow label="Commune & Quartier" value={location} />
        <DetailRow
          label="Langue"
          value={(profile.preferredLanguage || 'fr').toUpperCase()}
        />
        <DetailRow label="Membre depuis" value={profile.joinedDemoDate || '—'} />
      </dl>
    </div>
  );
};

export const ProProfileSubPage: React.FC<{
  profile: UserProfileState;
  onBack: () => void;
  onEdit: () => void;
  onOpenVerification: () => void;
  onOpenServices: () => void;
  onOpenRealisations?: () => void;
  onProfileChanged?: () => void;
}> = ({
  profile,
  onBack,
  onEdit,
  onOpenVerification,
  onOpenServices,
  onOpenRealisations,
  onProfileChanged,
}) => {
  const details = profile.providerDetails;
  const isVerified =
    Boolean(details.isVerifiedDemo) &&
    details.verificationBadgeStatus !== 'unverified';
  const parsedYears = (() => {
    const match = /\d+/.exec(details.yearsExperience || '');
    return match ? Number.parseInt(match[0], 10) : null;
  })();

  return (
    <div className="space-y-5">
      <SubPageHeader
        title="Profil professionnel"
        onBack={onBack}
      />

      <ProviderPublicProfileView
        mode="owner"
        providerId={profile.authUserId}
        viewerUserId={profile.authUserId}
        seedProfile={{
          providerId: profile.authUserId || '',
          displayName:
            details.displayName ||
            [profile.firstName, profile.lastName].filter(Boolean).join(' '),
          commune: profile.commune,
          neighborhood: profile.quartier,
          avatarPath: profile.avatarPath,
          avatarUrl: profile.avatarPublicUrl,
          bio: details.description,
          yearsExperience: parsedYears,
          isVerified,
          verificationBadgeStatus: details.verificationBadgeStatus,
          minPrice: details.minPrice ?? null,
          maxPrice: details.maxPrice ?? null,
          currency: details.currency === 'USD' ? 'USD' : 'CDF',
        }}
        onOpenRealisationsUpload={onOpenRealisations}
        onOpenServicesManager={onOpenServices}
        onEditOwnFallback={onEdit}
        onOwnProfileChanged={onProfileChanged}
      />

      <div className="divide-y divide-[#E5E5E5]/85 dark:divide-[#2E2E2E] border-t border-[#E5E5E5] dark:border-[#2E2E2E]">
        <button
          type="button"
          onClick={onOpenVerification}
          className="flex min-h-[54px] w-full cursor-pointer items-center justify-between gap-3 py-3 text-left transition-colors hover:bg-[#F6F6F6]/70 dark:hover:bg-[#1E1E1E]"
        >
          <div className="min-w-0">
            <p className="text-[0.9375rem] font-semibold text-[#151515] dark:text-[#FFFFFF]">
              Vérification professionnelle
            </p>
            <div className="mt-0.5 flex items-center gap-2">
              {isVerified ? (
                <VerifiedBlueBadge size="sm" />
              ) : (
                <span className="text-[0.8125rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
                  Statut standard — dossier non validé
                </span>
              )}
            </div>
          </div>
          <ChevronRight className="h-4 w-4 shrink-0 text-[#6E6E6E]" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={onOpenServices}
          className="flex min-h-[54px] w-full cursor-pointer items-center justify-between gap-3 py-3 text-left transition-colors hover:bg-[#F6F6F6]/70 dark:hover:bg-[#1E1E1E]"
        >
          <div className="min-w-0">
            <p className="text-[0.9375rem] font-semibold text-[#151515] dark:text-[#FFFFFF]">
              Gérer mes prestations
            </p>
            <p className="mt-0.5 truncate text-[0.8125rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
              Catalogue, tarifs et zones d’intervention
            </p>
          </div>
          <ChevronRight className="h-4 w-4 shrink-0 text-[#6E6E6E]" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
};

export const ClientFavoritesSubPage: React.FC<{
  providers: readonly DemoProvider[];
  favoriteIds: readonly string[];
  onBack: () => void;
  onRemoveFavorite: (providerId: string) => void;
  onSelectProvider?: (provider: DemoProvider) => void;
  onExploreSearch?: () => void;
}> = ({
  providers,
  favoriteIds,
  onBack,
  onRemoveFavorite,
  onSelectProvider,
  onExploreSearch,
}) => {
  const favorites = getFavoriteProviders(providers, favoriteIds);

  return (
    <div className="space-y-4">
      <SubPageHeader title="Favoris" onBack={onBack} />

      {favorites.length === 0 ? (
        <div className="flex flex-col items-center px-4 py-12 text-center">
          <Heart className="mb-2.5 h-6 w-6 text-[#6E6E6E] dark:text-[#A3A3A3]" aria-hidden="true" />
          <p className="text-[0.9375rem] font-semibold text-[#151515] dark:text-[#FFFFFF]">
            Aucun prestataire favori
          </p>
          <p className="mt-1 max-w-xs text-[0.8125rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
            Ajoutez vos prestataires préférés depuis leur fiche pour les retrouver ici rapidement.
          </p>
          {onExploreSearch ? (
            <button
              type="button"
              onClick={onExploreSearch}
              className="mt-4 inline-flex min-h-[36px] cursor-pointer items-center rounded-full bg-[#FF7A00] px-4 py-1.5 text-[0.8125rem] font-bold text-[#FFFFFF] hover:bg-[#E86E00]"
            >
              Explorer les prestataires
            </button>
          ) : null}
        </div>
      ) : (
        <div className="divide-y divide-[#E5E5E5]/85 dark:divide-[#2E2E2E]">
          {favorites.map((prov) => (
            <div key={prov.id} className="flex items-center justify-between gap-3 py-3">
              <button
                type="button"
                onClick={() => onSelectProvider?.(prov)}
                className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-left"
              >
                <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#151515] text-[0.875rem] font-bold text-[#FFFFFF]">
                  {prov.initials}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[0.9375rem] font-semibold text-[#151515] dark:text-[#FFFFFF]">
                    {prov.fullName}
                  </p>
                  <p className="truncate text-[0.8125rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
                    {prov.profession} · {prov.commune}
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => onRemoveFavorite(prov.id)}
                aria-label={`Retirer ${prov.fullName} des favoris`}
                className="shrink-0 cursor-pointer rounded-full px-3 py-1.5 text-[0.75rem] font-semibold text-[#6E6E6E] dark:text-[#A3A3A3] hover:bg-[#F6F6F6] dark:hover:bg-[#242424] hover:text-[#151515] dark:hover:text-[#FFFFFF]"
              >
                Retirer
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export const ClientReviewsSubPage: React.FC<{
  reviews: readonly LocalClientReview[];
  missions: readonly MissionRecord[];
  onBack: () => void;
  onAddReview: (input: {
    missionId: string;
    providerId: string;
    providerName: string;
    providerProfession: string;
    rating: number;
    comment: string;
  }) => { error?: string };
}> = ({ reviews, missions, onBack, onAddReview }) => {
  const completedUnreviewed = missions.filter(
    (m) =>
      m.stage === 'completed' && !reviews.some((rev) => rev.missionId === m.id),
  );
  const [selectedMissionId, setSelectedMissionId] = useState(
    completedUnreviewed[0]?.id ?? '',
  );
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const target = completedUnreviewed.find((m) => m.id === selectedMissionId);
    if (!target) return;
    const res = onAddReview({
      missionId: target.id,
      providerId: target.providerId,
      providerName: target.provider.fullName,
      providerProfession: target.provider.profession ?? 'Prestataire',
      rating,
      comment,
    });
    if (res.error) {
      setError(res.error);
      return;
    }
    setError(null);
    setComment('');
  };

  return (
    <div className="space-y-5">
      <SubPageHeader title="Avis" onBack={onBack} />

      {completedUnreviewed.length > 0 ? (
        <form
          onSubmit={handleSubmit}
          className="space-y-3 border-b border-[#E5E5E5] dark:border-[#2E2E2E] pb-5"
        >
          <p className="text-[0.875rem] font-semibold text-[#151515] dark:text-[#FFFFFF]">
            Évaluer une mission terminée
          </p>
          <select
            aria-label="Mission à évaluer"
            value={selectedMissionId}
            onChange={(e) => setSelectedMissionId(e.target.value)}
            className="min-h-[40px] w-full rounded-xl border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#1E1E1E] px-3 text-[0.875rem] text-[#151515] dark:text-[#FFFFFF]"
          >
            {completedUnreviewed.map((m) => (
              <option key={m.id} value={m.id}>
                {m.provider.fullName} — {m.title}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1.5" role="group" aria-label="Note">
            {[1, 2, 3, 4, 5].map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => setRating(value)}
                aria-label={`${value} étoile${value > 1 ? 's' : ''}`}
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full hover:bg-[#F6F6F6] dark:hover:bg-[#242424]"
              >
                <Star
                  className={`h-5 w-5 ${
                    value <= rating
                      ? 'fill-[#FF7A00] text-[#FF7A00]'
                      : 'text-[#C4C4C4] dark:text-[#555555]'
                  }`}
                />
              </button>
            ))}
          </div>

          <textarea
            rows={2}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Partagez votre retour sur l'intervention..."
            className="w-full rounded-xl border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#1E1E1E] p-3 text-[0.875rem] text-[#151515] dark:text-[#FFFFFF] focus:border-[#FF7A00] focus:outline-none"
          />

          {error ? (
            <p className="text-[0.8125rem] font-medium text-[#C62828]">{error}</p>
          ) : null}

          <button
            type="submit"
            className="inline-flex min-h-[38px] cursor-pointer items-center rounded-full bg-[#FF7A00] px-4 py-1.5 text-[0.8125rem] font-bold text-[#FFFFFF] hover:bg-[#E86E00]"
          >
            Publier mon avis
          </button>
        </form>
      ) : null}

      {reviews.length === 0 ? (
        <div className="flex flex-col items-center px-4 py-10 text-center">
          <Star className="mb-2.5 h-6 w-6 text-[#6E6E6E] dark:text-[#A3A3A3]" aria-hidden="true" />
          <p className="text-[0.9375rem] font-semibold text-[#151515] dark:text-[#FFFFFF]">
            Aucun avis publié
          </p>
          <p className="mt-1 max-w-xs text-[0.8125rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
            Vos avis apparaîtront ici après évaluation de vos missions terminées.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-[#E5E5E5]/85 dark:divide-[#2E2E2E]">
          {reviews.map((rev) => (
            <div key={rev.id} className="py-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[0.9375rem] font-semibold text-[#151515] dark:text-[#FFFFFF]">
                  {rev.providerName}
                </p>
                <span className="text-[0.75rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
                  {rev.createdAtLabel}
                </span>
              </div>
              <p className="text-[0.75rem] font-medium text-[#FF7A00]">
                {rev.rating}/5 · {rev.providerProfession}
              </p>
              <p className="mt-1 text-[0.875rem] text-[#4A4A4A] dark:text-[#D4D4D4]">
                {rev.comment}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export const ClientHistorySubPage: React.FC<{
  missions: readonly MissionRecord[];
  onBack: () => void;
  onOpenMissionDetail?: (missionId: string) => void;
}> = ({ missions, onBack, onOpenMissionDetail }) => {
  const history = getClientHistoryMissions(missions);

  const stageLabel: Record<string, string> = {
    completed: 'Terminée',
    work_declared_completed: 'À confirmer',
    cancelled: 'Annulée',
    disputed: 'Litige',
  };

  return (
    <div className="space-y-4">
      <SubPageHeader title="Historique utile" onBack={onBack} />

      {history.length === 0 ? (
        <div className="flex flex-col items-center px-4 py-12 text-center">
          <p className="text-[0.9375rem] font-semibold text-[#151515] dark:text-[#FFFFFF]">
            Aucun historique disponible
          </p>
          <p className="mt-1 max-w-xs text-[0.8125rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
            Vos interventions terminées ou clôturées apparaîtront ici.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-[#E5E5E5]/85 dark:divide-[#2E2E2E]">
          {history.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => onOpenMissionDetail?.(m.id)}
              className="flex w-full cursor-pointer items-center justify-between gap-3 py-3 text-left transition-colors hover:bg-[#F6F6F6]/70 dark:hover:bg-[#1E1E1E]"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate text-[0.9375rem] font-semibold text-[#151515] dark:text-[#FFFFFF]">
                  {m.title}
                </p>
                <p className="mt-0.5 truncate text-[0.8125rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
                  {m.provider.fullName} · {stageLabel[m.stage] ?? m.stage}
                </p>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-[#6E6E6E]" aria-hidden="true" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

export const ClientPaymentsSubPage: React.FC<{
  missions: readonly MissionRecord[];
  onBack: () => void;
  onOpenMissionDetail?: (missionId: string) => void;
}> = ({ missions, onBack, onOpenMissionDetail }) => {
  const paymentItems = missions
    .filter((m) => typeof m.agreedAmount === 'number' && m.agreedAmount > 0)
    .slice()
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

  return (
    <div className="space-y-4">
      <SubPageHeader title="Paiements" onBack={onBack} />

      {paymentItems.length === 0 ? (
        <div className="flex flex-col items-center px-4 py-12 text-center">
          <p className="text-[0.9375rem] font-semibold text-[#151515] dark:text-[#FFFFFF]">
            Aucun paiement enregistré
          </p>
          <p className="mt-1 max-w-xs text-[0.8125rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
            Les montants convenus sur vos missions apparaîtront ici pour votre suivi.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-[#E5E5E5]/85 dark:divide-[#2E2E2E]">
          {paymentItems.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => onOpenMissionDetail?.(m.id)}
              className="flex w-full cursor-pointer items-center justify-between gap-3 py-3 text-left transition-colors hover:bg-[#F6F6F6]/70 dark:hover:bg-[#1E1E1E]"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate text-[0.9375rem] font-semibold text-[#151515] dark:text-[#FFFFFF]">
                  {m.title}
                </p>
                <p className="mt-0.5 truncate text-[0.8125rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
                  {m.provider.fullName || 'Prestataire SUNGA'} · {m.reference}
                </p>
              </div>
              <span className="shrink-0 text-[0.875rem] font-bold text-[#FF7A00]">
                {m.agreedAmount?.toLocaleString('fr-FR')} {m.agreedCurrency ?? 'FC'}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

export const ProviderVerificationSubPage: React.FC<{
  profile: UserProfileState;
  onBack: () => void;
  onOpenS1Screen: (screen: S1ScreenId) => void;
}> = ({ profile, onBack, onOpenS1Screen }) => {
  const details = profile.providerDetails;
  const badgeStatus = String(details.verificationBadgeStatus ?? 'unverified')
    .trim()
    .toLowerCase();
  const isVerified = badgeStatus === 'verified';
  const isPending = badgeStatus === 'pending' || badgeStatus === 'pending_review';
  const isRejected = badgeStatus === 'rejected';

  const statusTitle = isVerified
    ? 'Badge bleu vérifié actif'
    : isPending
      ? 'Demande en attente d’examen'
      : isRejected
        ? 'Demande refusée'
        : 'Non demandée (facultatif)';

  return (
    <div className="space-y-5 font-['Manrope',sans-serif]">
      <SubPageHeader title="Badge de vérification" onBack={onBack} />

      <div className="space-y-2 border-b border-[#E5E5E5] dark:border-[#2E2E2E] pb-4">
        <div className="flex flex-wrap items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-[#FF7A00]" aria-hidden="true" />
          <span className="text-[0.9375rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
            {statusTitle}
          </span>
          {isVerified ? <VerifiedBlueBadge size="sm" /> : null}
        </div>
        <p className="text-[0.875rem] leading-relaxed text-[#6E6E6E] dark:text-[#A3A3A3]">
          Le badge bleu est une démarche volontaire et facultative. Votre compte prestataire reste actif et utilisable normalement sans ce badge, même en cas de refus.
        </p>
        <p className="text-[0.8125rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
          Pièces acceptées dans votre espace privé : pièce d’identité, justificatifs de compétences, diplômes ou attestations professionnelles.
        </p>
      </div>

      <button
        type="button"
        onClick={() => onOpenS1Screen('one_verified_mgr')}
        className="inline-flex min-h-[44px] cursor-pointer items-center rounded-full bg-[#FF7A00] px-5 py-2 text-[0.875rem] font-bold text-[#FFFFFF] hover:bg-[#E86E00]"
      >
        {isVerified
          ? 'Consulter mon dossier'
          : isPending
            ? 'Suivre ma demande'
            : isRejected
              ? 'Déposer un nouveau dossier'
              : 'Demander le badge bleu'}
      </button>
    </div>
  );
};

export const ProviderActivitySubPage: React.FC<{
  profile: UserProfileState;
  onBack: () => void;
  onOpenS1Screen: (screen: S1ScreenId) => void;
}> = ({ profile, onBack, onOpenS1Screen }) => {
  const details = profile.providerDetails;
  const statusLabel =
    details.promotionStatus === 'active'
      ? 'Active — À LA UNE'
      : details.promotionStatus === 'expired'
        ? 'Expirée'
        : 'Gratuite (non mise en avant)';

  return (
    <div className="space-y-5">
      <SubPageHeader title="Activité professionnelle" onBack={onBack} />

      <dl className="divide-y divide-[#E5E5E5]/85 dark:divide-[#2E2E2E]">
        <DetailRow label="Statut de visibilité" value={statusLabel} />
        <DetailRow
          label="Période de campagne"
          value={`${details.promotionStartDate || '—'} → ${details.promotionEndDate || '—'}`}
        />
        <DetailRow
          label="Prestations actives"
          value={String(details.publishedServices?.length ?? 0)}
        />
      </dl>

      {details.promotionMediaUrl ? (
        <div className="max-w-sm space-y-2">
          <div className="relative">
            <WebProviderImage
              src={details.promotionMediaUrl}
              alt={`Aperçu de ${profile.firstName} ${profile.lastName}`}
              fallbackInitials={`${profile.firstName.charAt(0)}${profile.lastName.charAt(0)}`.toUpperCase()}
              aspectClassName="aspect-[16/9]"
            />
            <div className="absolute top-2 left-2">
              <S1Badge />
            </div>
          </div>
        </div>
      ) : null}

      <button
        type="button"
        onClick={() => onOpenS1Screen('one_product_mgr')}
        className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-full bg-[#FF7A00] px-5 py-2 text-[0.875rem] font-bold text-[#FFFFFF] hover:bg-[#E86E00]"
      >
        <Sparkles className="h-4 w-4" aria-hidden="true" />
        <span>Gérer ONE PRODUCT</span>
      </button>
    </div>
  );
};

export const ProviderServicesSubPage: React.FC<{
  profile: UserProfileState;
  onBack: () => void;
  onOpenPublishModal: () => void;
}> = ({ profile, onBack, onOpenPublishModal }) => {
  const services = profile.providerDetails.publishedServices ?? [];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2 border-b border-[#E5E5E5] dark:border-[#2E2E2E] pb-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={onBack}
            aria-label="Retour au profil"
            className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[#F6F6F6] dark:bg-[#242424] text-[#151515] dark:text-[#FFFFFF]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          </button>
          <h1 className="truncate text-[1.125rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
            Mes prestations
          </h1>
        </div>

        <button
          type="button"
          onClick={onOpenPublishModal}
          className="inline-flex min-h-[36px] shrink-0 cursor-pointer items-center gap-1 rounded-full bg-[#FF7A00] px-3 py-1.5 text-[0.8125rem] font-bold text-[#FFFFFF] hover:bg-[#E86E00]"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Publier</span>
        </button>
      </div>

      {services.length === 0 ? (
        <div className="flex flex-col items-center px-4 py-12 text-center">
          <p className="text-[0.9375rem] font-semibold text-[#151515] dark:text-[#FFFFFF]">
            Aucune prestation publiée
          </p>
          <p className="mt-1 max-w-xs text-[0.8125rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
            Ajoutez vos interventions pour faciliter la prise de devis avec vos clients.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-[#E5E5E5]/85 dark:divide-[#2E2E2E]">
          {services.map((svc) => (
            <div key={svc.id} className="py-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[0.75rem] font-semibold text-[#FF7A00]">
                  {svc.category}
                </span>
                <span className="text-[0.75rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
                  {svc.date}
                </span>
              </div>
              <p className="mt-0.5 text-[0.9375rem] font-semibold text-[#151515] dark:text-[#FFFFFF]">
                {svc.title}
              </p>
              <p className="mt-0.5 line-clamp-2 text-[0.8125rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
                {svc.description}
              </p>
              <div className="mt-1.5 flex items-center gap-3 text-[0.8125rem]">
                <span className="font-bold text-[#151515] dark:text-[#FFFFFF]">
                  {svc.price}
                </span>
                <span className="inline-flex items-center gap-1 text-[#6E6E6E] dark:text-[#A3A3A3]">
                  <MapPin className="h-3 w-3" aria-hidden="true" />
                  {svc.commune}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
