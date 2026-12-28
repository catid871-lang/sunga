import React from 'react';
import {
  AlertCircle,
  ArrowUpRight,
  CalendarClock,
  ChevronRight,
  Clock,
  Film,
  Layers,
  MapPin,
  Radio,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Wallet,
} from 'lucide-react';
import { UserProfileState } from '../../data/sungaMockData';
import { useSungaI18n } from '../../i18n';
import { SungaBrandMark } from '../../components/SungaBrandMark';
import { SungaOneBrand } from '../../components/SungaOneBrand';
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
  onOpenRealisations,
  onOpenLive,
  isLoadingData = false,
  warnings = [],
}) => {
  const { language } = useSungaI18n();
  const labels = getSpaceUiLabels(language);

  const details = profile.providerDetails;
  const displayName =
    details.displayName ||
    [profile.firstName, profile.lastName].filter(Boolean).join(' ') ||
    'Prestataire SUNGA';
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

  const servicesSubtitle =
    servicesCount === 0
      ? 'Aucune prestation publiée'
      : formatPlural(servicesCount, 'prestation publiée', 'prestations publiées');
  const areasSubtitle =
    areasCount === 0
      ? 'Commune principale active'
      : formatPlural(areasCount, 'commune couverte', 'communes couvertes');
  const earningsSubtitle =
    earnings.completedCount === 0
      ? 'Aucune mission clôturée'
      : formatPlural(earnings.completedCount, 'mission clôturée', 'missions clôturées');

  const managementRows: ReadonlyArray<{
    id: ProviderWorkspaceTab;
    title: string;
    subtitle: string;
    Icon: React.ComponentType<{
      className?: string;
      strokeWidth?: number;
      'aria-hidden'?: boolean | 'true' | 'false';
    }>;
  }> = [
    {
      id: 'services',
      title: 'Mes services',
      subtitle: servicesSubtitle,
      Icon: Layers,
    },
    {
      id: 'pricing',
      title: 'Tarifs et présentation',
      subtitle: details.indicativeRates?.trim() || 'Définir vos tarifs indicatifs',
      Icon: SlidersHorizontal,
    },
    {
      id: 'areas',
      title: 'Zones d’intervention',
      subtitle: areasSubtitle,
      Icon: MapPin,
    },
    {
      id: 'availability',
      title: 'Disponibilités',
      subtitle: isAbsenceEnabled ? 'Mode absence activé' : 'Disponible aux demandes',
      Icon: CalendarClock,
    },
    {
      id: 'earnings',
      title: 'Revenus et historique',
      subtitle: earningsSubtitle,
      Icon: Wallet,
    },
  ];

  const VerificationIcon =
    verification.tone === 'suspended'
      ? AlertCircle
      : verification.tone === 'verified'
        ? ShieldCheck
        : Clock;

  const sungaOneSubtitle = verification.isVerified
    ? isAbsenceEnabled
      ? 'Badge vérifié actif · Message d’absence activé'
      : 'Badge vérifié actif · Mise en avant et message d’absence'
    : 'Vérification du profil, mise en avant et message d’absence';

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6 pb-8 font-['Manrope',sans-serif] sm:space-y-8">
      <EditorialHomeZone audience="provider" />
      {/* A. En-tête compact et sobre */}
      <header className="flex items-start justify-between gap-3 border-b border-[#EBEBEB] dark:border-[#262626] pb-4 sm:pb-5">
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex items-center gap-2">
            <SungaBrandMark sizePx={24} roundedClass="rounded-md" />
            <span className="truncate text-[0.75rem] font-semibold text-[#5E5E5E] dark:text-[#A8A8A8]">
              {labels.providerSpaceBadge}
            </span>
          </div>

          <div className="flex min-w-0 items-center gap-2">
            <h1 className="truncate text-[1.3125rem] font-extrabold leading-tight tracking-[-0.025em] text-[#151515] dark:text-[#FFFFFF] sm:text-[1.625rem]">
              {displayName}
            </h1>
            {verification.isVerified ? (
              <VerifiedBlueBadge size="sm" className="shrink-0" />
            ) : null}
          </div>

          <p className="truncate text-[0.8125rem] font-medium text-[#666666] dark:text-[#A3A3A3] sm:text-[0.875rem]">
            <span>{tradeLabel}</span>
            {locationLine ? (
              <>
                <span className="mx-1.5 text-[#BDBDBD] dark:text-[#525252]" aria-hidden="true">
                  ·
                </span>
                <span>{locationLine}</span>
              </>
            ) : null}
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigateRoute('settings')}
          aria-label={labels.providerNavSettings}
          title={labels.providerNavSettings}
          className="sunga-pressable inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#EAEAE8] dark:border-[#2C2C2A] bg-[#FFFFFF] dark:bg-[#1B1B1A] text-[#151515] dark:text-[#FFFFFF] hover:border-[#CFCFCB] hover:bg-[#F7F7F5] dark:hover:border-[#3D3D3A] dark:hover:bg-[#232321] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7A00]"
        >
          <Settings className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden="true" />
        </button>
      </header>

      {warnings.length > 0 ? (
        <div
          role="status"
          className="rounded-xl border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FAFAFA] dark:bg-[#1B1B1B] px-4 py-3 text-[0.8125rem] text-[#4A4A4A] dark:text-[#D4D4D4]"
        >
          {warnings.map((w) => (
            <p key={w} className="leading-snug">
              {w}
            </p>
          ))}
        </div>
      ) : null}

      {/* B. Vérification du compte — sobre, rassurante, fidèle à l'état réel */}
      <section
        aria-label="Vérification du compte"
        className="rounded-2xl border border-[#EAEAEA] dark:border-[#2A2A2A] bg-[#F8F8F8] dark:bg-[#1B1B1B] p-4 sm:p-5"
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-start gap-3.5">
            <span
              className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
                verification.tone === 'verified'
                  ? 'border-[#E2E2E2] bg-[#FFFFFF] text-[#151515] dark:border-[#333333] dark:bg-[#242424] dark:text-[#FFFFFF]'
                  : 'border-[#E6E6E6] bg-[#FFFFFF] text-[#525252] dark:border-[#303030] dark:bg-[#232323] dark:text-[#D4D4D4]'
              }`}
            >
              <VerificationIcon className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden="true" />
            </span>

            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <h2 className="text-[0.9375rem] font-bold tracking-[-0.01em] text-[#151515] dark:text-[#FFFFFF]">
                  {verification.title}
                </h2>
                <span className="text-[0.75rem] text-[#B5B5B5] dark:text-[#555555]" aria-hidden="true">
                  ·
                </span>
                <span className="text-[0.75rem] font-medium text-[#666666] dark:text-[#A3A3A3]">
                  {verification.visibilityLabel}
                </span>
              </div>
              <p className="max-w-[56ch] text-[0.8125rem] leading-relaxed text-[#5F5F5F] dark:text-[#ADADAD]">
                {verification.description}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onOpenSungaOne('one_verified_mgr')}
            className={`sunga-pressable inline-flex min-h-[44px] w-full shrink-0 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-5 py-2.5 text-[0.8125rem] font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7A00] sm:w-auto ${
              verification.tone === 'pending' || verification.tone === 'active'
                ? 'bg-[#FF7A00] text-[#FFFFFF] hover:bg-[#E86E00]'
                : 'border border-[#DCDCD8] bg-[#FFFFFF] text-[#151515] hover:bg-[#F1F1EE] dark:border-[#343430] dark:bg-[#242422] dark:text-[#FFFFFF] dark:hover:bg-[#2D2D2A]'
            }`}
          >
            <span>{verification.actionLabel}</span>
            <ChevronRight className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
          </button>
        </div>
      </section>

      {/* C. Indicateurs clés — surface unique à filets fins, zéro empilement */}
      <section aria-label="Indicateurs d’activité" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[0.9375rem] font-bold tracking-[-0.01em] text-[#151515] dark:text-[#FFFFFF]">
            Aperçu de votre activité
          </h2>
          {isLoadingData ? <SungaLoader variant="inline" /> : null}
        </div>

        <div className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-[#EAEAE8] dark:border-[#282826] bg-[#EAEAE8] dark:bg-[#282826] sm:grid-cols-4">
          <button
            type="button"
            onClick={() => onNavigateRoute('missions')}
            className="sunga-pressable flex min-h-[96px] min-w-0 cursor-pointer flex-col justify-between bg-[#FFFFFF] dark:bg-[#191918] p-4 text-left hover:bg-[#FAFAFA] dark:hover:bg-[#20201E] focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#FF7A00]"
          >
            <span className="truncate text-[0.75rem] font-medium text-[#666664] dark:text-[#9E9E9A]">
              Demandes reçues
            </span>
            <SungaAnimatedCounter
              value={earnings.incomingRequestsCount}
              className={`mt-2 text-[1.6875rem] font-extrabold leading-none tracking-[-0.03em] sm:text-[1.8125rem] ${
                earnings.incomingRequestsCount > 0
                  ? 'text-[#FF7A00]'
                  : 'text-[#151515] dark:text-[#FFFFFF]'
              }`}
            />
          </button>

          <button
            type="button"
            onClick={() => onNavigateRoute('missions')}
            className="sunga-pressable flex min-h-[96px] min-w-0 cursor-pointer flex-col justify-between bg-[#FFFFFF] dark:bg-[#191918] p-4 text-left hover:bg-[#FAFAFA] dark:hover:bg-[#20201E] focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#FF7A00]"
          >
            <span className="truncate text-[0.75rem] font-medium text-[#666664] dark:text-[#9E9E9A]">
              Missions en cours
            </span>
            <SungaAnimatedCounter
              value={earnings.inProgressCount}
              className="mt-2 text-[1.6875rem] font-extrabold leading-none tracking-[-0.03em] text-[#151515] dark:text-[#FFFFFF] sm:text-[1.8125rem]"
            />
          </button>

          <button
            type="button"
            onClick={() => onOpenWorkspaceTab('services')}
            className="sunga-pressable flex min-h-[96px] min-w-0 cursor-pointer flex-col justify-between bg-[#FFFFFF] dark:bg-[#191918] p-4 text-left hover:bg-[#FAFAFA] dark:hover:bg-[#20201E] focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#FF7A00]"
          >
            <span className="truncate text-[0.75rem] font-medium text-[#666664] dark:text-[#9E9E9A]">
              Prestations publiées
            </span>
            <SungaAnimatedCounter
              value={servicesCount}
              className="mt-2 text-[1.6875rem] font-extrabold leading-none tracking-[-0.03em] text-[#151515] dark:text-[#FFFFFF] sm:text-[1.8125rem]"
            />
          </button>

          <button
            type="button"
            onClick={() => onOpenWorkspaceTab('earnings')}
            className="sunga-pressable flex min-h-[96px] min-w-0 cursor-pointer flex-col justify-between bg-[#FFFFFF] dark:bg-[#191918] p-4 text-left hover:bg-[#FAFAFA] dark:hover:bg-[#20201E] focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#FF7A00]"
          >
            <span className="truncate text-[0.75rem] font-medium text-[#666664] dark:text-[#9E9E9A]">
              Revenus validés
            </span>
            <div className="mt-2 flex min-w-0 flex-col gap-0.5">
              {revenueLines.map((line) => (
                <p
                  key={line.unit}
                  className={`truncate tabular-nums leading-tight tracking-[-0.02em] ${
                    hasMultipleCurrencies
                      ? 'text-[0.9375rem] font-extrabold'
                      : 'text-[1.3125rem] font-extrabold sm:text-[1.375rem]'
                  } ${
                    hasRevenue
                      ? 'text-[#151515] dark:text-[#FFFFFF]'
                      : 'text-[#6E6E6E] dark:text-[#A3A3A3]'
                  }`}
                >
                  <span>{line.amount}</span>{' '}
                  <span className="text-[0.75rem] font-bold text-[#6E6E6E] dark:text-[#A3A3A3]">
                    {line.unit}
                  </span>
                </p>
              ))}
            </div>
          </button>
        </div>
      </section>

      {/* D & E. Gestion de l'activité + SUNGA ONE Professionnel */}
      <div className="grid grid-cols-1 items-start gap-7 lg:grid-cols-12 lg:gap-8">
        {/* D. Liste épurée et aérée */}
        <section
          aria-labelledby="provider-tools-heading"
          className="min-w-0 lg:col-span-8"
        >
          <div className="flex items-center justify-between gap-2 pb-2">
            <h2
              id="provider-tools-heading"
              className="text-[0.9375rem] font-bold tracking-[-0.01em] text-[#151515] dark:text-[#FFFFFF]"
            >
              Gestion de l’activité
            </h2>
            <button
              type="button"
              onClick={() => onNavigateRoute('missions')}
              className="inline-flex min-h-[36px] shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap text-[0.8125rem] font-semibold text-[#5E5E5E] transition-colors duration-150 hover:text-[#FF7A00] dark:text-[#A3A3A3] dark:hover:text-[#FF7A00]"
            >
              <span>Toutes les missions</span>
              <ChevronRight className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
            </button>
          </div>

          <div className="divide-y divide-[#ECECE9] dark:divide-[#262624] border-y border-[#ECECE9] dark:border-[#262624]">
            {managementRows.map(({ id, title, subtitle, Icon }, idx) => (
              <SungaListReveal key={id} index={idx}>
                <button
                  type="button"
                  onClick={() => onOpenWorkspaceTab(id)}
                  className="sunga-pressable group flex min-h-[64px] w-full cursor-pointer items-center justify-between gap-3 py-3 text-left hover:bg-[#F9F9F8] dark:hover:bg-[#1B1B1A] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#FF7A00] sm:px-2"
                >
                  <div className="flex min-w-0 items-center gap-3.5">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F4F4F2] text-[#151515] transition-colors duration-150 group-hover:bg-[#FFF4EB] group-hover:text-[#FF7A00] dark:bg-[#222220] dark:text-[#F2F2EE] dark:group-hover:bg-[#2B2017] dark:group-hover:text-[#FF7A00]">
                      <Icon className="h-[18px] w-[18px]" strokeWidth={1.65} aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-[0.9375rem] font-semibold text-[#151515] dark:text-[#FFFFFF]">
                        {title}
                      </p>
                      <p className="truncate text-[0.8125rem] text-[#666664] dark:text-[#A0A09C]">
                        {subtitle}
                      </p>
                    </div>
                  </div>

                  <ChevronRight
                    className="h-4 w-4 shrink-0 text-[#9A9A96] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-[#151515] dark:text-[#666662] dark:group-hover:text-[#FFFFFF]"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                </button>
              </SungaListReveal>
            ))}
            {onOpenRealisations ? (
              <SungaListReveal index={managementRows.length}>
                <button
                  type="button"
                  onClick={onOpenRealisations}
                  className="sunga-pressable group flex min-h-[64px] w-full cursor-pointer items-center justify-between gap-3 py-3 text-left hover:bg-[#F9F9F8] dark:hover:bg-[#1B1B1A] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#FF7A00] sm:px-2"
                >
                  <div className="flex min-w-0 items-center gap-3.5">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FFF4EB] text-[#FF7A00] dark:bg-[#2B2017] dark:text-[#FF7A00]">
                      <Film className="h-[18px] w-[18px]" strokeWidth={1.65} aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-[0.9375rem] font-semibold text-[#151515] dark:text-[#FFFFFF]">
                        Mes réalisations
                      </p>
                      <p className="truncate text-[0.8125rem] text-[#666664] dark:text-[#A0A09C]">
                        Publier vos chantiers et interventions en vidéo
                      </p>
                    </div>
                  </div>

                  <ChevronRight
                    className="h-4 w-4 shrink-0 text-[#9A9A96] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-[#151515] dark:text-[#666662] dark:group-hover:text-[#FFFFFF]"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                </button>
              </SungaListReveal>
            ) : null}
            {onOpenLive ? (
              <SungaListReveal index={managementRows.length + (onOpenRealisations ? 1 : 0)}>
                <button
                  type="button"
                  onClick={onOpenLive}
                  className="sunga-pressable group flex min-h-[64px] w-full cursor-pointer items-center justify-between gap-3 py-3 text-left hover:bg-[#F9F9F8] dark:hover:bg-[#1B1B1A] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#FF7A00] sm:px-2"
                >
                  <div className="flex min-w-0 items-center gap-3.5">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FFF4EB] text-[#FF7A00] dark:bg-[#2B2017] dark:text-[#FF7A00]">
                      <Radio className="h-[18px] w-[18px]" strokeWidth={1.65} aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-[0.9375rem] font-semibold text-[#151515] dark:text-[#FFFFFF]">
                        SUNGA Live
                      </p>
                      <p className="truncate text-[0.8125rem] text-[#666664] dark:text-[#A0A09C]">
                        Préparer et programmer vos directs
                      </p>
                    </div>
                  </div>

                  <ChevronRight
                    className="h-4 w-4 shrink-0 text-[#9A9A96] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-[#151515] dark:text-[#666662] dark:group-hover:text-[#FFFFFF]"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                </button>
              </SungaListReveal>
            ) : null}
          </div>
        </section>

        {/* E. Bloc SUNGA ONE Professionnel — compact, sobre, sans publicité envahissante */}
        <section
          aria-label="SUNGA ONE Professionnel"
          className="min-w-0 rounded-2xl border border-[#EAEAEA] dark:border-[#2A2A2A] bg-[#FFFFFF] dark:bg-[#191919] p-4 sm:p-5 lg:col-span-4"
        >
          <div className="flex items-start gap-3">
            <SungaOneBrand size="sm" variant="symbol" className="mt-0.5 shrink-0" />
            <div className="min-w-0 flex-1 space-y-1">
              <h2 className="text-[0.9375rem] font-bold tracking-[-0.01em] text-[#151515] dark:text-[#FFFFFF]">
                SUNGA ONE Professionnel
              </h2>
              <p className="text-[0.8125rem] leading-relaxed text-[#666666] dark:text-[#A3A3A3]">
                {sungaOneSubtitle}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onOpenSungaOne('apercu_home')}
            className="mt-4 inline-flex min-h-[44px] w-full cursor-pointer items-center justify-between rounded-xl border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FAFAFA] dark:bg-[#222222] px-4 py-2 text-[0.8125rem] font-bold text-[#151515] dark:text-[#FFFFFF] transition-colors duration-150 hover:border-[#151515] hover:bg-[#151515] hover:text-[#FFFFFF] dark:hover:border-[#FFFFFF] dark:hover:bg-[#FFFFFF] dark:hover:text-[#151515] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7A00]"
          >
            <span>Accéder à SUNGA ONE</span>
            <ArrowUpRight className="h-4 w-4 shrink-0" strokeWidth={1.85} aria-hidden="true" />
          </button>
        </section>
      </div>
    </div>
  );
};
