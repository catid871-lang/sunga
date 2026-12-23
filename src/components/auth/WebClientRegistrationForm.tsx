import React, { useMemo, useState } from 'react';
import { AlertCircle, Info, User } from 'lucide-react';
import { KINSHASA_COMMUNES } from '../../data/kinshasaCommunes';
import { RegisterFlowCopy } from '../../i18n/registerLocales';
import {
  ClientRegisterFormInput,
  ClientRegisterValidationErrors,
  isClientRegisterSubmittable,
  PASSWORD_MIN_LENGTH,
  validateClientRegisterFields,
  validateEmailInput,
  validatePasswordConfirmation,
  validatePasswordInput,
} from '../../utils/authValidation';
import {
  CommuneDuotoneIcon,
  DistrictDuotoneIcon,
} from '../icons/AuthDuotoneIcons';
import { WebAuthInput, WebSelectOption } from '../WebAuthInput';
import { WebPrimaryButton } from '../WebPrimaryButton';
import { LegalConsentModal } from './LegalConsentModal';
import { SelectedAvatarAsset, WebAvatarPickerCropper } from './WebAvatarPickerCropper';

export type ClientProfileSubStep = 'you' | 'zone';

interface WebClientRegistrationFormProps {
  subStep: ClientProfileSubStep;
  copy: RegisterFlowCopy;
  value: ClientRegisterFormInput;
  avatar: SelectedAvatarAsset | null;
  isLoading: boolean;
  noticeMessage: string | null;
  onChangeValue: (next: ClientRegisterFormInput) => void;
  onChangeAvatar: (next: SelectedAvatarAsset | null) => void;
  onNextSubStep: () => void;
  onSubmit: (normalizedEmail: string) => void;
}

export const WebClientRegistrationForm: React.FC<
  WebClientRegistrationFormProps
> = ({
  subStep,
  copy,
  value,
  avatar,
  isLoading,
  noticeMessage,
  onChangeValue,
  onChangeAvatar,
  onNextSubStep,
  onSubmit,
}) => {
  const [errors, setErrors] = useState<ClientRegisterValidationErrors>({});
  const [legalDoc, setLegalDoc] = useState<'cgu' | 'privacy' | null>(null);

  const communeOptions = useMemo<readonly WebSelectOption[]>(
    () => KINSHASA_COMMUNES.map((c) => ({ id: c.id, label: c.name })),
    [],
  );

  const clearError = (field: keyof ClientRegisterValidationErrors) => {
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: undefined }));
    }
  };

  const canContinueYou =
    value.firstName.trim().length > 0 &&
    value.lastName.trim().length > 0 &&
    value.email.trim().length > 0 &&
    value.password.length >= PASSWORD_MIN_LENGTH &&
    value.confirmPassword.length > 0;

  const handleContinueYou = () => {
    const nextErrors: ClientRegisterValidationErrors = {};
    const emailCheck = validateEmailInput(value.email);
    const passwordCheck = validatePasswordInput(value.password);
    const confirmCheck = validatePasswordConfirmation(
      value.password,
      value.confirmPassword,
    );

    if (value.firstName.trim().length < 2) {
      nextErrors.firstName = 'Veuillez saisir votre prénom (2 caractères minimum).';
    }
    if (value.lastName.trim().length < 2) {
      nextErrors.lastName = 'Veuillez saisir votre nom (2 caractères minimum).';
    }
    if (!emailCheck.isValid) {
      nextErrors.email = emailCheck.error;
    }
    if (!passwordCheck.isValid) {
      nextErrors.password = passwordCheck.error;
    }
    if (!confirmCheck.isValid) {
      nextErrors.confirmPassword = confirmCheck.error;
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors((prev) => ({ ...prev, ...nextErrors }));
      return;
    }

    onChangeValue({ ...value, email: emailCheck.normalizedEmail });
    setErrors({});
    onNextSubStep();
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (subStep === 'you') {
      handleContinueYou();
      return;
    }

    const result = validateClientRegisterFields(value);
    if (!result.isValid) {
      setErrors(result.errors);
      return;
    }
    setErrors({});
    onSubmit(result.normalizedEmail);
  };

  const canSubmit = isClientRegisterSubmittable(value);

  return (
    <form
      onSubmit={handleFormSubmit}
      noValidate
      className="flex flex-1 flex-col font-['Manrope',sans-serif]"
    >
      {subStep === 'you' ? (
        <>
          <h2 className="text-[24px] font-bold leading-tight text-[#151515] dark:text-[#FFFFFF]">
            Vous
          </h2>
          <p className="mt-1.5 mb-6 text-[15px] leading-6 text-[#6E6E6E] dark:text-[#9CA3AF]">
            Quelques infos pour créer votre compte.
          </p>

          <WebAvatarPickerCropper
            value={avatar}
            onChange={onChangeAvatar}
            recommended={false}
          />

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

          <div className="mt-auto pt-6">
            <WebPrimaryButton
              type="submit"
              label={copy.continueLabel}
              disabled={!canContinueYou}
            />
          </div>
        </>
      ) : (
        <>
          <h2 className="text-[24px] font-bold leading-tight text-[#151515] dark:text-[#FFFFFF]">
            Votre zone
          </h2>
          <p className="mt-1.5 mb-6 text-[15px] leading-6 text-[#6E6E6E] dark:text-[#9CA3AF]">
            Pour trouver des prestataires près de chez vous.
          </p>

          <WebAuthInput
            label="Commune"
            optional
            leftIcon={<CommuneDuotoneIcon className="h-[22px] w-[22px]" />}
            value={value.commune}
            onChange={(commune) => {
              onChangeValue({ ...value, commune });
              clearError('commune');
            }}
            placeholder="Choisir une commune"
            selectOptions={communeOptions}
            error={errors.commune}
          />

          <WebAuthInput
            label="Quartier"
            optional
            leftIcon={<DistrictDuotoneIcon className="h-[22px] w-[22px]" />}
            value={value.quartier}
            onChange={(quartier) => {
              onChangeValue({ ...value, quartier });
              clearError('quartier');
            }}
            placeholder="Ex. Socimat"
            error={errors.quartier}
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
              <Info className="mt-0.5 h-[18px] w-[18px] shrink-0 text-[#FF7A00]" aria-hidden="true" />
              <span>{noticeMessage}</span>
            </div>
          ) : null}

          <div className="mt-auto pt-6">
            <WebPrimaryButton
              label={copy.clientSubmitLabel}
              disabled={!canSubmit}
              loading={isLoading}
              loadingLabel="Création..."
            />
          </div>
        </>
      )}

      <LegalConsentModal docType={legalDoc} onClose={() => setLegalDoc(null)} />
    </form>
  );
};
