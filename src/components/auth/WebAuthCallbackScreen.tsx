import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Mail,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { User } from '@supabase/supabase-js';
import {
  buildRegistrationPayloadFromDraftOrUser,
  clearPendingRegistrationDraft,
  fetchSignedInProfileSnapshot,
  finalizeSungaRegistration,
  loadPendingRegistrationDraft,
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

    // 1. Vérifier si le profil existe déjà côté Supabase pour éviter tout doublon lors d'un reclic sur le lien
    const existingSnapshot = await fetchSignedInProfileSnapshot(
      user.id,
      userEmail,
    );

    if (existingSnapshot?.found) {
      clearPendingRegistrationDraft();
      if (typeof window !== 'undefined') {
        window.history.replaceState({}, '', '/');
      }
      onConfirmedIntoExistingProfile(existingSnapshot, user);
      return;
    }

    // 2. Sinon, finaliser de manière idempotente la création du profil (Client ou Prestataire) + photo
    const payload = buildRegistrationPayloadFromDraftOrUser({
      userId: user.id,
      email: userEmail,
      userMetadata: (user.user_metadata ?? {}) as Record<string, unknown>,
      draft: matchingDraft,
    });

    if (skipAvatar) {
      payload.avatar = null;
    }

    const finRes = await finalizeSungaRegistration(payload);
    if (!finRes.success) {
      setErrorMessage(
        finRes.failure?.message ||
          'Votre e-mail est confirmé, mais la création du profil a été interrompue. Cliquez sur Réessayer.',
      );
      setPhase('error');
      return;
    }

    clearPendingRegistrationDraft();
    if (typeof window !== 'undefined') {
      window.history.replaceState({}, '', '/');
    }

    onConfirmedNewProfile({
      authUserId: finRes.authUserId ?? user.id,
      preferredLanguage: payload.preferredLanguage,
      accountType: payload.accountType,
      lastName: payload.lastName,
      middleName: '',
      firstName: payload.firstName,
      displayName: payload.displayName,
      email: userEmail,
      commune: payload.commune,
      quartier: payload.quartier,
      avatarPath: finRes.avatarPath ?? null,
      avatarPublicUrl: finRes.avatarPublicUrl ?? null,
      category: payload.category ?? null,
      deferredCategory: finRes.deferredCategory ?? null,
      bio: payload.bio,
      yearsExperience: payload.yearsExperience ?? null,
      minPrice: payload.minPrice ?? null,
      maxPrice: payload.maxPrice ?? null,
      serviceAreas: payload.serviceAreas ?? [],
      warnings: finRes.warnings,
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
      setErrorMessage(
        result.errorMessage ||
          'Ce lien de confirmation est invalide ou a expiré.',
      );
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
        setResendError(
          res.errorMessage ||
            "Impossible de renvoyer l'e-mail de confirmation.",
        );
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
          <div className="py-6 text-center">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#FF7900]/12 text-[#FF7900]">
              <Loader2 className="h-7 w-7 animate-spin" aria-hidden="true" />
            </div>
            <h1 className="text-[1.375rem] font-bold text-[#000000] dark:text-[#FFFFFF]">
              {phase === 'verifying'
                ? 'Vérification de votre lien e-mail...'
                : 'Finalisation de votre espace SUNGA...'}
            </h1>
            <p className="mt-2 text-[0.9375rem] leading-6 text-[#4D4D4D] dark:text-[#CBD5E1]">
              {phase === 'verifying'
                ? 'Nous validons votre confirmation auprès de Supabase Auth.'
                : 'Votre adresse e-mail est confirmée. Nous préparons votre profil sécurisé.'}
            </p>
          </div>
        ) : (
          <div className="py-2">
            <div className="mb-4 text-center">
              <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#FEF2F2] text-[#C62828]">
                <AlertCircle className="h-7 w-7" aria-hidden="true" />
              </div>
              <h1 className="text-[1.375rem] font-bold text-[#000000] dark:text-[#FFFFFF]">
                {confirmedUser
                  ? 'Finalisation du profil interrompue'
                  : 'Lien de confirmation expiré ou invalide'}
              </h1>
              <p className="mt-2 text-[0.9375rem] leading-6 text-[#4D4D4D] dark:text-[#CBD5E1]">
                {errorMessage ||
                  'Ce lien ne permet pas de confirmer votre session. Demandez un nouvel e-mail ci-dessous.'}
              </p>
            </div>

            {confirmedUser ? (
              <div className="mb-5 space-y-2.5">
                <button
                  type="button"
                  onClick={() => void completeVerifiedUserFlow(confirmedUser, false)}
                  className="flex min-h-[50px] w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-[#FF7900] px-5 font-bold text-[#FFFFFF] hover:bg-[#FF922E]"
                >
                  <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                  <span>Réessayer la création du profil</span>
                </button>
                <button
                  type="button"
                  onClick={() => void completeVerifiedUserFlow(confirmedUser, true)}
                  className="flex min-h-[46px] w-full cursor-pointer items-center justify-center rounded-2xl border-[1.5px] border-[#D9D9D9] dark:border-[#334155] px-5 text-[0.9375rem] font-bold text-[#000000] dark:text-[#FFFFFF] hover:border-[#FF7900]"
                >
                  Continuer sans photo de profil
                </button>
              </div>
            ) : (
              <form onSubmit={handleResendLink} className="mt-5 space-y-3" noValidate>
                <div>
                  <label
                    htmlFor="callback-resend-email"
                    className="mb-1.5 block text-[0.875rem] font-bold text-[#000000] dark:text-[#FFFFFF]"
                  >
                    Recevoir un nouveau lien de confirmation
                  </label>
                  <div className="flex min-h-[50px] items-center rounded-2xl border-[1.5px] border-[#D9D9D9] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#121A2C] px-3.5">
                    <Mail
                      className="mr-2.5 h-5 w-5 shrink-0 text-[#737373]"
                      aria-hidden="true"
                    />
                    <input
                      id="callback-resend-email"
                      type="email"
                      value={resendEmail}
                      onChange={(e) => setResendEmail(e.target.value)}
                      placeholder="exemple@domaine.com"
                      className="w-full bg-transparent text-[0.9375rem] text-[#000000] dark:text-[#FFFFFF] focus:outline-none"
                    />
                  </div>
                </div>

                {resendFeedback ? (
                  <div
                    role="status"
                    className="flex items-start gap-2 rounded-xl border border-[#FF7900] bg-[#FF7900]/10 p-3 text-[0.875rem] text-[#000000] dark:text-[#FFFFFF]"
                  >
                    <CheckCircle2
                      className="mt-0.5 h-4 w-4 shrink-0 text-[#FF7900]"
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
                  className="flex min-h-[50px] w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-[#FF7900] px-5 font-bold text-[#FFFFFF] hover:bg-[#FF922E] disabled:cursor-not-allowed disabled:opacity-55"
                >
                  {resendLoading ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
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
              className="mt-4 flex min-h-[46px] w-full cursor-pointer items-center justify-center rounded-2xl border-[1.5px] border-[#D9D9D9] dark:border-[#334155] px-5 text-[0.9375rem] font-bold text-[#000000] dark:text-[#FFFFFF] hover:border-[#FF7900]"
            >
              Retour à la connexion
            </button>
          </div>
        )}
      </WebGlassCard>
    </main>
  );
};
