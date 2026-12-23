import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ChevronRight,
  Clock,
  Code,
  FileText,
  Lock,
  LogIn,
  LogOut,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { UserProfileState } from '../../data/sungaMockData';
import {
  signInWithEmailPassword,
  signOutSupabase,
} from '../../services/supabaseClient';
import {
  createSungaOneOrder,
  fetchSungaOneSnapshot,
  S1BackendSnapshot,
  saveAbsenceSettings,
  submitVerificationDossier,
} from '../../services/sungaOneService';
import {
  canAccessSungaOneProviderFeatures,
  canCreatePromotionCampaign,
  canSubmitVerificationRequest,
  formatS1DualPrice,
  getOfferByCode,
  getZralalaSummary,
  isDateStillValid,
  S1_FIXED_USD_TO_FC_RATE,
  S1_ORDER_STATUS_LABELS,
  S1_PAYMENT_NOT_CONFIGURED_MESSAGE,
  S1_PAYMENT_PROVIDERS,
  S1_REFERENCE_CATALOG,
  S1_VERIFICATION_STATUS_LABELS,
  S1AbsenceSettingsRecord,
  S1CatalogOffer,
  S1EligibleContentItem,
  S1EntitlementRecord,
  S1NotificationItem,
  S1OrderRecord,
  S1OrderStatus,
} from '../../utils/sungaOneRules';
import { S1Logo } from '../S1Logo';
import { S1Badge } from '../S1Badge';
import { VerifiedBlueBadge } from '../VerifiedBlueBadge';
import { S1SkeletonLoader } from '../s1/S1SkeletonLoader';
import { S1CreateOrderScreen, S1PaymentScreen } from '../s1/S1OrderAndPaymentViews';
import {
  S1OneVerifiedScreen,
  S1OneProductScreen,
  S1OneZralalaScreen,
  S1AbsenceMessageScreen,
} from '../s1/S1EntitlementsAndToolsViews';

export type S1FintechSpaceId = 'apercu' | 'offres' | 'activite' | 'services_pro';
export type S1FintechSubView =
  | 'apercu_home'
  | 'offres_list'
  | 'offer_detail'
  | 'create_order'
  | 'payment_pay'
  | 'activite_list'
  | 'services_list'
  | 'one_product_mgr'
  | 'one_verified_mgr'
  | 'one_zralala_mgr'
  | 'absence_mgr'
  | 'notifications';

export type S1ScreenId = S1FintechSubView;

interface S1CenterScreenProps {
  profile: UserProfileState;
  onClose: () => void;
  onUpdateProfile?: (next: UserProfileState) => void;
  initialScreen?: S1FintechSubView;
}

export const WebS1CenterScreen: React.FC<S1CenterScreenProps> = ({
  profile,
  onClose,
  initialScreen = 'apercu_home',
}) => {
  const init = initialScreen as string;
  const initialSpace: S1FintechSpaceId =
    init === 'offres_list' || init === 'offer_detail' || init === 'create_order' || init === 'one_product_mgr' || init === 'one_verified_mgr' || init === 'one_zralala_mgr' || init === 'catalog'
      ? 'offres'
      : init === 'payment_pay' || init === 'payments_hub' || init === 'activite_list' || init === 'orders_history' || init === 'payment' || init === 'orders'
        ? 'activite'
        : init === 'services_list' || init === 'absence_mgr' || init === 'absence' || init === 'entitlements'
          ? 'services_pro'
          : 'apercu';

  const [activeSpace, setActiveSpace] = useState<S1FintechSpaceId>(initialSpace);
  const [subView, setSubView] = useState<S1FintechSubView>(
    init === 'discovery' ? 'apercu_home' : init === 'entitlements' ? 'services_list' : (initialScreen as S1FintechSubView),
  );
  const [selectedOffer, setSelectedOffer] = useState<S1CatalogOffer>(
    S1_REFERENCE_CATALOG[0],
  );
  const [activePendingOrder, setActivePendingOrder] = useState<S1OrderRecord | null>(
    null,
  );

  const [snapshot, setSnapshot] = useState<S1BackendSnapshot | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [isSubmittingOrder, setIsSubmittingOrder] = useState(false);
  const [orderError, setOrderError] = useState<string | null>(null);

  const [isSubmittingVerif, setIsSubmittingVerif] = useState(false);
  const [verifFeedback, setVerifFeedback] = useState<string | null>(null);

  const [isSavingAbsence, setIsSavingAbsence] = useState(false);
  const [absenceError, setAbsenceError] = useState<string | null>(null);
  const [absenceSuccess, setAbsenceSuccess] = useState<string | null>(null);

  const [showAuthForm, setShowAuthForm] = useState(false);
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [showTechDiagnostics, setShowTechDiagnostics] = useState(false);

  const isProviderAllowed = canAccessSungaOneProviderFeatures(profile.accountType);

  const loadSnapshot = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const next = await fetchSungaOneSnapshot();
      setSnapshot(next);
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : 'Impossible de contacter le serveur SUNGA ONE.',
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSnapshot();
  }, [loadSnapshot]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const catalog = snapshot?.catalog ?? S1_REFERENCE_CATALOG;
  const orders = snapshot?.orders ?? [];
  const entitlements = snapshot?.entitlements ?? [];
  const absenceSettings = snapshot?.absenceSettings ?? {
    enabled: false,
    message: '',
    availableFrom: null,
    availableUntil: null,
    updatedAt: null,
  };
  const verificationRequest = snapshot?.verificationRequest ?? {
    status: 'not_submitted' as const,
    professionalName: `${profile.firstName} ${profile.lastName}`.trim(),
    mainActivity: profile.providerDetails.mainProfession,
    description: profile.providerDetails.description,
  };

  const eligibleContents: readonly S1EligibleContentItem[] = useMemo(() => {
    const items: S1EligibleContentItem[] = [
      {
        id: 'profile-main-card',
        title: `${profile.providerDetails.mainProfession} — Profil`,
        mediaType: profile.providerDetails.promotionMediaType === 'video' ? 'video' : 'photo',
        mediaUrl: profile.providerDetails.promotionMediaUrl || '/assets/sunga/prov-2-photo.svg',
        subtitle: `${profile.commune} · ${profile.quartier}`,
      },
    ];
    if (profile.providerDetails.videoDemoLabel) {
      items.push({
        id: 'profile-video-intro',
        title: profile.providerDetails.videoDemoLabel,
        mediaType: 'video',
        mediaUrl: profile.providerDetails.promotionMediaUrl || '/assets/sunga/prov-2-photo.svg',
        subtitle: 'Vidéo de présentation',
      });
    }
    return items;
  }, [profile]);

  const openOfferDetails = (offer: S1CatalogOffer) => {
    setSelectedOffer(offer);
    setSubView('offer_detail');
  };

  const openCreateOrder = (offer: S1CatalogOffer) => {
    setSelectedOffer(offer);
    setOrderError(null);
    setSubView('create_order');
  };

  const handleConfirmCreateOrder = async (payload: {
    offer: S1CatalogOffer;
    currency: 'USD' | 'FC';
    targetContent?: S1EligibleContentItem;
    idempotencyKey: string;
  }) => {
    setIsSubmittingOrder(true);
    setOrderError(null);
    const res = await createSungaOneOrder({
      offerCode: payload.offer.code,
      currency: payload.currency,
      targetContentId: payload.targetContent?.id,
      targetContentTitle: payload.targetContent?.title,
      idempotencyKey: payload.idempotencyKey,
    });
    setIsSubmittingOrder(false);

    if (!res.success || !res.order) {
      setOrderError(res.errorMessage || 'Impossible de créer la commande.');
      if (res.requiresAuth) {
        setShowAuthForm(true);
      }
      return;
    }

    setActivePendingOrder(res.order);
    await loadSnapshot();
    setActiveSpace('activite');
    setSubView('payment_pay');
  };

  const handleSubmitDossier = async (input: {
    professionalName: string;
    mainActivity: string;
    description: string;
    identityFile: File | null;
    tradeProofFile: File | null;
    additionalInfo: string;
  }) => {
    setIsSubmittingVerif(true);
    setVerifFeedback(null);
    const res = await submitVerificationDossier({
      professionalName: input.professionalName,
      mainActivity: input.mainActivity,
      description: input.description,
      identityFile: input.identityFile,
      tradeProofFile: input.tradeProofFile,
      additionalInfo: input.additionalInfo,
    });
    setIsSubmittingVerif(false);

    if (!res.success) {
      setVerifFeedback(res.errorMessage || 'Échec du dépôt.');
      return;
    }
    setVerifFeedback('Dossier transmis avec succès. En attente d’examen.');
    await loadSnapshot();
  };

  const handleSaveAbsence = async (settings: S1AbsenceSettingsRecord) => {
    setIsSavingAbsence(true);
    setAbsenceError(null);
    setAbsenceSuccess(null);
    const res = await saveAbsenceSettings(settings);
    setIsSavingAbsence(false);

    if (!res.success) {
      setAbsenceError(res.errorMessage || "Échec de l'enregistrement.");
      return;
    }
    setAbsenceSuccess("Message d'absence enregistré.");
    await loadSnapshot();
  };

  const handleSupabasePasswordSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSigningIn(true);
    setAuthError(null);
    const res = await signInWithEmailPassword({
      email: authEmail,
      password: authPassword,
    });
    setIsSigningIn(false);
    if (!res.success) {
      setAuthError(res.errorMessage || 'Identifiants incorrects.');
      return;
    }
    setShowAuthForm(false);
    setAuthPassword('');
    await loadSnapshot();
  };

  const handleSupabaseLogout = async () => {
    await signOutSupabase();
    await loadSnapshot();
  };

  const spaces: { id: S1FintechSpaceId; label: string; defaultSub: S1FintechSubView }[] = [
    { id: 'apercu', label: 'Aperçu', defaultSub: 'apercu_home' },
    { id: 'offres', label: 'Offres', defaultSub: 'offres_list' },
    { id: 'activite', label: 'Activité', defaultSub: 'activite_list' },
    { id: 'services_pro', label: 'Services Pro', defaultSub: 'services_list' },
  ];

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[#FFFFFF] dark:bg-[#151515] sm:items-center sm:justify-center sm:bg-[#151515]/65 sm:p-4">
      <div className="flex h-full w-full flex-col overflow-hidden bg-[#FFFFFF] dark:bg-[#151515] text-[#151515] dark:text-[#FFFFFF] sm:max-h-[92dvh] sm:max-w-4xl sm:rounded-2xl sm:border sm:border-[#E5E5E5] dark:sm:border-[#2E2E2E] sm:shadow-2xl">
        {/* En-tête épuré et compact (style fintech) */}
        <header className="flex items-center justify-between gap-3 border-b border-[#EFEFEF] dark:border-[#2A2A2A] px-4 sm:px-6 py-3.5 bg-[#FFFFFF] dark:bg-[#151515]">
          <div className="flex items-center gap-2.5 min-w-0">
            <S1Logo size="sm" variant="icon" />
            <div className="min-w-0">
              <h1 className="truncate text-[1rem] sm:text-[1.125rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
                SUNGA ONE
              </h1>
              <p className="truncate text-[0.75rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
                Paiements & Services Pro
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {snapshot?.isConnected && !snapshot.isAuthenticated ? (
              <button
                type="button"
                onClick={() => setShowAuthForm((v) => !v)}
                className="inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-full bg-[#FF7A00] px-3 py-1 text-[0.75rem] font-bold text-[#FFFFFF]"
              >
                <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Connexion</span>
              </button>
            ) : snapshot?.isAuthenticated ? (
              <button
                type="button"
                onClick={handleSupabaseLogout}
                className="inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-full border border-[#E5E5E5] dark:border-[#2E2E2E] px-3 py-1 text-[0.75rem] font-bold text-[#151515] dark:text-[#FFFFFF]"
              >
                <LogOut className="h-3.5 w-3.5 text-[#FF7A00]" aria-hidden="true" />
                <span>Déconnexion</span>
              </button>
            ) : null}

            <button
              type="button"
              onClick={onClose}
              aria-label="Fermer"
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-[#151515] dark:text-[#FFFFFF] hover:bg-[#F5F5F5] dark:hover:bg-[#262626]"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </header>

        {/* Garde d'autorisation stricte */}
        {!isProviderAllowed ? (
          <div className="flex-1 overflow-y-auto p-6">
            <div className="mx-auto max-w-md py-12 text-center space-y-4">
              <Lock className="mx-auto h-10 w-10 text-[#FF7A00]" />
              <h2 className="text-[1.125rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
                Espace réservé aux prestataires
              </h2>
              <p className="text-[0.875rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
                SUNGA ONE gère les services commerciaux et paiements professionnels. Les comptes clients profitent de toutes les recherches et missions gratuitement.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[42px] w-full cursor-pointer rounded-full bg-[#FF7A00] px-4 font-bold text-[#FFFFFF]"
              >
                Retour à l&apos;accueil
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Navigation principale à 3 destinations + Services Pro */}
            <nav
              aria-label="Navigation SUNGA ONE"
              className="flex border-b border-[#EFEFEF] dark:border-[#2A2A2A] px-4 sm:px-6 gap-6 bg-[#FFFFFF] dark:bg-[#151515]"
            >
              {spaces.map((space) => {
                const active = activeSpace === space.id;
                return (
                  <button
                    key={space.id}
                    type="button"
                    onClick={() => {
                      setActiveSpace(space.id);
                      setSubView(space.defaultSub);
                    }}
                    className={`relative min-h-[44px] cursor-pointer py-3 text-[0.875rem] font-bold transition-colors ${
                      active
                        ? 'text-[#FF7A00]'
                        : 'text-[#6E6E6E] dark:text-[#A3A3A3] hover:text-[#151515] dark:hover:text-[#FFFFFF]'
                    }`}
                  >
                    <span>{space.label}</span>
                    {active ? (
                      <span className="absolute bottom-0 start-0 end-0 h-[2px] bg-[#FF7A00]" />
                    ) : null}
                  </button>
                );
              })}
            </nav>

            {/* Contenu principal sans cartes superflues */}
            <div className="flex-1 space-y-6 overflow-y-auto p-4 sm:p-6 pb-16">
              {showAuthForm && snapshot?.isConnected && !snapshot.isAuthenticated ? (
                <form
                  onSubmit={handleSupabasePasswordSignIn}
                  className="space-y-3 rounded-2xl border border-[#FF7A00]/40 bg-[#FFF4EB] dark:bg-[#2B1C11] p-4"
                >
                  <p className="text-[0.875rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
                    Connexion Supabase (e-mail & mot de passe)
                  </p>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <input
                      type="email"
                      required
                      value={authEmail}
                      onChange={(e) => setAuthEmail(e.target.value)}
                      placeholder="E-mail"
                      className="min-h-[40px] rounded-xl border border-[#E5E5E5] bg-[#FFFFFF] px-3 text-[0.875rem] text-[#151515]"
                    />
                    <input
                      type="password"
                      required
                      value={authPassword}
                      onChange={(e) => setAuthPassword(e.target.value)}
                      placeholder="Mot de passe"
                      className="min-h-[40px] rounded-xl border border-[#E5E5E5] bg-[#FFFFFF] px-3 text-[0.875rem] text-[#151515]"
                    />
                  </div>
                  {authError ? <p className="text-[0.75rem] font-bold text-[#B42318]">{authError}</p> : null}
                  <div className="flex gap-2 pt-1">
                    <button
                      type="submit"
                      disabled={isSigningIn}
                      className="min-h-[38px] cursor-pointer rounded-full bg-[#FF7A00] px-4 text-[0.8125rem] font-bold text-[#FFFFFF]"
                    >
                      {isSigningIn ? 'Connexion...' : 'Se connecter'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowAuthForm(false)}
                      className="min-h-[38px] cursor-pointer rounded-full px-3 text-[0.8125rem] font-semibold text-[#6E6E6E]"
                    >
                      Annuler
                    </button>
                  </div>
                </form>
              ) : null}

              {snapshot?.configError ? (
                <div role="status" className="flex items-start gap-2 text-[0.8125rem] text-[#B42318]">
                  <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{snapshot.configError}</span>
                </div>
              ) : null}

              {loadError ? (
                <div role="alert" className="flex items-center justify-between gap-2 text-[0.8125rem] text-[#B42318]">
                  <span>{loadError}</span>
                  <button type="button" onClick={() => void loadSnapshot()} className="font-bold underline cursor-pointer">
                    Réessayer
                  </button>
                </div>
              ) : null}

              {verifFeedback ? (
                <div role="status" className="rounded-xl bg-[#FFF4EB] dark:bg-[#2B1C11] p-3 text-[0.8125rem] font-medium text-[#151515] dark:text-[#FFFFFF]">
                  {verifFeedback}
                </div>
              ) : null}

              {isLoading ? (
                <S1SkeletonLoader lines={3} />
              ) : (
                <>
                  {/* 1. APERÇU */}
                  {subView === 'apercu_home' && activeSpace === 'apercu' ? (
                    <div className="space-y-6">
                      <div className="space-y-1">
                        <h2 className="text-[1.5rem] font-extrabold text-[#151515] dark:text-[#FFFFFF] tracking-tight">
                          SUNGA ONE
                        </h2>
                        <p className="text-[0.9375rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
                          Vos services et paiements.
                        </p>
                      </div>

                      <ul className="divide-y divide-[#EFEFEF] dark:divide-[#2A2A2A]">
                        <li>
                          <button
                            type="button"
                            onClick={() => {
                              setActiveSpace('offres');
                              setSubView('offres_list');
                            }}
                            className="flex w-full cursor-pointer items-center justify-between py-3.5 text-start hover:opacity-75 transition-opacity"
                          >
                            <span className="text-[0.9375rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
                              Découvrir les offres
                            </span>
                            <ChevronRight className="h-4 w-4 text-[#6E6E6E]" aria-hidden="true" />
                          </button>
                        </li>
                        <li>
                          <button
                            type="button"
                            onClick={() => {
                              setActiveSpace('activite');
                              setSubView('activite_list');
                            }}
                            className="flex w-full cursor-pointer items-center justify-between py-3.5 text-start hover:opacity-75 transition-opacity"
                          >
                            <span className="text-[0.9375rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
                              Voir mes paiements
                            </span>
                            <ChevronRight className="h-4 w-4 text-[#6E6E6E]" aria-hidden="true" />
                          </button>
                        </li>
                        <li>
                          <button
                            type="button"
                            onClick={() => {
                              setActiveSpace('activite');
                              setSubView('activite_list');
                            }}
                            className="flex w-full cursor-pointer items-center justify-between py-3.5 text-start hover:opacity-75 transition-opacity"
                          >
                            <span className="text-[0.9375rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
                              Voir mes commandes ({orders.length})
                            </span>
                            <ChevronRight className="h-4 w-4 text-[#6E6E6E]" aria-hidden="true" />
                          </button>
                        </li>
                        <li>
                          <button
                            type="button"
                            onClick={() => {
                              setActiveSpace('services_pro');
                              setSubView('services_list');
                            }}
                            className="flex w-full cursor-pointer items-center justify-between py-3.5 text-start hover:opacity-75 transition-opacity"
                          >
                            <span className="text-[0.9375rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
                              Services Pro & Avantages
                            </span>
                            <ChevronRight className="h-4 w-4 text-[#6E6E6E]" aria-hidden="true" />
                          </button>
                        </li>
                      </ul>
                    </div>
                  ) : null}

                  {/* 2. OFFRES */}
                  {activeSpace === 'offres' && subView === 'offres_list' ? (
                    <div className="space-y-6">
                      <div className="space-y-1">
                        <h2 className="text-[1.375rem] font-extrabold text-[#151515] dark:text-[#FFFFFF]">
                          Catalogue des offres
                        </h2>
                        <p className="text-[0.875rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
                          Mises en avant et abonnements professionnels.
                        </p>
                      </div>

                      <ul className="divide-y divide-[#EFEFEF] dark:divide-[#2A2A2A]">
                        {catalog.map((offer) => (
                          <li key={offer.code} className="py-4">
                            <div className="flex items-start justify-between gap-4">
                              <div className="min-w-0 flex-1 space-y-1">
                                <div className="flex items-baseline gap-2">
                                  <p className="font-bold text-[1rem] text-[#151515] dark:text-[#FFFFFF]">
                                    {offer.name}
                                  </p>
                                  <span className="text-[0.75rem] font-semibold text-[#FF7A00]">
                                    {offer.priceUsd} USD · {offer.priceFc.toLocaleString('fr-FR')} FC
                                  </span>
                                </div>
                                <p className="text-[0.8125rem] text-[#6E6E6E] dark:text-[#A3A3A3] line-clamp-1">
                                  {offer.description}
                                </p>
                              </div>
                              <div className="flex shrink-0 items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => openOfferDetails(offer)}
                                  className="min-h-[36px] cursor-pointer rounded-full border border-[#E5E5E5] dark:border-[#2E2E2E] px-3.5 py-1 text-[0.8125rem] font-semibold text-[#151515] dark:text-[#FFFFFF] hover:border-[#FF7A00]"
                                >
                                  Découvrir
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openCreateOrder(offer)}
                                  className="min-h-[36px] cursor-pointer rounded-full bg-[#FF7A00] px-3.5 py-1 text-[0.8125rem] font-bold text-[#FFFFFF] hover:bg-[#E86E00]"
                                >
                                  Choisir
                                </button>
                              </div>
                            </div>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}

                  {subView === 'offer_detail' ? (
                    <div className="space-y-5">
                      <button
                        type="button"
                        onClick={() => setSubView('offres_list')}
                        className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 text-[0.875rem] font-semibold text-[#151515] dark:text-[#FFFFFF]"
                      >
                        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                        <span>Retour aux offres</span>
                      </button>

                      <div className="space-y-4">
                        <div>
                          <p className="text-[0.75rem] font-bold uppercase tracking-wider text-[#FF7A00]">
                            Détail de l&apos;offre
                          </p>
                          <h2 className="mt-1 text-[1.25rem] font-extrabold text-[#151515] dark:text-[#FFFFFF]">
                            {selectedOffer.name}
                          </h2>
                          <p className="mt-1 text-[1.125rem] font-bold text-[#FF7A00] tabular-nums">
                            {formatS1DualPrice(selectedOffer)} · {selectedOffer.durationLabel}
                          </p>
                        </div>

                        <p className="text-[0.9375rem] leading-relaxed text-[#4A4A4A] dark:text-[#D4D4D4]">
                          {selectedOffer.description}
                        </p>

                        <div className="space-y-2 pt-2">
                          <p className="text-[0.8125rem] font-bold uppercase tracking-wide text-[#151515] dark:text-[#FFFFFF]">
                            Avantages essentiels
                          </p>
                          <ul className="space-y-1.5 text-[0.875rem] text-[#4A4A4A] dark:text-[#D4D4D4]">
                            {selectedOffer.advantages.map((adv) => (
                              <li key={adv}>• {adv}</li>
                            ))}
                          </ul>
                        </div>

                        <div className="pt-4">
                          <button
                            type="button"
                            onClick={() => openCreateOrder(selectedOffer)}
                            className="min-h-[46px] w-full cursor-pointer rounded-full bg-[#FF7A00] px-4 py-2.5 text-[0.9375rem] font-bold text-[#FFFFFF] hover:bg-[#E86E00]"
                          >
                            Créer la commande
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : null}

                  {subView === 'create_order' ? (
                    <S1CreateOrderScreen
                      offer={selectedOffer}
                      eligibleContents={eligibleContents}
                      isSubmitting={isSubmittingOrder}
                      errorMessage={orderError}
                      onBack={() => setSubView('offer_detail')}
                      onConfirmCreateOrder={handleConfirmCreateOrder}
                    />
                  ) : null}

                  {/* 3. ACTIVITÉ (Paiements & Commandes) */}
                  {activeSpace === 'activite' || subView === 'activite_list' ? (
                    <div className="space-y-6">
                      <div className="space-y-1">
                        <h2 className="text-[1.375rem] font-extrabold text-[#151515] dark:text-[#FFFFFF]">
                          Activité
                        </h2>
                        <p className="text-[0.875rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
                          Paiements et commandes SUNGA ONE.
                        </p>
                      </div>

                      {/* Sous-section Paiements */}
                      <div className="space-y-3">
                        <h3 className="text-[1rem] font-bold text-[#151515] dark:text-[#FFFFFF] border-b border-[#EFEFEF] dark:border-[#2A2A2A] pb-2">
                          Paiements RDC & Passerelles
                        </h3>
                        <S1PaymentScreen
                          pendingOrder={activePendingOrder}
                          onRefreshStatus={() => void loadSnapshot()}
                          onGoToOrders={() => {
                            setActiveSpace('activite');
                            setSubView('activite_list');
                          }}
                        />
                      </div>

                      {/* Sous-section Commandes */}
                      <div className="space-y-3 pt-4">
                        <h3 className="text-[1rem] font-bold text-[#151515] dark:text-[#FFFFFF] border-b border-[#EFEFEF] dark:border-[#2A2A2A] pb-2">
                          Commandes ({orders.length})
                        </h3>
                        {orders.length === 0 ? (
                          <p className="text-[0.875rem] text-[#6E6E6E]">Aucune commande active.</p>
                        ) : (
                          <ul className="divide-y divide-[#EFEFEF] dark:divide-[#2A2A2A]">
                            {orders.map((ord) => (
                              <li key={ord.id} className="py-3 flex items-center justify-between gap-3 text-[0.875rem]">
                                <div>
                                  <p className="font-bold text-[#151515] dark:text-[#FFFFFF]">{ord.offerName}</p>
                                  <p className="text-[0.75rem] text-[#6E6E6E]">{ord.orderReference} · {new Date(ord.createdAt).toLocaleDateString('fr-FR')}</p>
                                </div>
                                <div className="text-end">
                                  <p className="font-bold text-[#FF7A00]">
                                    {ord.currency === 'FC' ? `${ord.amountFc.toLocaleString('fr-FR')} FC` : `${ord.amountUsd} USD`}
                                  </p>
                                  <p className="text-[0.75rem] font-semibold text-[#6E6E6E]">{S1_ORDER_STATUS_LABELS[ord.status]}</p>
                                </div>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    </div>
                  ) : null}

                  {subView === 'payment_pay' ? (
                    <S1PaymentScreen
                      pendingOrder={activePendingOrder}
                      onRefreshStatus={() => void loadSnapshot()}
                      onGoToOrders={() => setSubView('activite_list')}
                    />
                  ) : null}

                  {/* 4. SERVICES PRO */}
                  {activeSpace === 'services_pro' || subView === 'services_list' ? (
                    <div className="space-y-6">
                      <div className="space-y-1">
                        <h2 className="text-[1.375rem] font-extrabold text-[#151515] dark:text-[#FFFFFF]">
                          Services Pro
                        </h2>
                        <p className="text-[0.875rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
                          Vérification, avantages et message d&apos;absence.
                        </p>
                      </div>

                      <ul className="divide-y divide-[#EFEFEF] dark:divide-[#2A2A2A]">
                        <li>
                          <button
                            type="button"
                            onClick={() => setSubView('one_verified_mgr')}
                            className="flex w-full cursor-pointer items-center justify-between py-3.5 text-start hover:opacity-75 transition-opacity"
                          >
                            <div>
                              <p className="text-[0.9375rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
                                Vérification professionnelle
                              </p>
                              <p className="text-[0.75rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
                                Statut : {S1_VERIFICATION_STATUS_LABELS[verificationRequest.status]}
                              </p>
                            </div>
                            <ChevronRight className="h-4 w-4 text-[#6E6E6E]" aria-hidden="true" />
                          </button>
                        </li>
                        <li>
                          <button
                            type="button"
                            onClick={() => setSubView('one_product_mgr')}
                            className="flex w-full cursor-pointer items-center justify-between py-3.5 text-start hover:opacity-75 transition-opacity"
                          >
                            <div>
                              <p className="text-[0.9375rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
                                Gestion ONE PRODUCT (24h)
                              </p>
                              <p className="text-[0.75rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
                                Campagnes publicitaires et visibilité
                              </p>
                            </div>
                            <ChevronRight className="h-4 w-4 text-[#6E6E6E]" aria-hidden="true" />
                          </button>
                        </li>
                        <li>
                          <button
                            type="button"
                            onClick={() => setSubView('one_zralala_mgr')}
                            className="flex w-full cursor-pointer items-center justify-between py-3.5 text-start hover:opacity-75 transition-opacity"
                          >
                            <div>
                              <p className="text-[0.9375rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
                                Abonnement ONE ZRALALA
                              </p>
                              <p className="text-[0.75rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
                                Formule professionnelle complète
                              </p>
                            </div>
                            <ChevronRight className="h-4 w-4 text-[#6E6E6E]" aria-hidden="true" />
                          </button>
                        </li>
                        <li>
                          <button
                            type="button"
                            onClick={() => setSubView('absence_mgr')}
                            className="flex w-full cursor-pointer items-center justify-between py-3.5 text-start hover:opacity-75 transition-opacity"
                          >
                            <div>
                              <p className="text-[0.9375rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
                                Message d&apos;absence
                              </p>
                              <p className="text-[0.75rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
                                {absenceSettings.enabled ? 'Actif' : 'Inactif'}
                              </p>
                            </div>
                            <ChevronRight className="h-4 w-4 text-[#6E6E6E]" aria-hidden="true" />
                          </button>
                        </li>
                      </ul>
                    </div>
                  ) : null}

                  {subView === 'one_verified_mgr' ? (
                    <div className="space-y-4">
                      <button
                        type="button"
                        onClick={() => setSubView('services_list')}
                        className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 text-[0.875rem] font-semibold text-[#151515] dark:text-[#FFFFFF]"
                      >
                        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                        <span>Retour Services Pro</span>
                      </button>
                      <S1OneVerifiedScreen
                        accountType={profile.accountType}
                        offer={getOfferByCode('one_verified', catalog)}
                        entitlements={entitlements}
                        verificationRequest={verificationRequest}
                        isSubmitting={isSubmittingVerif}
                        onOrderVerified={openCreateOrder}
                        onSubmitDossier={handleSubmitDossier}
                      />
                    </div>
                  ) : null}

                  {subView === 'one_product_mgr' ? (
                    <div className="space-y-4">
                      <button
                        type="button"
                        onClick={() => setSubView('services_list')}
                        className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 text-[0.875rem] font-semibold text-[#151515] dark:text-[#FFFFFF]"
                      >
                        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                        <span>Retour Services Pro</span>
                      </button>
                      <S1OneProductScreen
                        accountType={profile.accountType}
                        offer={getOfferByCode('one_product', catalog)}
                        eligibleContents={eligibleContents}
                        entitlements={entitlements}
                        orders={orders}
                        onStartOrderForContent={openCreateOrder}
                      />
                    </div>
                  ) : null}

                  {subView === 'one_zralala_mgr' ? (
                    <div className="space-y-4">
                      <button
                        type="button"
                        onClick={() => setSubView('services_list')}
                        className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 text-[0.875rem] font-semibold text-[#151515] dark:text-[#FFFFFF]"
                      >
                        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                        <span>Retour Services Pro</span>
                      </button>
                      <S1OneZralalaScreen
                        accountType={profile.accountType}
                        zralalaOffer={getOfferByCode('one_zralala', catalog)}
                        productOffer={getOfferByCode('one_product', catalog)}
                        entitlements={entitlements}
                        orders={orders}
                        onOrderZralala={openCreateOrder}
                        onCreatePromoCampaign={openCreateOrder}
                        onGoToVerified={() => setSubView('one_verified_mgr')}
                        onGoToAbsence={() => setSubView('absence_mgr')}
                      />
                    </div>
                  ) : null}

                  {subView === 'absence_mgr' ? (
                    <div className="space-y-4">
                      <button
                        type="button"
                        onClick={() => setSubView('services_list')}
                        className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 text-[0.875rem] font-semibold text-[#151515] dark:text-[#FFFFFF]"
                      >
                        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                        <span>Retour Services Pro</span>
                      </button>
                      <S1AbsenceMessageScreen
                        accountType={profile.accountType}
                        entitlements={entitlements}
                        initialSettings={absenceSettings}
                        isSaving={isSavingAbsence}
                        errorMessage={absenceError}
                        successMessage={absenceSuccess}
                        onSaveSettings={handleSaveAbsence}
                        onGoToZralala={() => {
                          setActiveSpace('offres');
                          setSubView('offres_list');
                        }}
                      />
                    </div>
                  ) : null}
                </>
              )}
            </div>
          </>
        )}

        {/* Pied de page discret (sans infos techniques en clair) */}
        <footer className="border-t border-[#EFEFEF] dark:border-[#2A2A2A] px-4 sm:px-6 py-2.5 flex items-center justify-between text-[0.75rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
          <span>SUNGA ONE · Paiements sécurisés</span>
          <button
            type="button"
            onClick={() => setShowTechDiagnostics((v) => !v)}
            className="inline-flex items-center gap-1 text-[0.75rem] font-semibold text-[#FF7A00] hover:underline cursor-pointer"
          >
            <Code className="h-3 w-3" />
            <span>{showTechDiagnostics ? 'Masquer diagnostics' : 'Diagnostics'}</span>
          </button>
        </footer>

        {showTechDiagnostics ? (
          <div className="border-t border-[#EFEFEF] dark:border-[#2A2A2A] bg-[#151515] p-3 text-[0.75rem] text-[#A3A3A3] font-mono">
            <p>Supabase Status: {snapshot?.isConnected ? 'Connecté' : 'Hors ligne'} | Tables: s1_orders, s1_entitlements</p>
          </div>
        ) : null}
      </div>
    </div>
  );
};
