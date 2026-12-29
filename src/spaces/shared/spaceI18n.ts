import { SUNGA_TRANSLATION_RESOURCES, normalizeLanguageCode } from '../../i18n';

export interface SpaceUiLabels {
  clientSpaceBadge: string;
  providerSpaceBadge: string;
  providerNavDashboard: string;
  providerNavServices: string;
  providerNavMissions: string;
  providerNavMessages: string;
  providerNavProfile: string;
  providerNavSettings: string;
  clientNavMissions: string;
  roleLoadingTitle: string;
  roleLoadingSubtitle: string;
  profileErrorTitle: string;
  profileErrorRetry: string;
  profileErrorSignOut: string;
}

export function getSpaceUiLabels(languageCode: string): SpaceUiLabels {
  const normalized = normalizeLanguageCode(languageCode);
  return (
    SUNGA_TRANSLATION_RESOURCES[normalized]?.spaces ??
    SUNGA_TRANSLATION_RESOURCES.fr.spaces
  ) as unknown as SpaceUiLabels;
}
