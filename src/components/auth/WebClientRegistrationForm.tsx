import React, { useRef, useState } from 'react';
import { AlertCircle, Info, User } from 'lucide-react';
import { RegisterFlowCopy } from '../../i18n/registerLocales';
import {
  ClientRegisterFormInput,
  ClientRegisterValidationErrors,
  isClientRegisterSubmittable,
  validateClientRegisterFields,
} from '../../utils/authValidation';
import { WebAuthInput } from '../WebAuthInput';
import { WebPrimaryButton } from '../WebPrimaryButton';
import { LegalConsentModal } from './LegalConsentModal';
import { SelectedAvatarAsset } from './WebAvatarPickerCropper';

export type ClientProfileSubStep = 'you' | 'zone';

interface WebClientRegistrationFormProps {
  /** Conservé optionnellement pour compatibilité avec les appels existants. */
  subStep?: ClientProfileSubStep;
  copy: RegisterFlowCopy;
  value: ClientRegisterFormInput;
  /** Conservé optionnellement pour compatibilité (non exigé côté client). */
  avatar?: SelectedAvatarAsset | null;
  isLoading: boolean;
  noticeMessage: string | null;
  onChangeValue: (next: ClientRegisterFormInput) => void;
  onChangeAvatar?: (next: SelectedAvatarAsset | null) => void;
  onNextSubStep?: () => void;
  onSubmit: (normalizedEmail: string) => void;
}

/**
 * Inscription CLIENT courte et rapide (1 seul écran).
 * Champs strictement limités au parcours client :
 * Prénom, Nom, Email, Mot de passe, Confirmation, Acceptation des CGU.
 * Aucun champ métier, spécialité, expérience, tarif, portfolio ou justificatif.
 */
export const WebClientRegistrationForm: React.FC<
  WebClientRegistrationFormProps
> = ({ copy, value, isLoading, noticeMessage, onChangeValue, onSubmit }) => {
  const [errors, setErrors] = useState<ClientRegisterValidationErrors>({});
  const [legalDoc, setLegalDoc] = useState<'cgu' | 'privacy' | null>(null);
  const submittingRef = useRef(false);

  const clearError = (field: keyof ClientRegisterValidationErrors) => {
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: undefined }));
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoading || submittingRef.current) return;

    const result = validateClientRegisterFields(value);
    if (!result.isValid) {
      setErrors(result.errors);
      return;
    }

    setErrors({});
    submittingRef.current = true;
    try {
      onSubmit(result.normalizedEmail);
    } finally {
      window.setTimeout(() => {
        submittingRef.current = false;
      }, 600);
    }
  };

  const canSubmit = isClientRegisterSubmittable(value) && !isLoading;

  return (
    <form
      onSubmit={handleFormSubmit}
      noValidate
      data-testid="client-registration-form"
      className="flex flex-1 flex-col font-['Manrope',sans-serif]"
    >
      <h2 className="text-[24px] font-bold leading-tight text-[#151515] dark:text-[#FFFFFF]">
        Créer mon compte client
      </h2>
      <p className="mt-1.5 mb-6 text-[15px] leading-6 text-[#6E6E6E] dark:text-[#9CA3AF]">
        Rapide et gratuit pour trouver des prestataires à Kinshasa.
      </p>

      <div className="grid grid-cols-1 gap-x-3 sm:grid-cols-2">
        <WebAuthInput
          label="Prénom"
          leftIcon={
            <User className="h-[22px] w-[22px] text-[#1C2229] dark:text-[#F3F4F6]" />
          }
          value={value.firstName}
          onChange={(firstName) => {
            onChangeValue({ ...value, firstName });
            clearError('firstName');
          }}
          placeholder="Ex. Grâce"
          autoComplete="given-name"
          error={errors.firstName}
        />

        <WebAuthInput
          label="Nom"
          leftIcon={
            <User className="h-[22px] w-[22px] text-[#1C2229] dark:text-[#F3F4F6]" />
          }
          value={value.lastName}
          onChange={(lastName) => {
            onChangeValue({ ...value, lastName });
            clearError('lastName');
          }}
          placeholder="Ex. Kabila"
          autoComplete="family-name"
          error={errors.lastName}
        />
      </div>

      <WebAuthInput
        label="Adresse e-mail"
        isEmail
        value={value.email}
        onChange={(email) => {
          onChangeValue({ ...value, email });
          clearError('email');
        }}
        placeholder="exemple@domaine.com"
        autoComplete="email"
        error={errors.email}
      />

      <WebAuthInput
        label="Mot de passe"
        isPassword
        value={value.password}
        onChange={(password) => {
          onChangeValue({ ...value, password });
          clearError('password');
          clearError('confirmPassword');
        }}
        placeholder="8 caractères minimum"
        autoComplete="new-password"
        error={errors.password}
      />

      <WebAuthInput
        label="Confirmer le mot de passe"
        isPassword
        value={value.confirmPassword}
        onChange={(confirmPassword) => {
          onChangeValue({ ...value, confirmPassword });
          clearError('confirmPassword');
        }}
        placeholder="Retapez le mot de passe"
        autoComplete="new-password"
        error={errors.confirmPassword}
      />

      <div className="mt-2 mb-5">
        <label className="flex min-h-[44px] cursor-pointer items-start gap-3">
          <input
            type="checkbox"
            checked={value.acceptedTerms}
            onChange={(e) => {
              onChangeValue({ ...value, acceptedTerms: e.target.checked });
              clearError('acceptedTerms');
            }}
            className="mt-1 h-5 w-5 shrink-0 cursor-pointer accent-[#FF7A00]"
          />
          <span className="text-[14px] leading-5 text-[#4A4A4A] dark:text-[#D1D5DB]">
            J&apos;accepte les{' '}
            <button
              type="button"
              onClick={() => setLegalDoc('cgu')}
              className="cursor-pointer font-semibold text-[#FF7A00] underline underline-offset-2"
            >
              Conditions d&apos;utilisation
            </button>{' '}
            et la{' '}
            <button
              type="button"
              onClick={() => setLegalDoc('privacy')}
              className="cursor-pointer font-semibold text-[#FF7A00] underline underline-offset-2"
            >
              Politique de confidentialité
            </button>{' '}
            de SUNGA.
          </span>
        </label>

        {errors.acceptedTerms ? (
          <p
            role="alert"
            className="mt-1.5 flex items-center gap-1.5 text-[13px] font-medium text-[#C62828] dark:text-[#FCA5A5]"
          >
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{errors.acceptedTerms}</span>
          </p>
        ) : null}
      </div>

      {noticeMessage ? (
        <div
          role="status"
          aria-live="polite"
          className="mb-4 flex items-start gap-2.5 rounded-xl bg-[#FFF8F2] dark:bg-[#241B14] px-3.5 py-3 text-[14px] leading-5 text-[#151515] dark:text-[#FFFFFF]"
        >
          <Info
            className="mt-0.5 h-[18px] w-[18px] shrink-0 text-[#FF7A00]"
            aria-hidden="true"
          />
          <span>{noticeMessage}</span>
        </div>
      ) : null}

      <div className="mt-auto pt-4">
        <WebPrimaryButton
          label={copy.clientSubmitLabel}
          disabled={!canSubmit}
          loading={isLoading}
          loadingLabel="Création..."
        />
      </div>

      <LegalConsentModal docType={legalDoc} onClose={() => setLegalDoc(null)} />
    </form>
  );
};
