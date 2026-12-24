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

const FR_SPACE_LABELS: SpaceUiLabels = {
  clientSpaceBadge: 'SUNGA Client',
  providerSpaceBadge: 'SUNGA Prestataire',
  providerNavDashboard: 'Tableau pro',
  providerNavServices: 'Prestations',
  providerNavMissions: 'Missions',
  providerNavMessages: 'Messages',
  providerNavProfile: 'Profil pro',
  providerNavSettings: 'Paramètres',
  clientNavMissions: 'Mes demandes',
  roleLoadingTitle: 'Vérification de votre espace SUNGA...',
  roleLoadingSubtitle: 'Chargement sécurisé de votre profil et de vos autorisations.',
  profileErrorTitle: 'Impossible de vérifier votre type de compte',
  profileErrorRetry: 'Réessayer',
  profileErrorSignOut: 'Se déconnecter',
};

const EN_SPACE_LABELS: SpaceUiLabels = {
  clientSpaceBadge: 'SUNGA Client',
  providerSpaceBadge: 'SUNGA Provider',
  providerNavDashboard: 'Dashboard',
  providerNavServices: 'Services',
  providerNavMissions: 'Missions',
  providerNavMessages: 'Messages',
  providerNavProfile: 'Pro profile',
  providerNavSettings: 'Settings',
  clientNavMissions: 'My requests',
  roleLoadingTitle: 'Verifying your SUNGA workspace...',
  roleLoadingSubtitle: 'Securely loading your profile and permissions.',
  profileErrorTitle: 'Unable to verify your account type',
  profileErrorRetry: 'Retry',
  profileErrorSignOut: 'Sign out',
};

const LN_SPACE_LABELS: SpaceUiLabels = {
  ...FR_SPACE_LABELS,
  clientSpaceBadge: 'SUNGA Mosombi',
  providerSpaceBadge: 'SUNGA Mosali',
  providerNavDashboard: 'Esika ya mosali',
  providerNavServices: 'Misala',
  providerNavMissions: 'Misala ya sika',
  providerNavMessages: 'Bamesaje',
  providerNavProfile: 'Profil pro',
  clientNavMissions: 'Masengi na ngai',
  roleLoadingTitle: 'Bozali kotala esika na yo ya SUNGA...',
  roleLoadingSubtitle: 'Bozali kofungola profil na yo na kimia.',
  profileErrorTitle: 'Tokoki kotala lolenge ya kɔnti na yo te',
  profileErrorRetry: 'Meka lisusu',
  profileErrorSignOut: 'Kobima',
};

const SW_SPACE_LABELS: SpaceUiLabels = {
  ...EN_SPACE_LABELS,
  clientSpaceBadge: 'SUNGA Mteja',
  providerSpaceBadge: 'SUNGA Mtoa huduma',
  providerNavDashboard: 'Dashibodi',
  providerNavServices: 'Huduma',
  providerNavMissions: 'Kazi',
  providerNavMessages: 'Ujumbe',
  providerNavProfile: 'Wasifu Pro',
  providerNavSettings: 'Mipangilio',
  clientNavMissions: 'Maombi yangu',
  roleLoadingTitle: 'Inahakiki nafasi yako ya SUNGA...',
  roleLoadingSubtitle: 'Inapakia wasifu wako na ruhusa kwa usalama.',
  profileErrorTitle: 'Imeshindwa kuthibitisha aina ya akaunti yako',
  profileErrorRetry: 'Jaribu tena',
  profileErrorSignOut: 'Ondoka',
};

const SPACE_LABELS_BY_LANGUAGE: Record<string, SpaceUiLabels> = {
  fr: FR_SPACE_LABELS,
  en: EN_SPACE_LABELS,
  ln: LN_SPACE_LABELS,
  sw: SW_SPACE_LABELS,
  kg: FR_SPACE_LABELS,
  lua: FR_SPACE_LABELS,
  es: {
    ...EN_SPACE_LABELS,
    providerNavDashboard: 'Panel Pro',
    providerNavServices: 'Servicios',
    providerNavMissions: 'Misiones',
    providerNavMessages: 'Mensajes',
    providerNavProfile: 'Perfil Pro',
    providerNavSettings: 'Ajustes',
    clientNavMissions: 'Mis solicitudes',
    roleLoadingTitle: 'Verificando tu espacio SUNGA...',
    profileErrorRetry: 'Reintentar',
    profileErrorSignOut: 'Cerrar sesión',
  },
  pt: {
    ...EN_SPACE_LABELS,
    providerNavDashboard: 'Painel Pro',
    providerNavServices: 'Serviços',
    providerNavMissions: 'Missões',
    providerNavMessages: 'Mensagens',
    providerNavProfile: 'Perfil Pro',
    providerNavSettings: 'Definições',
    clientNavMissions: 'Meus pedidos',
    roleLoadingTitle: 'A verificar o seu espaço SUNGA...',
    profileErrorRetry: 'Tentar novamente',
    profileErrorSignOut: 'Terminar sessão',
  },
  ar: {
    ...EN_SPACE_LABELS,
    clientSpaceBadge: 'SUNGA عميل',
    providerSpaceBadge: 'SUNGA مقدم خدمة',
    providerNavDashboard: 'لوحة المهني',
    providerNavServices: 'الخدمات',
    providerNavMissions: 'المهام',
    providerNavMessages: 'الرسائل',
    providerNavProfile: 'الملف المهني',
    providerNavSettings: 'الإعدادات',
    clientNavMissions: 'طلباتي',
    roleLoadingTitle: 'جارٍ التحقق من مساحة SUNGA الخاصة بك...',
    roleLoadingSubtitle: 'تحميل الملف الشخصي والصلاحيات بأمان.',
    profileErrorTitle: 'تعذر التحقق من نوع الحساب',
    profileErrorRetry: 'إعادة المحاولة',
    profileErrorSignOut: 'تسجيل الخروج',
  },
};

export function getSpaceUiLabels(languageCode: string): SpaceUiLabels {
  return SPACE_LABELS_BY_LANGUAGE[languageCode] ?? EN_SPACE_LABELS;
}
