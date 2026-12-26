import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  BadgeCheck,
  Briefcase,
  ImageOff,
  MapPin,
  MessageCircle,
  RefreshCw,
  User,
} from 'lucide-react';
import { SupabaseChatClientLike } from '../../chat/supabaseChatAdapter';
import {
  formatProviderServicePrice,
  ProviderQueryClient,
} from '../../services/providerService';
import {
  resolvePublicProfileByCodeWithClient,
  ResolvedPublicProfile,
  savePendingPublicProfileReturn,
  signPublicProfileMediaPath,
} from '../../services/publicProfileShareService';
import {
  getSupabaseClient,
  getSungaAvatarPublicUrl,
  isSupabaseConfigured,
} from '../../services/supabaseClient';
import { SungaLoader } from '../SungaLoader';
import { ProviderPublicProfileView } from './ProviderPublicProfileView';

interface PublicProfileRouteViewProps {
  code: string;
  viewerUserId?: string | null;
  isAuthenticated: boolean;
  onBackHome: () => void;
  onRequireLogin: () => void;
  onStartChatWithProvider?: (provider: { providerId: string; displayName: string }) => void;
  initialResolved?: ResolvedPublicProfile | null;
}

interface SignedMediaEntry {
  url: string | null;
  loading: boolean;
  unavailable: boolean;
  retried: boolean;
}

export const PublicProfileRouteView: React.FC<PublicProfileRouteViewProps> = ({
  code,
  viewerUserId = null,
  isAuthenticated,
  onBackHome,
  onRequireLogin,
  onStartChatWithProvider,
  initialResolved = null,
}) => {
  const [status, setStatus] = useState<
    | 'loading'
    | 'found'
    | 'invalid_code'
    | 'not_found'
    | 'unavailable'
    | 'login_required'
    | 'unconfigured'
    | 'error'
  >(initialResolved ? 'found' : 'loading');
  const [profile, setProfile] = useState<ResolvedPublicProfile | null>(initialResolved);
  const [message, setMessage] = useState<string>('');
  const [reloadTick, setReloadTick] = useState(0);

  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [coverUrl, setCoverUrl] = useState<string | null>(null);
  const [signedMedia, setSignedMedia] = useState<Record<string, SignedMediaEntry>>({});
  const avatarRetriedRef = useRef(false);
  const coverRetriedRef = useRef(false);

  const getQueryClient = useCallback((): ProviderQueryClient | null => {
    if (!isSupabaseConfigured()) return null;
    return getSupabaseClient() as unknown as ProviderQueryClient | null;
  }, []);

  useEffect(() => {
    if (initialResolved) return;
    let active = true;
    setStatus('loading');
    const client = isSupabaseConfigured()
      ? (getSupabaseClient() as unknown as SupabaseChatClientLike | null)
      : null;

    void resolvePublicProfileByCodeWithClient({
      client,
      code,
      isAuthenticated,
      skipDedup: reloadTick > 0,
    }).then((outcome) => {
      if (!active) return;
      if (outcome.status === 'found') {
        setProfile(outcome.profile);
        setStatus('found');
      } else {
        setProfile(null);
        setMessage(outcome.message);
        setStatus(outcome.status);
      }
    });

    return () => {
      active = false;
    };
  }, [code, isAuthenticated, initialResolved, reloadTick]);

  // Résoudre avatar, couverture et médias approuvés (URLs signées 3600s pour le bucket privé)
  useEffect(() => {
    if (!profile || profile.providerId) return;
    let active = true;
    avatarRetriedRef.current = false;
    coverRetriedRef.current = false;
    const client = getQueryClient();

    if (profile.avatarPath) {
      const trimmed = profile.avatarPath.trim();
      if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
        setAvatarUrl(trimmed);
      } else if (trimmed.includes('sunga-avatars')) {
        setAvatarUrl(getSungaAvatarPublicUrl(trimmed));
      } else {
        void signPublicProfileMediaPath(client, trimmed).then((res) => {
          if (!active) return;
          setAvatarUrl(res.url ?? getSungaAvatarPublicUrl(trimmed));
        });
      }
    } else {
      setAvatarUrl(null);
    }

    if (profile.coverImagePath) {
      void signPublicProfileMediaPath(client, profile.coverImagePath).then((res) => {
        if (!active) return;
        setCoverUrl(res.url);
      });
    } else {
      setCoverUrl(null);
    }

    const mediaList = profile.media ?? [];
    if (mediaList.length > 0) {
      const initial: Record<string, SignedMediaEntry> = {};
      for (const item of mediaList) {
        initial[item.id] = { url: null, loading: true, unavailable: false, retried: false };
      }
      setSignedMedia(initial);

      mediaList.forEach((item) => {
        void signPublicProfileMediaPath(client, item.objectPath).then((res) => {
          if (!active) return;
          setSignedMedia((prev) => ({
            ...prev,
            [item.id]: {
              url: res.url,
              loading: false,
              unavailable: res.isUnavailable || !res.url,
              retried: false,
            },
          }));
        });
      });
    } else {
      setSignedMedia({});
    }

    return () => {
      active = false;
    };
  }, [profile, getQueryClient]);

  const handleRefreshMediaItem = async (id: string, objectPath: string, isManual = false) => {
    const current = signedMedia[id];
    if (!isManual && current?.retried) {
      setSignedMedia((prev) => ({
        ...prev,
        [id]: { url: null, loading: false, unavailable: true, retried: true },
      }));
      return;
    }

    setSignedMedia((prev) => ({
      ...prev,
      [id]: { url: null, loading: true, unavailable: false, retried: true },
    }));
    const res = await signPublicProfileMediaPath(getQueryClient(), objectPath);
    setSignedMedia((prev) => ({
      ...prev,
      [id]: {
        url: res.url,
        loading: false,
        unavailable: res.isUnavailable || !res.url,
        retried: true,
      },
    }));
  };

  const handleGatedAction = (authedAction?: () => void) => {
    if (!isAuthenticated || !viewerUserId) {
      if (typeof window !== 'undefined') {
        savePendingPublicProfileReturn(window.location.pathname);
      }
      onRequireLogin();
      return;
    }
    authedAction?.();
  };

  if (status === 'loading') {
    return (
      <div className="min-h-dvh w-full bg-[#FFFFFF] font-['Manrope',sans-serif] dark:bg-[#151515]">
        <SungaLoader variant="screen" label="Chargement du profil SUNGA..." />
      </div>
    );
  }

  if (status !== 'found' || !profile) {
    const heading =
      status === 'login_required'
        ? 'Connexion requise'
        : status === 'invalid_code'
          ? 'Lien de profil invalide'
          : status === 'not_found'
            ? 'Profil introuvable'
            : status === 'error'
              ? 'Erreur de chargement'
              : 'Profil SUNGA indisponible';

    return (
      <main className="flex min-h-dvh w-full flex-col items-center justify-center bg-[#FFFFFF] px-6 text-center font-['Manrope',sans-serif] text-[#151515] dark:bg-[#151515] dark:text-[#FFFFFF]">
        <AlertCircle className="h-9 w-9 text-[#FF7A00]" aria-hidden="true" />
        <h1 className="mt-4 text-[1.25rem] font-extrabold">{heading}</h1>
        <p className="mt-2 max-w-sm text-[0.875rem] leading-relaxed text-[#6E6E6E] dark:text-[#A3A3A3]">
          {message || 'Ce profil est introuvable ou temporairement indisponible.'}
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
          {status === 'login_required' ? (
            <button
              type="button"
              onClick={() => handleGatedAction()}
              className="min-h-[44px] cursor-pointer rounded-full bg-[#FF7A00] px-6 py-2 text-[0.875rem] font-bold text-[#FFFFFF] hover:bg-[#E86E00]"
            >
              Se connecter
            </button>
          ) : null}
          {status === 'error' ? (
            <button
              type="button"
              onClick={() => setReloadTick((prev) => prev + 1)}
              className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-full bg-[#FF7A00] px-6 py-2 text-[0.875rem] font-bold text-[#FFFFFF] hover:bg-[#E86E00]"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>Réessayer</span>
            </button>
          ) : null}
          <button
            type="button"
            onClick={onBackHome}
            className="min-h-[44px] cursor-pointer rounded-full border border-[#E5E5E5] bg-[#FFFFFF] px-6 py-2 text-[0.875rem] font-semibold text-[#151515] hover:border-[#FF7A00] dark:border-[#2E2E2E] dark:bg-[#1E1E1E] dark:text-[#FFFFFF]"
          >
            Retour à SUNGA
          </button>
        </div>
      </main>
    );
  }

  const locationLabel = [profile.neighborhood, profile.commune, profile.city]
    .filter(Boolean)
    .join(', ');
  const activeServices = profile.services ?? [];
  const approvedMedia = profile.media ?? [];
  const fullNameLine = [profile.firstName, profile.lastName].filter(Boolean).join(' ');

  return (
    <div className="min-h-dvh w-full bg-[#FFFFFF] font-['Manrope',sans-serif] text-[#151515] dark:bg-[#151515] dark:text-[#FFFFFF]">
      <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-[#EFEFED] bg-[#FFFFFF]/95 px-4 py-3 backdrop-blur-sm dark:border-[#242422] dark:bg-[#151515]/95">
        <button
          type="button"
          onClick={onBackHome}
          aria-label="Retour à SUNGA"
          className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[#F6F6F6] text-[#151515] hover:bg-[#ECECE9] dark:bg-[#242422] dark:text-[#FFFFFF]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        </button>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[0.9375rem] font-extrabold">{profile.displayName}</p>
          <p className="truncate text-[0.75rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
            {profile.accountType === 'provider'
              ? 'Profil prestataire SUNGA'
              : 'Profil client SUNGA'}
          </p>
        </div>
        {!isAuthenticated ? (
          <button
            type="button"
            onClick={() => handleGatedAction()}
            className="min-h-[38px] shrink-0 cursor-pointer rounded-full bg-[#FF7A00] px-4 py-1.5 text-[0.8125rem] font-bold text-[#FFFFFF] hover:bg-[#E86E00]"
          >
            Connexion
          </button>
        ) : null}
      </header>

      {profile.accountType === 'provider' && profile.providerId ? (
        <ProviderPublicProfileView
          mode="visitor"
          providerId={profile.providerId}
          viewerUserId={viewerUserId}
          seedProfile={{
            providerId: profile.providerId,
            displayName: profile.displayName,
            commune: profile.commune,
            neighborhood: profile.neighborhood,
            avatarPath: profile.avatarPath,
            bio: profile.bio,
            yearsExperience: profile.yearsExperience,
            isVerified: profile.isVerified,
            verificationBadgeStatus: profile.isVerified ? 'verified' : 'unverified',
            minPrice: profile.minPrice,
            maxPrice: profile.maxPrice,
            currency: profile.currency,
          }}
          onRequireLogin={() => handleGatedAction()}
          onStartChat={() =>
            handleGatedAction(() => {
              if (profile.providerId && onStartChatWithProvider) {
                onStartChatWithProvider({
                  providerId: profile.providerId,
                  displayName: profile.displayName,
                });
              }
            })
          }
          onRequestMission={() =>
            handleGatedAction(() => {
              if (profile.providerId && onStartChatWithProvider) {
                onStartChatWithProvider({
                  providerId: profile.providerId,
                  displayName: profile.displayName,
                });
              }
            })
          }
        />
      ) : profile.accountType === 'provider' ? (
        <main className="mx-auto flex w-full max-w-2xl flex-col pb-14">
          {/* Couverture facultative (signée 3600s) */}
          {coverUrl ? (
            <div className="h-44 w-full overflow-hidden bg-[#151515] sm:h-52">
              <img
                src={coverUrl}
                alt={`Couverture de ${profile.displayName}`}
                className="h-full w-full object-cover"
                onError={() => {
                  if (!coverRetriedRef.current && profile.coverImagePath) {
                    coverRetriedRef.current = true;
                    void signPublicProfileMediaPath(
                      getQueryClient(),
                      profile.coverImagePath,
                    ).then((res) => setCoverUrl(res.url));
                  } else {
                    setCoverUrl(null);
                  }
                }}
              />
            </div>
          ) : null}

          <div className="flex flex-col items-center px-6 pt-10 text-center">
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt={profile.displayName}
                className="h-24 w-24 rounded-full object-cover ring-2 ring-[#FF7A00]"
                onError={() => {
                  if (!avatarRetriedRef.current && profile.avatarPath) {
                    avatarRetriedRef.current = true;
                    void signPublicProfileMediaPath(
                      getQueryClient(),
                      profile.avatarPath,
                    ).then((res) => setAvatarUrl(res.url));
                  } else {
                    setAvatarUrl(null);
                  }
                }}
              />
            ) : (
              <div className="flex h-24 w-24 items-center justify-center rounded-full bg-[#151515] text-[1.75rem] font-extrabold text-[#FFFFFF] ring-2 ring-[#FF7A00]">
                {profile.initials}
              </div>
            )}

            <h1 className="mt-5 inline-flex items-center gap-1.5 text-[1.5rem] font-extrabold">
              <span>{profile.displayName}</span>
              {profile.isVerified ? (
                <BadgeCheck
                  className="h-5 w-5 shrink-0 text-[#1D9BF0]"
                  aria-label="Badge vérifié SUNGA"
                />
              ) : null}
            </h1>
            {fullNameLine && fullNameLine.toLowerCase() !== profile.displayName.toLowerCase() ? (
              <p className="mt-0.5 text-[0.875rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
                {fullNameLine}
              </p>
            ) : null}
            <p className="mt-1 inline-flex items-center gap-1.5 text-[0.875rem] font-semibold text-[#6E6E6E] dark:text-[#A3A3A3]">
              <Briefcase className="h-4 w-4 text-[#FF7A00]" aria-hidden="true" />
              <span>
                Prestataire SUNGA
                {profile.yearsExperience !== null
                  ? ` · ${profile.yearsExperience} an${profile.yearsExperience > 1 ? 's' : ''} d’expérience`
                  : ''}
              </span>
            </p>
            {locationLabel ? (
              <p className="mt-2 inline-flex items-center gap-1.5 text-[0.875rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
                <MapPin className="h-4 w-4 text-[#FF7A00]" aria-hidden="true" />
                <span>{locationLabel}</span>
              </p>
            ) : null}
            {profile.bio ? (
              <p className="mt-4 max-w-lg text-[0.9375rem] leading-relaxed text-[#4A4A48] dark:text-[#C7C7C2]">
                {profile.bio}
              </p>
            ) : null}
            {profile.minPrice !== null || profile.maxPrice !== null ? (
              <p className="mt-4 text-[0.9375rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
                Tarif indicatif :{' '}
                {formatProviderServicePrice(
                  profile.minPrice,
                  profile.maxPrice,
                  profile.currency,
                )}
              </p>
            ) : null}

            <button
              type="button"
              onClick={() => handleGatedAction()}
              className="mt-7 inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-full bg-[#FF7A00] px-6 py-2.5 text-[0.875rem] font-bold text-[#FFFFFF] hover:bg-[#E86E00]"
            >
              <MessageCircle className="h-4 w-4" aria-hidden="true" />
              <span>{isAuthenticated ? 'Contacter sur SUNGA' : 'Se connecter pour contacter'}</span>
            </button>
          </div>

          {/* Services actifs (affichés uniquement si renvoyés par la RPC) */}
          {activeServices.length > 0 ? (
            <section className="mt-10 border-t border-[#EFEFED] px-6 pt-7 dark:border-[#242422]">
              <h2 className="text-[1.0625rem] font-extrabold text-[#151515] dark:text-[#FFFFFF]">
                Services proposés
              </h2>
              <ul className="mt-4 divide-y divide-[#EFEFED] dark:divide-[#242422]">
                {activeServices.map((svc, idx) => (
                  <li key={`${svc.title}-${idx}`} className="py-3.5">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <span className="text-[0.9375rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
                        {svc.title}
                      </span>
                      <span className="text-[0.875rem] font-bold text-[#FF7A00]">
                        {formatProviderServicePrice(
                          svc.priceFrom,
                          svc.priceTo,
                          svc.currency,
                        )}
                      </span>
                    </div>
                    {svc.description ? (
                      <p className="mt-1 text-[0.875rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
                        {svc.description}
                      </p>
                    ) : null}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {/* Réalisations approuvées & visibles (URLs signées 3600s + retry si expirée) */}
          {approvedMedia.length > 0 ? (
            <section className="mt-8 border-t border-[#EFEFED] px-6 pt-7 dark:border-[#242422]">
              <h2 className="text-[1.0625rem] font-extrabold text-[#151515] dark:text-[#FFFFFF]">
                Réalisations
              </h2>
              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
                {approvedMedia.map((item) => {
                  const state = signedMedia[item.id];
                  return (
                    <figure
                      key={item.id}
                      className="overflow-hidden rounded-2xl bg-[#F5F5F7] dark:bg-[#1E1E20]"
                    >
                      {state?.loading ? (
                        <div className="flex aspect-square items-center justify-center">
                          <SungaLoader variant="inline" label="Chargement..." />
                        </div>
                      ) : state?.url && !state.unavailable ? (
                        item.mediaType === 'video' ? (
                          <video
                            src={state.url}
                            controls
                            preload="metadata"
                            className="aspect-square w-full bg-[#151515] object-cover"
                            onError={() =>
                              void handleRefreshMediaItem(item.id, item.objectPath)
                            }
                          />
                        ) : (
                          <img
                            src={state.url}
                            alt={item.caption || 'Réalisation SUNGA'}
                            className="aspect-square w-full object-cover"
                            onError={() =>
                              void handleRefreshMediaItem(item.id, item.objectPath)
                            }
                          />
                        )
                      ) : (
                        <div className="flex aspect-square flex-col items-center justify-center gap-2 px-3 text-center">
                          <ImageOff className="h-6 w-6 text-[#8E8E93]" aria-hidden="true" />
                          <span className="text-[12px] text-[#6E6E6E] dark:text-[#A3A3A3]">
                            Média indisponible
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              void handleRefreshMediaItem(item.id, item.objectPath, true)
                            }
                            className="cursor-pointer rounded-full bg-[#FF7A00] px-3 py-1 text-[11px] font-bold text-[#FFFFFF]"
                          >
                            Réessayer
                          </button>
                        </div>
                      )}
                      {item.caption ? (
                        <figcaption className="truncate px-2.5 py-2 text-[12px] text-[#4A4A48] dark:text-[#C7C7C2]">
                          {item.caption}
                        </figcaption>
                      ) : null}
                    </figure>
                  );
                })}
              </div>
            </section>
          ) : null}
        </main>
      ) : (
        <main className="mx-auto flex max-w-md flex-col items-center px-6 py-14 text-center">
          <div className="flex h-24 w-24 items-center justify-center rounded-full bg-[#151515] text-[1.75rem] font-extrabold text-[#FFFFFF] ring-2 ring-[#FF7A00]">
            {profile.initials}
          </div>
          <h1 className="mt-5 text-[1.5rem] font-extrabold">{profile.displayName}</h1>
          <p className="mt-1 inline-flex items-center gap-1.5 text-[0.875rem] font-semibold text-[#6E6E6E] dark:text-[#A3A3A3]">
            <User className="h-4 w-4 text-[#FF7A00]" aria-hidden="true" />
            <span>Client SUNGA</span>
          </p>
          {locationLabel ? (
            <p className="mt-2 inline-flex items-center gap-1.5 text-[0.875rem] text-[#6E6E6E] dark:text-[#A3A3A3]">
              <MapPin className="h-4 w-4 text-[#FF7A00]" aria-hidden="true" />
              <span>{locationLabel}</span>
            </p>
          ) : null}

          <button
            type="button"
            onClick={() => handleGatedAction()}
            className="mt-8 inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-full bg-[#FF7A00] px-6 py-2.5 text-[0.875rem] font-bold text-[#FFFFFF] hover:bg-[#E86E00]"
          >
            <MessageCircle className="h-4 w-4" aria-hidden="true" />
            <span>{isAuthenticated ? 'Contacter sur SUNGA' : 'Se connecter pour contacter'}</span>
          </button>
        </main>
      )}
    </div>
  );
};
