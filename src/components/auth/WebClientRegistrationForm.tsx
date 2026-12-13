import React, { useMemo, useState } from 'react';
import { AlertCircle, Info, Mail, MapPin, Navigation, User } from 'lucide-react';
import { KINSHASA_COMMUNES } from '../../data/kinshasaCommunes';
import { RegisterFlowCopy } from '../../i18n/registerLocales';
import {
  ClientRegisterFormInput,
  ClientRegisterValidationErrors,
  isClientRegisterSubmittable,
  validateClientRegisterFields,
} from '../../utils/authValidation';
import { WebAuthInput, WebSelectOption } from '../WebAuthInput';
import { WebPrimaryButton } from '../WebPrimaryButton';
import { LegalConsentModal } from './LegalConsentModal';
import { SelectedAvatarAsset, WebAvatarPickerCropper } from './WebAvatarPickerCropper';

interface WebClientRegistrationFormProps {
  copy: RegisterFlowCopy;
  value: ClientRegisterFormInput;
  avatar: SelectedAvatarAsset | null;
  isLoading: boolean;
  noticeMessage: string | null;
  onChangeValue: (next: ClientRegisterFormInput) => void;
  onChangeAvatar: (next: SelectedAvatarAsset | null) => void;
  onSubmit: (normalizedEmail: string) => void;
}

export const WebClientRegistrationForm: React.FC<
  WebClientRegistrationFormProps
> = ({
  copy,
  value,
  avatar,
  isLoading,
  noticeMessage,
  onChangeValue,
  onChangeAvatar,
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

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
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
    <form onSubmit={handleFormSubmit} noValidate>
      <div className="mb-5 text-center">
        <h2 className="text-[1.625rem] font-bold leading-tight text-[#000000] dark:text-[#FFFFFF]">
          {copy.clientFormTitle}
        </h2>
        <p className="mx-auto mt-1.5 max-w-[420px] text-[0.9375rem] leading-6 text-[#4D4D4D] dark:text-[#CBD5E1]">
          {copy.clientFormSubtitle}
        </p>
      </div>

      {/* 1. Photo de profil (facultative) */}
      <WebAvatarPickerCropper
        value={avatar}
        onChange={onChangeAvatar}
        recommended={false}
      />

      {/* 2. Prénom & 3. Nom (obligatoires) */}
      <div className="grid grid-cols-1 gap-x-3 sm:grid-cols-2">
        <WebAuthInput
          label="Prénom *"
          leftIcon={<User className="h-5 w-5" />}
          value={value.firstName}
          onChange={(firstName) => {
            onChangeValue({ ...value, firstName });
            clearError('firstName');
          }}
          placeholder="Ex. Grâce"
          autoComplete="given-name"
          error={errors.firstName}
          entranceDelay={0.05}
        />

        <WebAuthInput
          label="Nom *"
          leftIcon={<User className="h-5 w-5" />}
          value={value.lastName}
          onChange={(lastName) => {
            onChangeValue({ ...value, lastName });
            clearError('lastName');
          }}
          placeholder="Ex. Kabila"
          autoComplete="family-name"
          error={errors.lastName}
          entranceDelay={0.08}
        />
      </div>

      {/* 4. Adresse email (obligatoire) */}
      <WebAuthInput
        label="Adresse e-mail *"
        isEmail
        leftIcon={<Mail className="h-5 w-5" />}
        value={value.email}
        onChange={(email) => {
          onChangeValue({ ...value, email });
          clearError('email');
        }}
        placeholder="exemple@domaine.com"
        autoComplete="email"
        error={errors.email}
        entranceDelay={0.11}
      />

      {/* 4b. Mot de passe & confirmation (obligatoires) */}
      <div className="grid grid-cols-1 gap-x-3 sm:grid-cols-2">
        <WebAuthInput
          label="Mot de passe *"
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
          entranceDelay={0.12}
        />

        <WebAuthInput
          label="Confirmer le mot de passe *"
          isPassword
          value={value.confirmPassword}
          onChange={(confirmPassword) => {
            onChangeValue({ ...value, confirmPassword });
            clearError('confirmPassword');
          }}
          placeholder="Retapez le mot de passe"
          autoComplete="new-password"
          error={errors.confirmPassword}
          entranceDelay={0.13}
        />
      </div>

      {/* 5. Commune & 6. Quartier (facultatifs pour le client) */}
      <div className="grid grid-cols-1 gap-x-3 sm:grid-cols-2">
        <WebAuthInput
          label="Commune (facultative)"
          leftIcon={<MapPin className="h-5 w-5" />}
          value={value.commune}
          onChange={(commune) => {
            onChangeValue({ ...value, commune });
            clearError('commune');
          }}
          placeholder="Choisir une commune"
          selectOptions={communeOptions}
          error={errors.commune}
          entranceDelay={0.14}
        />

        <WebAuthInput
          label="Quartier (facultatif)"
          leftIcon={<Navigation className="h-5 w-5" />}
          value={value.quartier}
          onChange={(quartier) => {
            onChangeValue({ ...value, quartier });
            clearError('quartier');
          }}
          placeholder="Ex. Socimat"
          error={errors.quartier}
          entranceDelay={0.16}
        />
      </div>

      {/* 7. Conditions d'utilisation & confidentialité (obligatoire) */}
      <div className="mb-5 rounded-2xl border border-[#D9D9D9] dark:border-[#334155] bg-[#F2F2F2]/70 dark:bg-[#1E293B]/60 p-3.5">
        <label className="flex min-h-[44px] cursor-pointer items-start gap-3">
          <input
            type="checkbox"
            checked={value.acceptedTerms}
            onChange={(e) => {
              onChangeValue({ ...value, acceptedTerms: e.target.checked });
              clearError('acceptedTerms');
            }}
            className="mt-1 h-5 w-5 shrink-0 cursor-pointer accent-[#FF7900]"
          />
          <span className="text-[0.875rem] leading-5 text-[#000000] dark:text-[#E2E8F0]">
            J&apos;accepte les{' '}
            <button
              type="button"
              onClick={() => setLegalDoc('cgu')}
              className="cursor-pointer font-bold text-[#FF7900] underline underline-offset-2"
            >
              Conditions d&apos;utilisation
            </button>{' '}
            et je consens à la{' '}
            <button
              type="button"
              onClick={() => setLegalDoc('privacy')}
              className="cursor-pointer font-bold text-[#FF7900] underline underline-offset-2"
            >
              Politique de confidentialité
            </button>{' '}
            de SUNGA. *
          </span>
        </label>

        {errors.acceptedTerms ? (
          <p
            role="alert"
            className="mt-2 flex items-center gap-1.5 text-[0.8125rem] font-medium text-[#C62828] dark:text-[#FCA5A5]"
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
          className="mb-4 flex items-start gap-2.5 rounded-xl border-[1.5px] border-[#FF7900] bg-[#FF7900]/[0.08] px-3.5 py-3 text-[0.9375rem] leading-5 text-[#000000] dark:text-[#FFFFFF]"
        >
          <Info className="mt-0.5 h-5 w-5 shrink-0 text-[#FF7900]" aria-hidden="true" />
          <span>{noticeMessage}</span>
        </div>
      ) : null}

      <WebPrimaryButton
        label={copy.clientSubmitLabel}
        disabled={!canSubmit}
        loading={isLoading}
        entranceDelay={0.18}
      />

      <LegalConsentModal docType={legalDoc} onClose={() => setLegalDoc(null)} />
    </form>
  );
};
