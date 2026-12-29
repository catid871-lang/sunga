import React, { useState } from 'react';
import {
  ArrowUpRight,
  Bot,
  CalendarClock,
  ChevronRight,
  ClipboardList,
  Eye,
  EyeOff,
  Layers,
  MapPin,
  Radio,
  SlidersHorizontal,
  Wallet,
} from 'lucide-react';
import { UserProfileState } from '../../data/sungaMockData';
import { useSungaI18n } from '../../i18n';
import { SungaBrandMark } from '../../components/SungaBrandMark';
import { SUNGA_ONE_ICON_SRC, SungaOneBrand } from '../../components/SungaOneBrand';
import { SungaLoader } from '../../components/SungaLoader';
import { VerifiedBlueBadge } from '../../components/VerifiedBlueBadge';
import { getSpaceUiLabels } from '../shared/spaceI18n';
import { SungaAnimatedCounter, SungaListReveal } from '../../components/missions/SungaMotion';
import { ProviderRouteId, ProviderWorkspaceTab } from './ProviderRoutes';
import { ProviderEarningsSummary } from './ProviderServices';
import { EditorialHomeZone } from '../../components/editorial/EditorialHomeZone';

export interface ProviderDashboardProps {
  profile: UserProfileState;
  servicesCount: number;
  areasCount: number;
  isAbsenceEnabled: boolean;
  earnings: ProviderEarningsSummary;
  onNavigateRoute: (route: ProviderRouteId) => void;
  onOpenWorkspaceTab: (tab: ProviderWorkspaceTab) => void;
  onOpenSungaOne: (screen?: 'apercu_home' | 'one_verified_mgr' | 'one_product_mgr') => void;
  onOpenRealisations?: () => void;
  onOpenLive?: () => void;
  onOpenCayoAi?: () => void;
  cayoAiIsActive?: boolean;
  cayoAiHandoffsCount?: number;
  isLoadingData?: boolean;
  warnings?: readonly string[];
}

export type ProviderVerificationTone = 'verified' | 'active' | 'pending' | 'suspended';

export interface ProviderVerificationState {
  tone: ProviderVerificationTone;
  isVerified: boolean;
  isPublicVisible: boolean;
  title: string;
  visibilityLabel: string;
  description: string;
  actionLabel: string;
}

export function resolveProviderVerificationState(params: {
  accountStatus?: string;
  verificationBadgeStatus?: string;
  isVisible?: boolean;
}): ProviderVerificationState {
  const status = String(params.accountStatus ?? 'active').trim().toLowerCase();
  const badge = String(params.verificationBadgeStatus ?? 'unverified').trim().toLowerCase();
  // Source stricte : le badge bleu « Vérifié » exige la confirmation backend exacte.
  const isVerified = badge === 'verified';
  const isSuspended = status === 'suspended' || status === 'disabled';
  const isPublicVisible = !isSuspended && (params.isVisible !== false);
  const visibilityLabel = isPublicVisible
    ? 'Visible dans la recherche'
    : 'Masqué de la recherche';

  if (isSuspended) {
    return {
      tone: 'suspended',
      isVerified: false,
      isPublicVisible: false,
      title: 'Compte suspendu',
      visibilityLabel: 'Masqué de la recherche',
      description: 'Votre visibilité publique est temporairement suspendue. Consultez votre dossier pour plus de détails.',
      actionLabel: 'Voir mon dossier',
    };
  }

  if (isVerified) {
    return {
      tone: 'verified',
      isVerified: true,
      isPublicVisible,
      title: 'Compte vérifié',
      visibilityLabel,
      description: isPublicVisible
        ? 'Votre identité et votre activité sont confirmées. Votre profil affiche le badge vérifié.'
        : 'Votre vérification est confirmée. Votre profil reste actuellement masqué des résultats.',
      actionLabel: 'Voir mon dossier',
    };
  }

  return {
    tone: 'active',
    isVerified: false,
    isPublicVisible,
    title: 'Profil actif · Badge optionnel',
    visibilityLabel,
    description:
      badge === 'pending' || badge === 'pending_review'
        ? 'Votre compte est pleinement actif. Votre demande de badge bleu est en cours d’examen.'
        : badge === 'rejected'
          ? 'Votre compte reste pleinement actif. Votre dernière demande de badge bleu a été refusée.'
          : 'Votre compte est prêt à recevoir des demandes. Le badge bleu vérifié est facultatif.',
    actionLabel:
      badge === 'pending' || badge === 'pending_review'
        ? 'Suivre ma demande'
        : 'Demander le badge vérifié',
  };
}

export interface FormattedRevenueLine {
  amount: string;
  unit: 'FC' | 'USD';
}

export function formatProviderRevenueLines(
  earnings: Pick<ProviderEarningsSummary, 'totalCompletedFc' | 'totalCompletedUsd'>,
): FormattedRevenueLine[] {
  const fc = Number.isFinite(earnings.totalCompletedFc) ? earnings.totalCompletedFc : 0;
  const usd = Number.isFinite(earnings.totalCompletedUsd) ? earnings.totalCompletedUsd : 0;

  if (fc > 0 && usd > 0) {
    return [
      { amount: fc.toLocaleString('fr-FR'), unit: 'FC' },
      { amount: usd.toLocaleString('fr-FR'), unit: 'USD' },
    ];
  }
  if (usd > 0) {
    return [{ amount: usd.toLocaleString('fr-FR'), unit: 'USD' }];
  }
  return [{ amount: fc.toLocaleString('fr-FR'), unit: 'FC' }];
}

function formatPlural(count: number, singular: string, plural: string): string {
  return count <= 1 ? `${count} ${singular}` : `${count} ${plural}`;
}

export const ProviderDashboard: React.FC<ProviderDashboardProps> = ({
  profile,
  servicesCount,
  areasCount,
  isAbsenceEnabled,
  earnings,
  onNavigateRoute,
  onOpenWorkspaceTab,
  onOpenSungaOne,
  onOpenLive,
  onOpenCayoAi,
  cayoAiIsActive = false,
  cayoAiHandoffsCount = 0,
  isLoadingData = false,
  warnings = [],
}) => {
  void areasCount;
  const { language } = useSungaI18n();
  const labels = getSpaceUiLabels(language);
  const [showAmounts, setShowAmounts] = useState(true);
  const [avatarFailed, setAvatarFailed] = useState(false);

  const details = profile.providerDetails;
  const displayName =
    details.displayName ||
    [profile.firstName, profile.lastName].filter(Boolean).join(' ') ||
    'Prestataire SUNGA';
  const avatarInitials = displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('') || 'S';
  const hasAvatarUrl = Boolean(profile.avatarPublicUrl && !avatarFailed);
  const tradeLabel = details.categoryName || details.mainProfession || 'Professionnel SUNGA';
  const locationParts = [profile.commune, profile.quartier]
    .map((part) => String(part ?? '').trim())
    .filter((part, index, arr) => part.length > 0 && arr.indexOf(part) === index);
  const locationLine =
    locationParts.length > 0
      ? locationParts.join(', ')
      : String(details.interventionZone ?? '').trim();

  const verification = resolveProviderVerificationState({
    accountStatus: details.accountStatus,
    verificationBadgeStatus: details.verificationBadgeStatus,
    isVisible: details.isVisible,
  });

  const revenueLines = formatProviderRevenueLines(earnings);
  const hasMultipleCurrencies = revenueLines.length > 1;
  const hasRevenue = earnings.totalCompletedFc > 0 || earnings.totalCompletedUsd > 0;

  const earningsSubtitle =
    earnings.completedCount === 0
      ? 'Aucune mission clôturée'
      : formatPlural(earnings.completedCount, 'mission clôturée', 'missions clôturées');

  type UnifiedShortcutItem = {
    id: string;
    label: string;
    onClick: () => void;
    Icon?: React.ComponentType<{
      className?: string;
      strokeWidth?: number;
      'aria-hidden'?: boolean | 'true' | 'false';
    }>;
    customIcon?: React.ReactNode;
    badgeCount?: number;
  };

  // 8 raccourcis unifiés en grille 4×2 équilibrée (Mes réalisations est accessible depuis le bouton central +)
  const unifiedShortcuts: ReadonlyArray<UnifiedShortcutItem> = [
    {
      id: 'missions',
      label: 'Missions',
      onClick: () => onNavigateRoute('missions'),
      Icon: ClipboardList,
      badgeCount: earnings.incomingRequestsCount,
    },
    {
      id: 'services',
      label: 'Prestations',
      onClick: () => onOpenWorkspaceTab('services'),
      Icon: Layers,
    },
    {
      id: 'availability',
      label: 'Disponibilité',
      onClick: () => onOpenWorkspaceTab('availability'),
      Icon: CalendarClock,
    },
    {
      id: 'pricing',
      label: 'Tarifs et présentation',
      onClick: () => onOpenWorkspaceTab('pricing'),
      Icon: SlidersHorizontal,
    },
    {
      id: 'areas',
      label: 'Zones d’intervention',
      onClick: () => onOpenWorkspaceTab('areas'),
      Icon: MapPin,
    },
    ...(onOpenLive
      ? [
          {
            id: 'live',
            label: 'SUNGA Live',
            onClick: onOpenLive,
            Icon: Radio,
          },
        ]
      : []),
    {
      id: 'earnings',
      label: 'Revenus',
      onClick: () => onOpenWorkspaceTab('earnings'),
      Icon: Wallet,
    },
    {
      id: 'sunga_one',
      label: 'SUNGA ONE',
      onClick: () => onOpenSungaOne('apercu_home'),
      customIcon: (
        <span className="flex h-[26px] w-[26px] items-center justify-center overflow-hidden rounded-[6px] mix-blend-multiply dark:mix-blend-screen">
          <img
            src={SUNGA_ONE_ICON_SRC}
            alt="SUNGA ONE"
            className="h-full w-full scale-[1.06] object-cover invert select-none pointer-events-none dark:invert-0"
          />
        </span>
      ),
    },
  ];

  const sungaOneSubtitle = verification.isVerified
    ? isAbsenceEnabled
      ? 'Badge vérifié actif · Message d’absence activé'
      : 'Badge vérifié actif · Mise en avant et message d’absence'
    : 'Vérification du profil, mise en avant et message d’absence';

  return (
    <div className="mx-auto w-full max-w-4xl space-y-4 pb-8 font-['Manrope',sans-serif] sm:space-y-5">
      {/* A. En-tête officiel SUNGA tout en haut, au-dessus de la zone éditoriale */}
      <header className="flex items-center justify-between gap-3 pt-0.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <SungaBrandMark sizePx={30} roundedClass="rounded-lg" />
          <div className="min-w-0">
            <span className="block truncate text-[0.9375rem] font-extrabold leading-none tracking-[0.08em] text-[#151515] dark:text-[#FFFFFF]">
              SUNGA
            </span>
            <span className="mt-0.5 block truncate text-[0.6875rem] font-semibold leading-none text-[#6B6B68] dark:text-[#A3A3A0]">
              {labels.providerSpaceBadge}
            </span>
          </div>
        </div>
      </header>

      <EditorialHomeZone audience="provider" />

      {warnings.length > 0 ? (
        <div
          role="status"
          className="rounded-2xl border border-[#ECECE8] bg-[#FAFAFA] px-4 py-3 text-[0.8125rem] text-[#4A4A4A] dark:border-[#2E2E2E] dark:bg-[#1B1B1B] dark:text-[#D4D4D4]"
        >
          {warnings.map((w) => (
            <p key={w} className="leading-snug">
              {w}
            </p>
          ))}
        </div>
      ) : null}

      {/* B. Identité compacte du prestataire (le statut/badge détaillé est dans Profil pro) */}
      <section
        aria-label="Profil prestataire"
        data-testid="provider-hero-card"
        className="overflow-hidden rounded-3xl border border-[#EFEFEB] bg-[#FFFFFF] shadow-[0_6px_24px_rgba(21,21,21,0.06)] dark:border-[#292927] dark:bg-[#1A1A19]"
      >
        <div className="flex items-center justify-between gap-3 px-4 py-4 sm:px-5">
          <div className="flex min-w-0 items-center gap-3.5">
            {hasAvatarUrl ? (
              <img
                src={profile.avatarPublicUrl!}
                alt={displayName}
                referrerPolicy="no-referrer"
                onError={() => setAvatarFailed(true)}
                className="h-12 w-12 shrink-0 rounded-full border border-[#EFEFEB] object-cover dark:border-[#32322F] sm:h-14 sm:w-14"
              />
            ) : (
              <span
                aria-hidden="true"
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#FFF2E5] text-[1rem] font-extrabold text-[#FF7A00] dark:bg-[#2C1E12] sm:h-14 sm:w-14"
              >
                {avatarInitials}
              </span>
            )}

            <div className="min-w-0">
              <div className="flex min-w-0 items-center gap-1.5">
                <h1 className="truncate text-[1.125rem] font-extrabold leading-tight tracking-[-0.02em] text-[#151515] dark:text-[#FFFFFF] sm:text-[1.3125rem]">
                  {displayName}
                </h1>
                {verification.isVerified ? (
                  <VerifiedBlueBadge size="sm" className="shrink-0" />
                ) : null}
              </div>
              <p className="mt-0.5 truncate text-[0.8125rem] font-medium text-[#5E5E5B] dark:text-[#A8A8A4]">
                {tradeLabel}
                {locationLine ? (
                  <>
                    <span className="mx-1.5 text-[#C5C5C0] dark:text-[#52524E]" aria-hidden="true">
                      ·
                    </span>
                    <span>{locationLine}</span>
                  </>
                ) : null}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigateRoute('profile')}
            data-testid="provider-hero-profile-btn"
            className="sunga-pressable inline-flex min-h-[38px] shrink-0 cursor-pointer items-center gap-1 rounded-full border border-[#E8E8E4] bg-[#FAFAFA] px-3 text-[0.75rem] font-bold text-[#151515] transition-colors hover:border-[#FF7A00] hover:text-[#FF7A00] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7A00] dark:border-[#32322F] dark:bg-[#232321] dark:text-[#FFFFFF]"
          >
            <span className="hidden min-[400px]:inline">Profil</span>
            <ChevronRight className="h-4 w-4 shrink-0" strokeWidth={2} aria-hidden="true" />
          </button>
        </div>
      </section>

      {/* C. Bloc d'activité — revenus validés réels et compteurs clés */}
      <section
        aria-label="Indicateurs d’activité"
        data-testid="provider-activity-block"
        className="overflow-hidden rounded-3xl border border-[#EFEFEB] bg-[#FFFFFF] shadow-[0_6px_24px_rgba(21,21,21,0.05)] dark:border-[#292927] dark:bg-[#1A1A19]"
      >
        <div className="flex items-start justify-between gap-3 px-4 pt-4 pb-3.5 sm:px-5 sm:pt-5">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="text-[0.75rem] font-semibold uppercase tracking-[0.06em] text-[#6E6E6A] dark:text-[#9E9E9A]">
                Revenus validés
              </span>
              {isLoadingData ? <SungaLoader variant="inline" /> : null}
              <button
                type="button"
                onClick={() => setShowAmounts((prev) => !prev)}
                aria-label={showAmounts ? 'Masquer les montants' : 'Afficher les montants'}
                className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-[#7A7A76] transition-colors hover:bg-[#F4F4F1] hover:text-[#151515] dark:hover:bg-[#262624] dark:hover:text-[#FFFFFF]"
              >
                {showAmounts ? (
                  <Eye className="h-4 w-4" strokeWidth={1.85} aria-hidden="true" />
                ) : (
                  <EyeOff className="h-4 w-4" strokeWidth={1.85} aria-hidden="true" />
                )}
              </button>
            </div>

            <div className="mt-1.5 flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
              {showAmounts ? (
                revenueLines.map((line) => (
                  <p
                    key={line.unit}
                    className={`tabular-nums leading-tight tracking-[-0.03em] ${
                      hasMultipleCurrencies
                        ? 'text-[1.25rem] font-extrabold sm:text-[1.4375rem]'
                        : 'text-[1.75rem] font-extrabold sm:text-[2rem]'
                    } ${
                      hasRevenue
                        ? 'text-[#151515] dark:text-[#FFFFFF]'
                        : 'text-[#6E6E6A] dark:text-[#A3A3A0]'
                    }`}
                  >
                    <span>{line.amount}</span>{' '}
                    <span className="text-[0.875rem] font-bold text-[#6E6E6A] dark:text-[#A3A3A0]">
                      {line.unit}
                    </span>
                  </p>
                ))
              ) : (
                <p className="text-[1.75rem] font-extrabold leading-tight tracking-[0.12em] text-[#151515] dark:text-[#FFFFFF]">
                  ••••••
                </p>
              )}
            </div>
            <p className="mt-0.5 text-[0.75rem] text-[#7A7A76] dark:text-[#969692]">
              {earningsSubtitle}
            </p>
          </div>

          <button
            type="button"
            onClick={() => onOpenWorkspaceTab('earnings')}
            aria-label="Revenus et historique"
            className="sunga-pressable mt-1 inline-flex min-h-[36px] shrink-0 cursor-pointer items-center gap-1 rounded-full bg-[#FFF2E5] px-3.5 text-[0.75rem] font-bold text-[#D96500] transition-colors hover:bg-[#FF7A00] hover:text-[#FFFFFF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7A00] dark:bg-[#2C1E12] dark:text-[#FF9838]"
          >
            <span>Historique</span>
            <ChevronRight className="h-3.5 w-3.5" strokeWidth={2.2} aria-hidden="true" />
          </button>
        </div>

        {/* Barre des 3 compteurs clés */}
        <div className="grid grid-cols-3 divide-x divide-[#F1F1ED] border-t border-[#F1F1ED] dark:divide-[#262624] dark:border-[#262624]">
          <button
            type="button"
            onClick={() => onNavigateRoute('missions')}
            className="sunga-pressable flex min-w-0 cursor-pointer flex-col items-start px-3 py-3 text-left transition-colors hover:bg-[#FAFAF8] focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#FF7A00] dark:hover:bg-[#222220] sm:px-5 sm:py-3.5"
          >
            <span className="truncate text-[0.6875rem] font-semibold text-[#6E6E6A] dark:text-[#9E9E9A] sm:text-[0.75rem]">
              Demandes
            </span>
            <SungaAnimatedCounter
              value={earnings.incomingRequestsCount}
              className={`mt-1 text-[1.25rem] font-extrabold leading-none tracking-[-0.025em] tabular-nums sm:text-[1.4375rem] ${
                earnings.incomingRequestsCount > 0
                  ? 'text-[#FF7A00]'
                  : 'text-[#151515] dark:text-[#FFFFFF]'
              }`}
            />
          </button>

          <button
            type="button"
            onClick={() => onNavigateRoute('missions')}
            className="sunga-pressable flex min-w-0 cursor-pointer flex-col items-start px-3 py-3 text-left transition-colors hover:bg-[#FAFAF8] focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#FF7A00] dark:hover:bg-[#222220] sm:px-5 sm:py-3.5"
          >
            <span className="truncate text-[0.6875rem] font-semibold text-[#6E6E6A] dark:text-[#9E9E9A] sm:text-[0.75rem]">
              En cours
            </span>
            <SungaAnimatedCounter
              value={earnings.inProgressCount}
              className="mt-1 text-[1.25rem] font-extrabold leading-none tracking-[-0.025em] tabular-nums text-[#151515] dark:text-[#FFFFFF] sm:text-[1.4375rem]"
            />
          </button>

          <button
            type="button"
            onClick={() => onOpenWorkspaceTab('services')}
            className="sunga-pressable flex min-w-0 cursor-pointer flex-col items-start px-3 py-3 text-left transition-colors hover:bg-[#FAFAF8] focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#FF7A00] dark:hover:bg-[#222220] sm:px-5 sm:py-3.5"
          >
            <span className="truncate text-[0.6875rem] font-semibold text-[#6E6E6A] dark:text-[#9E9E9A] sm:text-[0.75rem]">
              Prestations
            </span>
            <SungaAnimatedCounter
              value={servicesCount}
              className="mt-1 text-[1.25rem] font-extrabold leading-none tracking-[-0.025em] tabular-nums text-[#151515] dark:text-[#FFFFFF] sm:text-[1.4375rem]"
            />
          </button>
        </div>
      </section>

      {/* D. Section unique de raccourcis — grille 4×2 régulière avec icônes harmonisées 26 px */}
      <section
        aria-labelledby="provider-shortcuts-heading"
        data-testid="provider-shortcuts-section"
        className="rounded-3xl border border-[#EFEFEB] bg-[#FFFFFF] px-2.5 py-4 shadow-[0_6px_24px_rgba(21,21,21,0.05)] dark:border-[#292927] dark:bg-[#1A1A19] sm:px-5 sm:py-5"
      >
        <div className="mb-3 flex items-center justify-between gap-2 px-1">
          <h2
            id="provider-shortcuts-heading"
            className="text-[0.9375rem] font-extrabold tracking-[-0.01em] text-[#151515] dark:text-[#FFFFFF]"
          >
            Raccourcis
          </h2>
        </div>

        <div
          data-testid="provider-shortcuts-grid"
          className="grid grid-cols-4 gap-x-1 gap-y-1.5 sm:gap-x-3 sm:gap-y-2.5"
        >
          {unifiedShortcuts.map(({ id, label, onClick, Icon, customIcon, badgeCount = 0 }, idx) => (
            <SungaListReveal key={id} index={idx} className="h-full min-w-0">
              <button
                type="button"
                onClick={onClick}
                data-testid={`provider-shortcut-${id}`}
                className="sunga-shortcut-press group flex h-full min-h-[78px] w-full min-w-0 cursor-pointer flex-col items-center justify-start rounded-xl px-0.5 py-2 text-center hover:bg-[#F7F7F4] active:bg-[#EFEFEA] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#FF7A00] dark:hover:bg-[#242422] dark:active:bg-[#2B2B28] sm:min-h-[84px] sm:px-1.5 sm:py-2.5"
              >
                <span className="relative flex h-[26px] w-[26px] shrink-0 items-center justify-center">
                  {customIcon ? (
                    customIcon
                  ) : Icon ? (
                    <Icon
                      className="h-[26px] w-[26px] text-[#151515] transition-colors duration-150 group-hover:text-[#FF7A00] dark:text-[#F2F2EE] dark:group-hover:text-[#FF9838]"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                  ) : null}
                  {badgeCount > 0 ? (
                    <span className="absolute -top-1.5 -right-2 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#FF7A00] px-1 text-[10px] font-bold leading-none tabular-nums text-[#FFFFFF] ring-2 ring-[#FFFFFF] dark:ring-[#1A1A19]">
                      {badgeCount > 9 ? '9+' : badgeCount}
                    </span>
                  ) : null}
                </span>
                <span className="mt-1.5 flex min-h-[2.5em] w-full items-start justify-center text-[0.65625rem] font-semibold leading-[1.22] tracking-[-0.015em] text-[#151515] dark:text-[#FFFFFF] min-[390px]:text-[0.75rem]">
                  {label}
                </span>
              </button>
            </SungaListReveal>
          ))}
        </div>
      </section>

      {/* E. Carte SUNGA ONE Professionnel — contraste fort SUNGA noir/orange/blanc */}
      <section
        aria-label="SUNGA ONE Professionnel"
        className="min-w-0 overflow-hidden rounded-3xl bg-[#151515] p-5 text-[#FFFFFF] shadow-[0_8px_24px_rgba(21,21,21,0.12)] dark:border dark:border-[#2C2C2A]"
      >
        <div className="flex items-start gap-3">
          <SungaOneBrand size="md" variant="symbol" surface="dark" className="mt-0.5 shrink-0" />
          <div className="min-w-0 flex-1 space-y-1">
            <h2 className="text-[1rem] font-extrabold tracking-[-0.015em] text-[#FFFFFF]">
              SUNGA ONE Professionnel
            </h2>
            <p className="text-[0.8125rem] leading-relaxed text-[#C9C9C4]">
              {sungaOneSubtitle}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onOpenSungaOne('apercu_home')}
          className="sunga-pressable mt-4 inline-flex min-h-[44px] w-full cursor-pointer items-center justify-between rounded-2xl bg-[#FF7A00] px-4 py-2 text-[0.8125rem] font-extrabold text-[#FFFFFF] transition-colors hover:bg-[#E86E00] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FFFFFF]"
        >
          <span>Accéder à SUNGA ONE</span>
          <ArrowUpRight className="h-4 w-4 shrink-0" strokeWidth={2.2} aria-hidden="true" />
        </button>
      </section>

      {/* F. Accès Cayo AI — assistant intelligent prestataire */}
      {onOpenCayoAi ? (
        <section aria-label="Cayo AI">
          <button
            type="button"
            onClick={onOpenCayoAi}
            data-testid="provider-cayo-ai-entry"
            className="sunga-pressable flex min-h-[68px] w-full cursor-pointer items-center justify-between gap-3 rounded-3xl border border-[#EFEFEB] bg-[#FFFFFF] px-4 py-3.5 text-left shadow-[0_6px_24px_rgba(21,21,21,0.04)] transition-colors hover:border-[#FF7A00] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7A00] dark:border-[#292927] dark:bg-[#1A1A19] sm:px-5"
          >
            <div className="flex min-w-0 items-center gap-3.5">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#FFF4EB] text-[#FF7A00] dark:bg-[#2C1E12]">
                <Bot className="h-5 w-5" strokeWidth={1.9} aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-['Manrope',sans-serif] text-[0.9375rem] font-extrabold tracking-[-0.015em] text-[#151515] dark:text-[#FFFFFF]">
                    Cayo AI
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[0.6875rem] font-semibold ${
                      cayoAiIsActive
                        ? 'bg-[#FFF4EB] text-[#D96500] dark:bg-[#2D2014] dark:text-[#FF9E44]'
                        : 'bg-[#F3F3F0] text-[#5E5E5B] dark:bg-[#252523] dark:text-[#B8B8B3]'
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        cayoAiIsActive ? 'bg-[#FF7A00]' : 'bg-[#9E9E99]'
                      }`}
                      aria-hidden="true"
                    />
                    <span>{cayoAiIsActive ? 'Actif' : 'Inactif'}</span>
                  </span>
                  {cayoAiHandoffsCount > 0 ? (
                    <span className="rounded-full bg-[#FF7A00] px-2 py-0.5 text-[0.6875rem] font-bold text-[#FFFFFF]">
                      {cayoAiHandoffsCount} à traiter
                    </span>
                  ) : null}
                </div>
                <p className="mt-0.5 truncate font-['Inter',sans-serif] text-[0.75rem] text-[#6E6E6A] dark:text-[#A3A3A0]">
                  Réponses assistées, groupes, base de connaissances et transferts
                </p>
              </div>
            </div>
            <ChevronRight
              className="h-4 w-4 shrink-0 text-[#6E6E6A] dark:text-[#A3A3A0]"
              strokeWidth={2}
              aria-hidden="true"
            />
          </button>
        </section>
      ) : null}
    </div>
  );
};
