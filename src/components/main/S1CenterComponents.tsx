import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Award,
  Bell,
  Compass,
  CreditCard,
  FileText,
  Layers,
  Lock,
  LogIn,
  LogOut,
  MessageSquare,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Store,
  X,
} from 'lucide-react';
import { UserProfileState } from '../../data/sungaMockData';
import {
  requestEmailOtp,
  signOutSupabase,
  verifyEmailOtp,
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
  getOfferByCode,
  S1_REFERENCE_CATALOG,
  S1AbsenceSettingsRecord,
  S1CatalogOffer,
  S1EligibleContentItem,
  S1OrderRecord,
} from '../../utils/sungaOneRules';
import {
  S1AbsenceMessageScreen,
  S1CatalogScreen,
  S1CreateOrderScreen,
  S1DiscoveryScreen,
  S1Logo,
  S1MyEntitlementsScreen,
  S1NotificationsScreen,
  S1OfferDetailScreen,
  S1OneProductScreen,
  S1OneVerifiedScreen,
  S1OneZralalaScreen,
  S1OrdersHistoryScreen,
  S1PaymentScreen,
  S1SkeletonLoader,
} from '../s1';

export type S1ScreenId =
  | 'discovery'
  | 'catalog'
  | 'detail'
  | 'create_order'
  | 'payment'
  | 'orders'
  | 'entitlements'
  | 'one_product'
  | 'one_verified'
  | 'one_zralala'
  | 'absence'
  | 'notifications';

interface S1CenterScreenProps {
  profile: UserProfileState;
  onClose: () => void;
  onUpdateProfile?: (next: UserProfileState) => void;
  initialScreen?: S1ScreenId;
}

export const WebS1CenterScreen: React.FC<S1CenterScreenProps> = ({
  profile,
  onClose,
  initialScreen = 'discovery',
}) => {
  const [activeScreen, setActiveScreen] = useState<S1ScreenId>(initialScreen);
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
  const [authOtpCode, setAuthOtpCode] = useState('');
  const [authOtpSent, setAuthOtpSent] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);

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
  const notifications = snapshot?.notifications ?? [];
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
        title: `${profile.providerDetails.mainProfession} — Carte principale`,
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
        subtitle: 'Vidéo de présentation professionnelle',
      });
    }
    profile.providerDetails.portfolioLabels.forEach((label, index) => {
      items.push({
        id: `portfolio-${index + 1}`,
        title: label,
        mediaType: 'photo',
        mediaUrl: '/assets/sunga/prov-2-photo.svg',
        subtitle: 'Réalisation publiée sur votre profil',
      });
    });
    return items;
  }, [profile]);

  const openOfferDetails = (offer: S1CatalogOffer) => {
    setSelectedOffer(offer);
    setActiveScreen('detail');
  };

  const openCreateOrder = (offer: S1CatalogOffer) => {
    setSelectedOffer(offer);
    setOrderError(null);
    setActiveScreen('create_order');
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
    setActiveScreen('payment');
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
      setVerifFeedback(res.errorMessage || 'Échec du dépôt de dossier.');
      return;
    }
    setVerifFeedback(
      "Dossier transmis avec succès. Son statut est « En attente d'examen » par l'équipe SUNGA.",
    );
    await loadSnapshot();
  };

  const handleSaveAbsence = async (settings: S1AbsenceSettingsRecord) => {
    setIsSavingAbsence(true);
    setAbsenceError(null);
    setAbsenceSuccess(null);
    const res = await saveAbsenceSettings(settings);
    setIsSavingAbsence(false);

    if (!res.success) {
      setAbsenceError(res.errorMessage || "Échec de l'enregistrement serveur.");
      return;
    }
    setAbsenceSuccess(
      "Paramètres du message d'absence enregistrés sur Supabase.",
    );
    await loadSnapshot();
  };

  const handleRequestSupabaseOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSigningIn(true);
    setAuthError(null);
    const res = await requestEmailOtp({
      email: authEmail,
      shouldCreateUser: false,
    });
    setIsSigningIn(false);
    if (!res.success) {
      setAuthError(res.errorMessage || "Impossible d'envoyer le code OTP par email.");
      return;
    }
    setAuthOtpSent(true);
  };

  const handleVerifySupabaseOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSigningIn(true);
    setAuthError(null);
    const res = await verifyEmailOtp({
      email: authEmail,
      token: authOtpCode,
    });
    setIsSigningIn(false);
    if (!res.success) {
      setAuthError(res.errorMessage || 'Code OTP invalide ou expiré.');
      return;
    }
    setShowAuthForm(false);
    setAuthOtpSent(false);
    setAuthOtpCode('');
    await loadSnapshot();
  };

  const handleSupabaseLogout = async () => {
    await signOutSupabase();
    await loadSnapshot();
  };

  const navItems: { id: S1ScreenId; label: string; icon: typeof Compass }[] = [
    { id: 'discovery', label: 'Découverte', icon: Compass },
    { id: 'catalog', label: 'Catalogue', icon: Store },
    { id: 'entitlements', label: 'Mes avantages', icon: Award },
    { id: 'one_product', label: 'ONE PRODUCT', icon: Sparkles },
    { id: 'one_verified', label: 'ONE VERIFIED', icon: ShieldCheck },
    { id: 'one_zralala', label: 'ONE ZRALALA', icon: Layers },
    { id: 'absence', label: 'Absence', icon: MessageSquare },
    { id: 'orders', label: 'Commandes', icon: FileText },
    { id: 'payment', label: 'Paiement', icon: CreditCard },
    { id: 'notifications', label: 'Notifications', icon: Bell },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#000000]/65 p-0 sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="s1-center-title"
        className="flex max-h-[95dvh] w-full max-w-5xl flex-col overflow-hidden rounded-t-[24px] border-[1.5px] border-[#D9D9D9] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#0D1322] text-[#000000] dark:text-[#FFFFFF] shadow-[0_20px_50px_rgba(0,0,0,0.35)] sm:rounded-[24px]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* En-tête officiel SUNGA ONE */}
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#D9D9D9] dark:border-[#2D3748] bg-[#000000] px-5 py-4 text-[#FFFFFF]">
          <div className="flex items-center gap-3">
            <S1Logo size="lg" variant="icon" />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2
                  id="s1-center-title"
                  className="text-[1.125rem] sm:text-[1.25rem] font-bold uppercase tracking-wider text-[#FFFFFF]"
                >
                  SUNGA ONE
                </h2>
                <span className="rounded bg-[#FF7900] px-2 py-0.5 text-[0.6875rem] font-bold text-[#FFFFFF]">
                  Espace Pro Kinshasa
                </span>
              </div>
              <p className="text-[0.8125rem] text-[#CBD5E1]">
                Plus de visibilité, plus de confiance, plus d&apos;opportunités
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {snapshot?.isConnected ? (
              snapshot.isAuthenticated ? (
                <button
                  type="button"
                  onClick={handleSupabaseLogout}
                  className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl border border-[#334155] bg-[#1E293B] px-3 py-1.5 text-[0.75rem] font-bold text-[#FFFFFF] hover:border-[#FF7900]"
                >
                  <LogOut className="h-3.5 w-3.5 text-[#FF7900]" aria-hidden="true" />
                  <span className="hidden sm:inline">{snapshot.userEmail || 'Connecté'}</span>
                  <span className="sm:hidden">Déconnexion</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowAuthForm((v) => !v)}
                  className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl bg-[#FF7900] px-3 py-1.5 text-[0.75rem] font-bold text-[#FFFFFF] hover:bg-[#FF922E]"
                >
                  <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Connexion Supabase</span>
                </button>
              )
            ) : null}

            <button
              type="button"
              onClick={() => void loadSnapshot()}
              aria-label="Actualiser les données SUNGA ONE"
              className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl border border-[#334155] bg-[#FFFFFF]/10 text-[#FFFFFF] hover:border-[#FF7900]"
            >
              <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Fermer SUNGA ONE"
              className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl border border-[#334155] bg-[#FFFFFF]/10 text-[#FFFFFF] hover:border-[#FF7900] hover:bg-[#FF7900]"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </header>

        {/* Garde d'autorisation stricte : Clients exclus de la gestion commerciale Prestataire */}
        {!isProviderAllowed ? (
          <div className="flex-1 overflow-y-auto p-6">
            <div className="mx-auto max-w-xl rounded-2xl border-[1.5px] border-[#FF7900] bg-[#FFF4EA] dark:bg-[#191A24] p-6 space-y-4">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#000000] text-[#FF7900]">
                  <Lock className="h-6 w-6" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="text-[1.125rem] font-bold text-[#000000] dark:text-[#FFFFFF]">
                    Espace réservé aux comptes Prestataire
                  </h3>
                  <p className="text-[0.875rem] text-[#4D4D4D] dark:text-[#CBD5E1]">
                    SUNGA ONE concerne uniquement la visibilité et la vérification des prestataires.
                  </p>
                </div>
              </div>
              <p className="text-[0.9375rem] leading-relaxed text-[#000000] dark:text-[#E2E8F0]">
                En tant que compte Client, la consultation des profils, la recherche de prestataires,
                la messagerie et le contact restent entièrement gratuits et sans limitation.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[46px] w-full cursor-pointer rounded-xl bg-[#FF7900] px-4 py-2.5 text-[0.9375rem] font-bold text-[#FFFFFF]"
              >
                Revenir à mon espace Client gratuit
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Navigation des 12 écrans SUNGA ONE */}
            <nav
              aria-label="Navigation SUNGA ONE"
              className="flex gap-2 overflow-x-auto border-b border-[#D9D9D9] dark:border-[#2D3748] bg-[#F2F2F2] dark:bg-[#121829] px-4 py-2.5 scrollbar-none"
            >
              {navItems.map((tab) => {
                const active =
                  activeScreen === tab.id ||
                  (tab.id === 'catalog' && activeScreen === 'detail') ||
                  (tab.id === 'orders' && activeScreen === 'create_order');
                const Icon = tab.icon;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveScreen(tab.id)}
                    className={`flex shrink-0 min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-[0.8125rem] font-bold transition-colors ${
                      active
                        ? 'bg-[#FF7900] text-[#FFFFFF]'
                        : 'border border-[#D9D9D9] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#1E293B] text-[#000000] dark:text-[#FFFFFF] hover:border-[#FF7900]'
                    }`}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </nav>

            {/* Contenu principal défilant */}
            <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-6">
              {/* Formulaire de connexion Supabase par Email + code OTP 6 chiffres */}
              {showAuthForm && snapshot?.isConnected && !snapshot.isAuthenticated ? (
                <form
                  onSubmit={authOtpSent ? handleVerifySupabaseOtp : handleRequestSupabaseOtp}
                  className="rounded-2xl border-[1.5px] border-[#FF7900] bg-[#FFF4EA]/50 dark:bg-[#191A24] p-4 space-y-3"
                >
                  <p className="text-[0.9375rem] font-bold text-[#000000] dark:text-[#FFFFFF]">
                    Connexion Supabase par email (code à 6 chiffres)
                  </p>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <input
                      type="email"
                      required
                      disabled={authOtpSent}
                      value={authEmail}
                      onChange={(e) => setAuthEmail(e.target.value)}
                      placeholder="Email du compte prestataire"
                      className="min-h-[44px] rounded-xl border border-[#D9D9D9] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#121829] px-3 text-[0.875rem] text-[#000000] dark:text-[#FFFFFF]"
                    />
                    {authOtpSent ? (
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        required
                        value={authOtpCode}
                        onChange={(e) =>
                          setAuthOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))
                        }
                        placeholder="Code OTP (6 chiffres)"
                        className="min-h-[44px] rounded-xl border border-[#D9D9D9] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#121829] px-3 font-mono text-[0.9375rem] font-bold tracking-[0.25em] text-[#000000] dark:text-[#FFFFFF]"
                      />
                    ) : null}
                  </div>
                  {authError ? (
                    <p className="text-[0.8125rem] font-bold text-[#B91C1C]">
                      {authError}
                    </p>
                  ) : null}
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="submit"
                      disabled={isSigningIn}
                      className="min-h-[44px] cursor-pointer rounded-xl bg-[#FF7900] px-4 py-2 text-[0.875rem] font-bold text-[#FFFFFF]"
                    >
                      {isSigningIn
                        ? 'Traitement...'
                        : authOtpSent
                          ? 'Vérifier le code'
                          : 'Envoyer le code par email'}
                    </button>
                    {authOtpSent ? (
                      <button
                        type="button"
                        onClick={() => {
                          setAuthOtpSent(false);
                          setAuthOtpCode('');
                          setAuthError(null);
                        }}
                        className="min-h-[44px] cursor-pointer rounded-xl border border-[#D9D9D9] px-4 py-2 text-[0.875rem] font-bold"
                      >
                        Modifier l&apos;email
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => setShowAuthForm(false)}
                      className="min-h-[44px] cursor-pointer rounded-xl border border-[#D9D9D9] px-4 py-2 text-[0.875rem] font-bold"
                    >
                      Annuler
                    </button>
                  </div>
                </form>
              ) : null}

              {/* Alerte honnête si la clé publique Supabase n'est pas encore configurée */}
              {snapshot?.configError ? (
                <div
                  role="status"
                  className="flex items-start gap-2.5 rounded-2xl border border-[#FF7900] bg-[#FFF4EA] dark:bg-[#FF7900]/15 p-4 text-[0.875rem] text-[#000000] dark:text-[#FFFFFF]"
                >
                  <ShieldAlert
                    className="mt-0.5 h-5 w-5 shrink-0 text-[#FF7900]"
                    aria-hidden="true"
                  />
                  <span>{snapshot.configError}</span>
                </div>
              ) : null}

              {loadError ? (
                <div
                  role="alert"
                  className="flex items-center justify-between gap-3 rounded-2xl border border-[#EF4444] bg-[#EF4444]/10 p-4 text-[0.875rem] font-medium text-[#B91C1C] dark:text-[#FCA5A5]"
                >
                  <div className="flex items-center gap-2">
                    <AlertCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
                    <span>{loadError}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void loadSnapshot()}
                    className="cursor-pointer rounded-lg bg-[#B91C1C] px-3 py-1.5 text-[0.75rem] font-bold text-[#FFFFFF]"
                  >
                    Réessayer
                  </button>
                </div>
              ) : null}

              {verifFeedback ? (
                <div
                  role="status"
                  className="rounded-xl border border-[#FF7900] bg-[#FFF4EA] dark:bg-[#FF7900]/15 px-4 py-3 text-[0.875rem] font-medium text-[#000000] dark:text-[#FFFFFF]"
                >
                  {verifFeedback}
                </div>
              ) : null}

              {isLoading ? (
                <S1SkeletonLoader lines={4} />
              ) : (
                <>
                  {/* Écran 1 : Découverte SUNGA ONE */}
                  {activeScreen === 'discovery' ? (
                    <S1DiscoveryScreen
                      catalog={catalog}
                      onDiscoverOffer={openOfferDetails}
                      onChooseOffer={openCreateOrder}
                      onOpenCatalog={() => setActiveScreen('catalog')}
                    />
                  ) : null}

                  {/* Écran 2 : Catalogue des offres */}
                  {activeScreen === 'catalog' ? (
                    <S1CatalogScreen
                      catalog={catalog}
                      onDiscoverOffer={openOfferDetails}
                      onChooseOffer={openCreateOrder}
                    />
                  ) : null}

                  {/* Écran 3 : Détails d'une offre */}
                  {activeScreen === 'detail' ? (
                    <S1OfferDetailScreen
                      offer={selectedOffer}
                      onBack={() => setActiveScreen('catalog')}
                      onSubscribe={openCreateOrder}
                    />
                  ) : null}

                  {/* Écran 4 : Création d'une commande */}
                  {activeScreen === 'create_order' ? (
                    <S1CreateOrderScreen
                      offer={selectedOffer}
                      eligibleContents={eligibleContents}
                      isSubmitting={isSubmittingOrder}
                      errorMessage={orderError}
                      onBack={() => setActiveScreen('detail')}
                      onConfirmCreateOrder={handleConfirmCreateOrder}
                    />
                  ) : null}

                  {/* Écran 5 : Paiement */}
                  {activeScreen === 'payment' ? (
                    <S1PaymentScreen
                      pendingOrder={activePendingOrder}
                      onRefreshStatus={() => void loadSnapshot()}
                      onGoToOrders={() => setActiveScreen('orders')}
                    />
                  ) : null}

                  {/* Écran 6 : Historique des commandes */}
                  {activeScreen === 'orders' ? (
                    <S1OrdersHistoryScreen
                      orders={orders}
                      onRefresh={() => void loadSnapshot()}
                      onPayOrder={(order) => {
                        setActivePendingOrder(order);
                        setActiveScreen('payment');
                      }}
                    />
                  ) : null}

                  {/* Écran 7 : Mes avantages SUNGA ONE */}
                  {activeScreen === 'entitlements' ? (
                    <S1MyEntitlementsScreen
                      entitlements={entitlements}
                      orders={orders}
                      verificationRequest={verificationRequest}
                      onGoToCatalog={() => setActiveScreen('catalog')}
                    />
                  ) : null}

                  {/* Écran 8 : Gestion de ONE PRODUCT */}
                  {activeScreen === 'one_product' ? (
                    <S1OneProductScreen
                      accountType={profile.accountType}
                      offer={getOfferByCode('one_product', catalog)}
                      eligibleContents={eligibleContents}
                      entitlements={entitlements}
                      orders={orders}
                      onStartOrderForContent={openCreateOrder}
                    />
                  ) : null}

                  {/* Écran 9 : Gestion de ONE VERIFIED */}
                  {activeScreen === 'one_verified' ? (
                    <S1OneVerifiedScreen
                      accountType={profile.accountType}
                      offer={getOfferByCode('one_verified', catalog)}
                      entitlements={entitlements}
                      verificationRequest={verificationRequest}
                      isSubmitting={isSubmittingVerif}
                      onOrderVerified={openCreateOrder}
                      onSubmitDossier={handleSubmitDossier}
                    />
                  ) : null}

                  {/* Écran 10 : Gestion de ONE ZRALALA */}
                  {activeScreen === 'one_zralala' ? (
                    <S1OneZralalaScreen
                      accountType={profile.accountType}
                      zralalaOffer={getOfferByCode('one_zralala', catalog)}
                      productOffer={getOfferByCode('one_product', catalog)}
                      entitlements={entitlements}
                      orders={orders}
                      onOrderZralala={openCreateOrder}
                      onCreatePromoCampaign={openCreateOrder}
                      onGoToVerified={() => setActiveScreen('one_verified')}
                      onGoToAbsence={() => setActiveScreen('absence')}
                    />
                  ) : null}

                  {/* Écran 11 : Configuration du message d'absence */}
                  {activeScreen === 'absence' ? (
                    <S1AbsenceMessageScreen
                      accountType={profile.accountType}
                      entitlements={entitlements}
                      initialSettings={absenceSettings}
                      isSaving={isSavingAbsence}
                      errorMessage={absenceError}
                      successMessage={absenceSuccess}
                      onSaveSettings={handleSaveAbsence}
                      onGoToZralala={() => setActiveScreen('one_zralala')}
                    />
                  ) : null}

                  {/* Écran 12 : Notifications SUNGA ONE */}
                  {activeScreen === 'notifications' ? (
                    <S1NotificationsScreen notifications={notifications} />
                  ) : null}
                </>
              )}
            </div>
          </>
        )}

        {/* Pied de page modal */}
        <footer className="border-t border-[#D9D9D9] dark:border-[#2D3748] bg-[#F2F2F2] dark:bg-[#121829] px-5 py-3 text-center text-[0.75rem] font-medium text-[#737373] dark:text-[#94A3B8]">
          SUNGA ONE (S1) · Infrastructure commerciale connectée à Supabase · 1 USD = 3 000 FC
        </footer>
      </div>
    </div>
  );
};
