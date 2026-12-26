import React from 'react';
import { Award, ClipboardList, Compass, Film, Search } from 'lucide-react';
import { DemoProvider, ServiceCategoryId } from '../../data/sungaMockData';
import { useSungaI18n } from '../../i18n';
import { WebHomeScreen } from '../../components/main/WebHomeScreen';
import { getSpaceUiLabels } from '../shared/spaceI18n';

interface ClientDashboardProps {
  firstName?: string;
  userCommune?: string;
  userQuartier?: string;
  currentUserId?: string | null;
  isVisitor?: boolean;
  pendingRequestsCount?: number;
  onSearchSubmit: (query: string, categoryId?: ServiceCategoryId) => void;
  onSelectProvider: (provider: DemoProvider) => void;
  onContactProvider?: (provider: DemoProvider) => void;
  onRequireLogin?: () => void;
  onOpenSearch: () => void;
  onOpenMissions: () => void;
  onOpenDiscover?: () => void;
  onOpenTopRated?: () => void;
}

export const ClientDashboard: React.FC<ClientDashboardProps> = ({
  firstName,
  userCommune,
  userQuartier,
  currentUserId = null,
  isVisitor = false,
  pendingRequestsCount = 0,
  onSearchSubmit,
  onSelectProvider,
  onContactProvider,
  onRequireLogin,
  onOpenSearch,
  onOpenMissions,
  onOpenDiscover,
  onOpenTopRated,
}) => {
  const { language, t } = useSungaI18n();
  const labels = getSpaceUiLabels(language);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E5E5] dark:border-[#2E2E2E] pb-3">
        <div className="min-w-0">
          <p className="text-[0.6875rem] font-bold uppercase tracking-[0.14em] text-[#FF7A00]">
            {labels.clientSpaceBadge}
          </p>
          <p className="truncate text-[0.875rem] font-semibold text-[#151515] dark:text-[#FFFFFF]">
            {isVisitor
              ? 'Découverte des services à Kinshasa'
              : firstName
                ? `Bonjour ${firstName}${userCommune ? ` · ${userCommune}` : ''}`
                : 'Trouvez un prestataire de confiance'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onOpenDiscover ? (
            <button
              type="button"
              onClick={onOpenDiscover}
              className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-full bg-[#FF7A00] px-3.5 py-1.5 text-[0.75rem] font-bold text-[#151515] transition-colors hover:bg-[#E86E00]"
            >
              <Film className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Découvrir</span>
            </button>
          ) : null}

          {onOpenTopRated ? (
            <button
              type="button"
              onClick={onOpenTopRated}
              className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-full border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#1E1E1E] px-3 py-1.5 text-[0.75rem] font-semibold text-[#151515] dark:text-[#FFFFFF] transition-colors hover:border-[#FF7A00]"
            >
              <Award className="h-3.5 w-3.5 text-[#FF7A00]" aria-hidden="true" />
              <span>Mieux notés</span>
            </button>
          ) : null}

          <button
            type="button"
            onClick={onOpenSearch}
            className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-full border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#1E1E1E] px-3 py-1.5 text-[0.75rem] font-semibold text-[#151515] dark:text-[#FFFFFF] transition-colors hover:border-[#FF7A00]"
          >
            <Search className="h-3.5 w-3.5 text-[#FF7A00]" aria-hidden="true" />
            <span>{t.nav.search}</span>
          </button>

          {!isVisitor ? (
            <button
              type="button"
              onClick={onOpenMissions}
              className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-full border border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#1E1E1E] px-3 py-1.5 text-[0.75rem] font-semibold text-[#151515] dark:text-[#FFFFFF] transition-colors hover:border-[#FF7A00]"
            >
              <ClipboardList className="h-3.5 w-3.5 text-[#FF7A00]" aria-hidden="true" />
              <span>{labels.clientNavMissions}</span>
              {pendingRequestsCount > 0 ? (
                <span className="inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#FF7A00] px-1 text-[0.625rem] font-bold text-[#FFFFFF]">
                  {pendingRequestsCount}
                </span>
              ) : null}
            </button>
          ) : (
            <span className="inline-flex items-center gap-1 text-[0.75rem] font-medium text-[#6E6E6E] dark:text-[#A3A3A3]">
              <Compass className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Mode visiteur</span>
            </span>
          )}
        </div>
      </div>

      <WebHomeScreen
        firstName={firstName}
        userCommune={userCommune}
        userQuartier={userQuartier}
        currentUserId={currentUserId}
        onSearchSubmit={onSearchSubmit}
        onExploreSearch={onOpenSearch}
        onSelectProvider={onSelectProvider}
        onContactProvider={onContactProvider}
        onRequireLogin={onRequireLogin}
      />
    </div>
  );
};
