import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Banknote,
  Briefcase,
  Check,
  Clock,
  Info,
  Mail,
  MapPin,
  Navigation,
  RefreshCw,
  ShieldCheck,
  User,
} from 'lucide-react';
import { KINSHASA_COMMUNES } from '../../data/kinshasaCommunes';
import { RegisterFlowCopy } from '../../i18n/registerLocales';
import { SupabaseCategoryOption } from '../../services/registrationService';
import {
  isProviderRegisterSubmittable,
  PROVIDER_BIO_MAX_LENGTH,
  ProviderRegisterFormInput,
  ProviderRegisterValidationErrors,
  validateProviderRegisterFields,
} from '../../utils/authValidation';
import { WebAuthInput, WebSelectOption } from '../WebAuthInput';
import { WebPrimaryButton } from '../WebPrimaryButton';
import { LegalConsentModal } from './LegalConsentModal';
import { SelectedAvatarAsset, WebAvatarPickerCropper } from './WebAvatarPickerCropper';

interface WebProviderRegistrationFormProps {
  copy: RegisterFlowCopy;
  value: ProviderRegisterFormInput;
  avatar: SelectedAvatarAsset | null;
  categories: readonly SupabaseCategoryOption[];
  categoriesLoading: boolean;
  categoriesError: string | null;
  isLoading: boolean;
  noticeMessage: string | null;
  onRetryCategories: () => void;
  onChangeValue: (next: ProviderRegisterFormInput) => void;
  onChangeAvatar: (next: SelectedAvatarAsset | null) => void;
  onSubmit: (parsed: {
    normalizedEmail: string;
    yearsExperience: number | null;
    minPrice: number | null;
    maxPrice: number | null;
  }) => void;
}

export const WebProviderRegistrationForm: React.FC<
  WebProviderRegistrationFormProps
> = ({
  copy,
  value,
  avatar,
  categories,
  categoriesLoading,
  categoriesError,
  isLoading,
  noticeMessage,
  onRetryCategories,
  onChangeValue,
  onChangeAvatar,
  onSubmit,
}) => {
  const [errors, setErrors] = useState<ProviderRegisterValidationErrors>({});
  const [legalDoc, setLegalDoc] = useState<'cgu' | 'privacy' | null>(null);

  const communeOptions = useMemo<readonly WebSelectOption[]>(
    () => KINSHASA_COMMUNES.map((c) => ({ id: c.id, label: c.name })),
    [],
  );

  const clearError = (field: keyof ProviderRegisterValidationErrors) => {
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: undefined }));
    }
  };

  const toggleServiceArea = (communeName: string) => {
    const exists = value.serviceAreas.includes(communeName);
    const nextAreas = exists
      ? value.serviceAreas.filter((item) => item !== communeName)
      : [...value.serviceAreas, communeName];
    onChangeValue({ ...value, serviceAreas: nextAreas });
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const check = validateProviderRegisterFields(value);
    if (!check.isValid) {
      setErrors(check.errors);
      return;
    }
    setErrors({});
    onSubmit({
      normalizedEmail: check.normalizedEmail,
      yearsExperience: check.parsedYearsExperience,
      minPrice: check.parsedMinPrice,
      maxPrice: check.parsedMaxPrice,
    });
  };

  const canSubmit = isProviderRegisterSubmittable(value);

  return (
    <form onSubmit={handleFormSubmit} noValidate>
      <div className="mb-5 text-center">
        <h2 className="text-[1.625rem] font-bold leading-tight text-[#000000] dark:text-[#FFFFFF]">
          {copy.providerFormTitle}
        </h2>
        <p className="mx-auto mt-1.5 max-w-[440px] text-[0.9375rem] leading-6 text-[#4D4D4D] dark:text-[#CBD5E1]">
          {copy.providerFormSubtitle}
        </p>
      </div>

      {/* 1. Photo de profil (facultative, fortement recommandée) */}
      <WebAvatarPickerCropper
        value={avatar}
        onChange={onChangeAvatar}
        recommended={true}
      />

      {/* 2. Prénom & 3. Nom */}
      <div className="grid grid-cols-1 gap-x-3 sm:grid-cols-2">
        <WebAuthInput
          label="Prénom *"
          leftIcon={<User className="h-5 w-5" />}
          value={value.firstName}
          onChange={(firstName) => {
            onChangeValue({ ...value, firstName });
            clearError('firstName');
          }}
          placeholder="Ex. Patrick"
          autoComplete="given-name"
          error={errors.firstName}
          entranceDelay={0.04}
        />

        <WebAuthInput
          label="Nom *"
          leftIcon={<User className="h-5 w-5" />}
          value={value.lastName}
          onChange={(lastName) => {
            onChangeValue({ ...value, lastName });
            clearError('lastName');
          }}
          placeholder="Ex. Nzuzi"
          autoComplete="family-name"
          error={errors.lastName}
          entranceDelay={0.06}
        />
      </div>

      {/* 4. Nom professionnel ou nom d'affichage */}
      <WebAuthInput
        label="Nom professionnel ou d'affichage *"
        leftIcon={<Briefcase className="h-5 w-5" />}
        value={value.displayName}
        onChange={(displayName) => {
          onChangeValue({ ...value, displayName });
          clearError('displayName');
        }}
        placeholder="Ex. Atelier Nzuzi Plomberie"
        error={errors.displayName}
        entranceDelay={0.08}
      />

      {/* 5. Adresse email */}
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
        entranceDelay={0.1}
      />

      {/* 5b. Mot de passe & confirmation */}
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
          entranceDelay={0.105}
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
          entranceDelay={0.11}
        />
      </div>

      {/* 6. Catégorie professionnelle (chargée depuis public.categories) */}
      <div className="mb-4">
        <label
          htmlFor="provider-category-select"
          className="mb-2 block pl-0.5 text-[0.9375rem] font-medium text-[#000000] dark:text-[#FFFFFF]"
        >
          Catégorie professionnelle *
        </label>

        {categoriesLoading ? (
          <div className="flex min-h-[54px] items-center gap-2 rounded-2xl border-[1.5px] border-[#D9D9D9] dark:border-[#334155] bg-[#F2F2F2] dark:bg-[#1E293B] px-4 text-[0.9375rem] text-[#4D4D4D] dark:text-[#CBD5E1]">
            <RefreshCw className="h-4 w-4 animate-spin text-[#FF7900]" aria-hidden="true" />
            <span>Chargement des catégories actives depuis Supabase...</span>
          </div>
        ) : categories.length > 0 ? (
          <div
            className={`flex min-h-[54px] items-center rounded-2xl border-[1.5px] px-3.5 ${
              errors.categoryId
                ? 'border-[#C62828] bg-[#FEF2F2] dark:bg-[#450A0A]/40'
                : 'border-[#D9D9D9] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#121A2C]'
            }`}
          >
            <Briefcase
              className="mr-2.5 h-5 w-5 shrink-0 text-[#4D4D4D] dark:text-[#94A3B8]"
              aria-hidden="true"
            />
            <select
              id="provider-category-select"
              value={value.categoryId}
              onChange={(e) => {
                onChangeValue({ ...value, categoryId: e.target.value });
                clearError('categoryId');
              }}
              aria-invalid={Boolean(errors.categoryId)}
              className={`min-h-[48px] w-full cursor-pointer bg-transparent text-[1rem] focus:outline-none ${
                value.categoryId
                  ? 'text-[#000000] dark:text-[#FFFFFF]'
                  : 'text-[#737373] dark:text-[#94A3B8]'
              }`}
            >
              <option value="" className="bg-[#FFFFFF] text-[#737373]">
                Sélectionner votre métier principal
              </option>
              {categories.map((cat) => (
                <option
                  key={cat.id}
                  value={cat.id}
                  className="bg-[#FFFFFF] text-[#000000]"
                >
                  {cat.name}
                </option>
              ))}
            </select>
          </div>
        ) : (
          <div className="rounded-2xl border-[1.5px] border-[#FF7900] bg-[#FF7900]/[0.08] p-3.5 text-[0.875rem] leading-5 text-[#000000] dark:text-[#FFFFFF]">
            <p className="font-medium">
              {categoriesError ||
                'Catégorie indisponible : impossible de charger les catégories actives (public.categories).'}
            </p>
            <button
              type="button"
              onClick={onRetryCategories}
              className="mt-2 inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl border border-[#FF7900] bg-[#FFFFFF] dark:bg-[#121829] px-3 py-1.5 text-[0.8125rem] font-bold text-[#FF7900] hover:bg-[#FF7900] hover:text-[#FFFFFF]"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Recharger les catégories</span>
            </button>
          </div>
        )}

        {errors.categoryId ? (
          <p
            role="alert"
            className="mt-1.5 flex items-center gap-1.5 pl-0.5 text-[0.875rem] font-medium text-[#C62828] dark:text-[#FCA5A5]"
          >
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{errors.categoryId}</span>
          </p>
        ) : null}
      </div>

      {/* 7. Description professionnelle (facultative) */}
      <div className="mb-4">
        <div className="mb-1.5 flex items-center justify-between gap-2 pl-0.5">
          <label
            htmlFor="provider-bio-textarea"
            className="text-[0.9375rem] font-medium text-[#000000] dark:text-[#FFFFFF]"
          >
            Description professionnelle (facultative)
          </label>
          <span className="text-[0.75rem] font-medium tabular-nums text-[#737373] dark:text-[#94A3B8]">
            {value.bio.length} / {PROVIDER_BIO_MAX_LENGTH}
          </span>
        </div>
        <textarea
          id="provider-bio-textarea"
          rows={3}
          maxLength={PROVIDER_BIO_MAX_LENGTH}
          value={value.bio}
          onChange={(e) => {
            onChangeValue({ ...value, bio: e.target.value });
            clearError('bio');
          }}
          placeholder="Décrivez brièvement vos spécialités, votre façon de travailler et les besoins couverts..."
          className="w-full rounded-2xl border-[1.5px] border-[#D9D9D9] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#121A2C] px-3.5 py-3 text-[0.9375rem] leading-6 text-[#000000] dark:text-[#FFFFFF] placeholder:text-[#737373] dark:placeholder:text-[#94A3B8] focus:border-[#FF7900] focus:outline-none"
        />
        {errors.bio ? (
          <p className="mt-1 text-[0.875rem] font-medium text-[#C62828] dark:text-[#FCA5A5]">
            {errors.bio}
          </p>
        ) : null}
      </div>

      {/* 8. Années d'expérience (0 à 80) */}
      <WebAuthInput
        label="Années d'expérience (0 à 80, facultatif)"
        leftIcon={<Clock className="h-5 w-5" />}
        value={value.yearsExperience}
        onChange={(yearsExperience) => {
          onChangeValue({
            ...value,
            yearsExperience: yearsExperience.replace(/\D/g, '').slice(0, 2),
          });
          clearError('yearsExperience');
        }}
        placeholder="Ex. 5"
        error={errors.yearsExperience}
        entranceDelay={0.12}
      />

      {/* 9. Commune & 10. Quartier (obligatoires) */}
      <div className="grid grid-cols-1 gap-x-3 sm:grid-cols-2">
        <WebAuthInput
          label="Commune principale *"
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
          label="Quartier *"
          leftIcon={<Navigation className="h-5 w-5" />}
          value={value.quartier}
          onChange={(quartier) => {
            onChangeValue({ ...value, quartier });
            clearError('quartier');
          }}
          placeholder="Ex. Matonge"
          error={errors.quartier}
          entranceDelay={0.16}
        />
      </div>

      {/* 11. Fourchette de prix en CDF (facultative) */}
      <div className="grid grid-cols-1 gap-x-3 sm:grid-cols-2">
        <WebAuthInput
          label="Prix minimum (CDF, facultatif)"
          leftIcon={<Banknote className="h-5 w-5" />}
          value={value.minPrice}
          onChange={(minPrice) => {
            onChangeValue({ ...value, minPrice: minPrice.replace(/\D/g, '') });
            clearError('minPrice');
            clearError('maxPrice');
          }}
          placeholder="Ex. 15000"
          error={errors.minPrice}
          entranceDelay={0.18}
        />

        <WebAuthInput
          label="Prix maximum (CDF, facultatif)"
          leftIcon={<Banknote className="h-5 w-5" />}
          value={value.maxPrice}
          onChange={(maxPrice) => {
            onChangeValue({ ...value, maxPrice: maxPrice.replace(/\D/g, '') });
            clearError('maxPrice');
          }}
          placeholder="Ex. 60000"
          error={errors.maxPrice}
          entranceDelay={0.2}
        />
      </div>

      {/* 12. Zone d'intervention (public.service_areas) */}
      <div className="mb-4 rounded-2xl border border-[#D9D9D9] dark:border-[#334155] bg-[#F2F2F2]/60 dark:bg-[#1E293B]/60 p-3.5">
        <div className="mb-2 flex items-center justify-between gap-2">
          <p className="text-[0.9375rem] font-medium text-[#000000] dark:text-[#FFFFFF]">
            Zones d&apos;intervention à Kinshasa (facultatif)
          </p>
          <span className="text-[0.75rem] font-bold text-[#FF7900] tabular-nums">
            {value.serviceAreas.length} sélectionnée(s)
          </span>
        </div>
        <p className="mb-3 text-[0.8125rem] leading-5 text-[#4D4D4D] dark:text-[#CBD5E1]">
          Sélectionnez les communes où vous intervenez régulièrement.
        </p>
        <div className="flex max-h-40 flex-wrap gap-1.5 overflow-y-auto pr-1">
          {KINSHASA_COMMUNES.map((c) => {
            const active = value.serviceAreas.includes(c.name);
            return (
              <button
                key={c.id}
                type="button"
                aria-pressed={active}
                onClick={() => toggleServiceArea(c.name)}
                className={`inline-flex min-h-[36px] cursor-pointer items-center gap-1 rounded-xl border px-3 py-1 text-[0.8125rem] font-medium transition-colors ${
                  active
                    ? 'border-[#FF7900] bg-[#FF7900] font-bold text-[#FFFFFF]'
                    : 'border-[#D9D9D9] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#121A2C] text-[#000000] dark:text-[#E2E8F0] hover:border-[#FF7900]'
                }`}
              >
                {active ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : null}
                <span>{c.name}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Note rassurante : pas de pièces d'identité demandées à l'inscription initiale */}
      <div className="mb-4 flex items-start gap-2.5 rounded-2xl border border-[#D9D9D9] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#121A2C] p-3.5 text-[0.8125rem] leading-5 text-[#4D4D4D] dark:text-[#CBD5E1]">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#FF7900]" aria-hidden="true" />
        <span>{copy.providerVerificationReassurance}</span>
      </div>

      {/* 13. Conditions d'utilisation & confidentialité */}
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
        label={copy.providerSubmitLabel}
        disabled={!canSubmit}
        loading={isLoading}
        entranceDelay={0.22}
      />

      <LegalConsentModal docType={legalDoc} onClose={() => setLegalDoc(null)} />
    </form>
  );
};
