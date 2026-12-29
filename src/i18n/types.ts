export interface SungaBaseTranslations {
  common: Record<string, any>;
  nav: Record<string, any>;
  auth: Record<string, any>;
  home: Record<string, any>;
  search: Record<string, any>;
  chat: Record<string, any>;
  profile: Record<string, any>;
  s1: Record<string, any>;
  settings: Record<string, any>;
  notifications: Record<string, any>;
  appearance: Record<string, any>;
  languageScreen: Record<string, any>;
  report: Record<string, any>;
  about: Record<string, any>;
  support: Record<string, any>;
  [key: string]: any;
}

export interface SungaUiExtension {
  ui: Record<string, any>;
  missions: Record<string, any>;
  spaces: Record<string, any>;
  guard: Record<string, any>;
  video: Record<string, any>;
  [key: string]: any;
}

export interface SungaV1Domains {
  commonV1: Record<string, string>;
  authV1: Record<string, string>;
  missionsV1: Record<string, string>;
  chatV1: Record<string, string>;
  notificationsV1: Record<string, string>;
  settingsV1: Record<string, string>;
  profileV1: Record<string, string>;
  client: Record<string, any>;
  provider: Record<string, any>;
  services: Record<string, any>;
  payments: Record<string, any>;
  sunga_one: Record<string, any>;
  discovery: Record<string, any>;
  errors: Record<string, any>;
  validation: Record<string, any>;
  onboarding: Record<string, any>;
  live: Record<string, any>;
  [key: string]: any;
}

export interface SungaExtraDomains {
  authExtra: Record<string, any>;
  onboardingExtra: Record<string, any>;
  settingsExtra: Record<string, any>;
  notificationsExtra: Record<string, any>;
  supportExtra: Record<string, any>;
  aboutExtra: Record<string, any>;
  providerExtra: Record<string, any>;
  validationExtra: Record<string, any>;
  systemStates: Record<string, any>;
  [key: string]: any;
}

export interface SungaTranslations
  extends SungaBaseTranslations,
    SungaUiExtension,
    SungaV1Domains,
    SungaExtraDomains {
  [key: string]: any;
}
