import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Mail,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { SungaFadeIn, SungaLoader } from '../SungaLoader';
import { User } from '@supabase/supabase-js';
import {
  clearPendingRegistrationDraft,
  loadPendingRegistrationDraft,
  resolveAuthenticatedAccountRegistration,
  SignedInProfileSnapshot,
} from '../../services/registrationService';
import {
  confirmEmailFromCallback,
  resendSignupConfirmationEmail,
} from '../../services/supabaseClient';
import { isValidEmail, validateEmailInput } from '../../utils/authValidation';
import { WebBrandHeader } from '../WebBrandHeader';
import { WebGlassCard } from '../WebGlassCard';
import { RegisterSuccessSeed } from '../WebRegisterScreen';
import { classifySystemError, useSystemState } from '../../systemStates';

interface WebAuthCallbackScreenProps {
  onConfirmedIntoExistingProfile: (
    snapshot: SignedInProfileSnapshot,
    user: User,
  ) => void;
  onConfirmedNewProfile: (seed: RegisterSuccessSeed) => void;
  onNavigateToLogin: (prefillEmail?: string) => void;
}

type CallbackPhase = 'verifying' | 'finalizing' | 'error';

export const WebAuthCallbackScreen: React.FC<WebAuthCallbackScreenProps> = ({
  onConfirmedIntoExistingProfile,
  onConfirmedNewProfile,
  onNavigateToLogin,
}) => {
  const [phase, setPhase] = useState<CallbackPhase>('verifying');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [confirmedUser, setConfirmedUser] = useState<User | null>(null);
  const { showState, clearState } = useSystemState();

  // Renvoi d'e-mail en cas de lien expiré ou invalide
  const [resendEmail, setResendEmail] = useState<string>(() => {
    const draft = loadPendingRegistrationDraft();
    return draft?.email ?? '';
  });
  const [resendLoading, setResendLoading] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [resendFeedback, setResendFeedback] = useState<string | null>(null);
  const [resendError, setResendError] = useState<string | null>(null);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  const completeVerifiedUserFlow = async (user: User, skipAvatar = false) => {
    setConfirmedUser(user);
    setPhase('finalizing');
    setErrorMessage(null);

    const userEmail = (user.email ?? '').trim().toLowerCase();
    const matchingDraft = loadPendingRegistrationDraft(userEmail || undefined);

    const resolution = await resolveAuthenticatedAccountRegistration({
      userId: user.id,
      email: userEmail,
      userMetadata: (user.user_metadata ?? {}) as Record<string, unknown>,
      draft: matchingDraft,
      skipAvatar,
      clearDraftOnSuccess: clearPendingRegistrationDraft,
    });

    if (resolution.status !== 'ready' || !resolution.snapshot) {
      setErrorMessage(
        resolution.errorMessage ||
          resolution.failure?.message ||
          'Votre e-mail est confirmé, mais la création du profil a été interrompue. Cliquez sur Réessayer.',
      );
      setPhase('error');
      return;
    }

    if (typeof window !== 'undefined') {
      window.history.replaceState({}, '', '/');
    }

    if (!resolution.wasNewlyFinalized) {
      onConfirmedIntoExistingProfile(resolution.snapshot, user);
      return;
    }

    const snap = resolution.snapshot;
    const payload = resolution.payloadUsed;
    onConfirmedNewProfile({
      authUserId: snap.authUserId,
      preferredLanguage: snap.preferredLanguage,
      accountType: snap.accountType,
      lastName: snap.lastName || payload?.lastName || '',
      middleName: '',
      firstName: snap.firstName || payload?.firstName || '',
      displayName: snap.providerProfile?.displayName || payload?.displayName,
      email: snap.email || userEmail,
      commune: snap.commune || payload?.commune || '',
      quartier: snap.quartier || payload?.quartier || '',
      avatarPath: snap.avatarPath,
      avatarPublicUrl: snap.avatarPublicUrl,
      category: payload?.category ?? null,
      deferredCategory: null,
      bio: snap.providerProfile?.bio ?? payload?.bio,
      yearsExperience:
        snap.providerProfile?.yearsExperience ?? payload?.yearsExperience ?? null,
      minPrice: snap.providerProfile?.minPrice ?? payload?.minPrice ?? null,
      maxPrice: snap.providerProfile?.maxPrice ?? payload?.maxPrice ?? null,
      serviceAreas: payload?.serviceAreas ?? [],
      warnings: resolution.warnings,
    });
  };

  useEffect(() => {
    let active = true;

    void confirmEmailFromCallback().then((result) => {
      if (!active) return;
      if (
        result.success &&
        result.session?.access_token &&
        result.user?.email_confirmed_at
      ) {
        void completeVerifiedUserFlow(result.user);
        return;
      }
      setPhase('error');
      const fallbackMsg =
        result.errorMessage ||
        'Ce lien de confirmation est invalide ou a expiré.';
      setErrorMessage(fallbackMsg);
      if (
        result.errorCode === 'otp_expired' ||
        result.errorCode === 'flow_state_expired'
      ) {
        showState('code_expired', {
          targetEmail: resendEmail || undefined,
          onPrimary: () => clearState('code_expired'),
          secondaryLabel: 'Retour à la connexion',
          onSecondary: () => {
            clearState('code_expired');
            onNavigateToLogin(resendEmail || undefined);
          },
        });
      }
    });

    return () => {
      active = false;
    };
  }, []);

  const handleResendLink = async (e: React.FormEvent) => {
    e.preventDefault();
    setResendFeedback(null);
    setResendError(null);

    const check = validateEmailInput(resendEmail);
    if (!check.isValid) {
      setResendError(check.error ?? 'Adresse e-mail invalide.');
      return;
    }

    setResendLoading(true);
    try {
      const res = await resendSignupConfirmationEmail({
        email: check.normalizedEmail,
      });
      if (!res.success) {
        const msg =
          res.errorMessage ||
          "Impossible de renvoyer l'e-mail de confirmation.";
        setResendError(msg);
        const classified = classifySystemError(msg, { scope: 'auth' });
        if (classified.kind === 'system_state' && classified.stateId === 'rate_limited') {
          showState('rate_limited', {
            retryAfterSeconds: classified.retryAfterSeconds ?? 60,
            onPrimary: () => clearState('rate_limited'),
          });
        }
        return;
      }
      setResendCooldown(60);
      setResendFeedback(
        `Un nouveau lien de confirmation vient d'être envoyé à ${check.normalizedEmail}.`,
      );
    } finally {
      setResendLoading(false);
    }
  };

  return (
    <main className="relative z-10 mx-auto flex w-full max-w-[500px] flex-col items-center">
      <WebBrandHeader showTagline={false} />

      <WebGlassCard maxWidthClass="max-w-[500px]">
        {phase === 'verifying' || phase === 'finalizing' ? (
          <SungaLoader
            variant="screen"
            label={
              phase === 'verifying'
                ? 'Vérification de votre lien e-mail...'
                : 'Finalisation de votre espace SUNGA...'
            }
          />
        ) : (
          <SungaFadeIn className="py-2">
            <div className="mb-4 text-center">
              <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#FEF2F2] text-[#C62828]">
                <AlertCircle className="h-7 w-7" aria-hidden="true" />
              </div>
              <h1 className="text-[1.375rem] font-bold text-[#151515] dark:text-[#FFFFFF]">
                {confirmedUser
                  ? 'Finalisation du profil interrompue'
                  : 'Lien de confirmation expiré ou invalide'}
              </h1>
              <p className="mt-2 text-[0.9375rem] leading-6 text-[#4A4A4A] dark:text-[#CBD5E1]">
                {errorMessage ||
                  'Ce lien ne permet pas de confirmer votre session. Demandez un nouvel e-mail ci-dessous.'}
              </p>
            </div>

            {confirmedUser ? (
              <div className="mb-5 space-y-2.5">
                <button
                  type="button"
                  onClick={() => void completeVerifiedUserFlow(confirmedUser, false)}
                  className="flex min-h-[50px] w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-[#FF7A00] px-5 font-bold text-[#FFFFFF] hover:bg-[#E86E00]"
                >
                  <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                  <span>Réessayer la création du profil</span>
                </button>
                <button
                  type="button"
                  onClick={() => void completeVerifiedUserFlow(confirmedUser, true)}
                  className="flex min-h-[46px] w-full cursor-pointer items-center justify-center rounded-2xl border-[1.5px] border-[#E5E5E5] dark:border-[#2E2E2E] px-5 text-[0.9375rem] font-bold text-[#151515] dark:text-[#FFFFFF] hover:border-[#FF7A00]"
                >
                  Continuer sans photo de profil
                </button>
              </div>
            ) : (
              <form onSubmit={handleResendLink} className="mt-5 space-y-3" noValidate>
                <div>
                  <label
                    htmlFor="callback-resend-email"
                    className="mb-1.5 block text-[0.875rem] font-bold text-[#151515] dark:text-[#FFFFFF]"
                  >
                    Recevoir un nouveau lien de confirmation
                  </label>
                  <div className="flex min-h-[50px] items-center rounded-2xl border-[1.5px] border-[#E5E5E5] dark:border-[#2E2E2E] bg-[#FFFFFF] dark:bg-[#121A2C] px-3.5">
                    <Mail
                      className="mr-2.5 h-5 w-5 shrink-0 text-[#6E6E6E]"
                      aria-hidden="true"
                    />
                    <input
                      id="callback-resend-email"
                      type="email"
                      value={resendEmail}
                      onChange={(e) => setResendEmail(e.target.value)}
                      placeholder="exemple@domaine.com"
                      className="w-full bg-transparent text-[0.9375rem] text-[#151515] dark:text-[#FFFFFF] focus:outline-none"
                    />
                  </div>
                </div>

                {resendFeedback ? (
                  <div
                    role="status"
                    className="flex items-start gap-2 rounded-xl border border-[#FF7A00] bg-[#FF7A00]/10 p-3 text-[0.875rem] text-[#151515] dark:text-[#FFFFFF]"
                  >
                    <CheckCircle2
                      className="mt-0.5 h-4 w-4 shrink-0 text-[#FF7A00]"
                      aria-hidden="true"
                    />
                    <span>{resendFeedback}</span>
                  </div>
                ) : null}

                {resendError ? (
                  <p
                    role="alert"
                    className="text-[0.875rem] font-medium text-[#C62828] dark:text-[#FCA5A5]"
                  >
                    {resendError}
                  </p>
                ) : null}

                <button
                  type="submit"
                  disabled={
                    resendLoading || resendCooldown > 0 || !isValidEmail(resendEmail)
                  }
                  className="flex min-h-[50px] w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-[#FF7A00] px-5 font-bold text-[#FFFFFF] hover:bg-[#E86E00] disabled:cursor-not-allowed disabled:opacity-55"
                >
                  {resendLoading ? (
                    <SungaLoader variant="button" />
                  ) : (
                    <RefreshCw className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>
                    {resendCooldown > 0
                      ? `Renvoyer l'e-mail (${resendCooldown} s)`
                      : "Renvoyer l'e-mail"}
                  </span>
                </button>
              </form>
            )}

            <button
              type="button"
              onClick={() => {
                if (typeof window !== 'undefined') {
                  window.history.replaceState({}, '', '/');
                }
                onNavigateToLogin(resendEmail || undefined);
              }}
              className="mt-4 flex min-h-[46px] w-full cursor-pointer items-center justify-center rounded-2xl border-[1.5px] border-[#E5E5E5] dark:border-[#2E2E2E] px-5 text-[0.9375rem] font-bold text-[#151515] dark:text-[#FFFFFF] hover:border-[#FF7A00]"
            >
              Retour à la connexion
            </button>
          </SungaFadeIn>
        )}
      </WebGlassCard>
    </main>
  );
};
