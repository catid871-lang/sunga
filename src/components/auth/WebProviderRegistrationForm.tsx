import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronRight,
  Info,
  RefreshCw,
  Search,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import { KINSHASA_COMMUNES } from '../../data/kinshasaCommunes';
import { RegisterFlowCopy } from '../../i18n/registerLocales';
import { SupabaseCategoryOption } from '../../services/registrationService';
import {
  isProviderRegisterSubmittable,
  PASSWORD_MIN_LENGTH,
  PROVIDER_BIO_MAX_LENGTH,
  PROVIDER_MAX_YEARS_EXPERIENCE,
  ProviderRegisterFormInput,
  ProviderRegisterValidationErrors,
  validateEmailInput,
  validatePasswordConfirmation,
  validatePasswordInput,
  validateProviderRegisterFields,
} from '../../utils/authValidation';
import {
  CommuneDuotoneIcon,
  DistrictDuotoneIcon,
  ExperienceDuotoneIcon,
  JobDuotoneIcon,
  PriceDuotoneIcon,
} from '../icons/AuthDuotoneIcons';
import { WebAuthInput, WebSelectOption } from '../WebAuthInput';
import { WebPrimaryButton } from '../WebPrimaryButton';
import { LegalConsentModal } from './LegalConsentModal';
import { SelectedAvatarAsset, WebAvatarPickerCropper } from './WebAvatarPickerCropper';

export type ProviderProfileSubStep = 'you' | 'job' | 'zone';

interface WebProviderRegistrationFormProps {
  subStep: ProviderProfileSubStep;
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
  onNextSubStep: () => void;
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
  subStep,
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
  onNextSubStep,
  onSubmit,
}) => {
  const [errors, setErrors] = useState<ProviderRegisterValidationErrors>({});
  const [legalDoc, setLegalDoc] = useState<'cgu' | 'privacy' | null>(null);
  const [isZonesModalOpen, setIsZonesModalOpen] = useState(false);
  const [zoneQuery, setZoneQuery] = useState('');

  const communeOptions = useMemo<readonly WebSelectOption[]>(
    () => KINSHASA_COMMUNES.map((c) => ({ id: c.id, label: c.name })),
    [],
  );

  const filteredCommunes = useMemo(() => {
    const q = zoneQuery.trim().toLowerCase();
    if (!q) return KINSHASA_COMMUNES;
    return KINSHASA_COMMUNES.filter((c) => c.name.toLowerCase().includes(q));
  }, [zoneQuery]);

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

  const canContinueYou =
    value.firstName.trim().length > 0 &&
    value.lastName.trim().length > 0 &&
    value.email.trim().length > 0 &&
    value.password.length >= PASSWORD_MIN_LENGTH &&
    value.confirmPassword.length > 0;

  const canContinueJob =
    value.displayName.trim().length > 0 && value.categoryId.trim().length > 0;

  const handleContinueYou = () => {
    const nextErrors: ProviderRegisterValidationErrors = {};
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

  const handleContinueJob = () => {
    const nextErrors: ProviderRegisterValidationErrors = {};

    if (value.displayName.trim().length < 2) {
      nextErrors.displayName =
        "Veuillez saisir votre nom professionnel ou d'affichage (2 caractères minimum).";
    }
    if (!value.categoryId.trim()) {
      nextErrors.categoryId = 'Veuillez sélectionner votre catégorie professionnelle.';
    }
    if (value.bio.trim().length > PROVIDER_BIO_MAX_LENGTH) {
      nextErrors.bio = `La description ne doit pas dépasser ${PROVIDER_BIO_MAX_LENGTH} caractères.`;
    }
    const rawYears = value.yearsExperience.trim();
    if (rawYears.length > 0) {
      if (!/^\d+$/.test(rawYears)) {
        nextErrors.yearsExperience =
          "Indiquez un nombre entier d'années d'expérience (0 à 80).";
      } else {
        const num = Number.parseInt(rawYears, 10);
        if (num < 0 || num > PROVIDER_MAX_YEARS_EXPERIENCE) {
          nextErrors.yearsExperience = `Les années d'expérience doivent être comprises entre 0 et ${PROVIDER_MAX_YEARS_EXPERIENCE}.`;
        }
      }
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors((prev) => ({ ...prev, ...nextErrors }));
      return;
    }

    setErrors({});
    onNextSubStep();
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (subStep === 'you') {
      handleContinueYou();
      return;
    }
    if (subStep === 'job') {
      handleContinueJob();
      return;
    }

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
            Présentez-vous pour créer votre compte pro.
          </p>

          <WebAvatarPickerCropper
            value={avatar}
            onChange={onChangeAvatar}
            recommended={true}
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
              placeholder="Ex. Patrick"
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
              placeholder="Ex. Nzuzi"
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
      ) : null}

      {subStep === 'job' ? (
        <>
          <h2 className="text-[24px] font-bold leading-tight text-[#151515] dark:text-[#FFFFFF]">
            Votre métier
          </h2>
          <p className="mt-1.5 mb-6 text-[15px] leading-6 text-[#6E6E6E] dark:text-[#9CA3AF]">
            Dites aux clients ce que vous proposez.
          </p>

          <WebAuthInput
            label="Nom professionnel"
            leftIcon={<JobDuotoneIcon className="h-[22px] w-[22px]" />}
            value={value.displayName}
            onChange={(displayName) => {
              onChangeValue({ ...value, displayName });
              clearError('displayName');
            }}
            placeholder="Ex. Atelier Nzuzi Plomberie"
            error={errors.displayName}
          />

          {/* Catégorie professionnelle (chargée depuis public.categories) */}
          <div className="mb-4">
            <label
              htmlFor="provider-category-select"
              className="mb-1.5 block text-[14px] font-semibold leading-5 text-[#151515] dark:text-[#F5F5F5]"
            >
              Catégorie
            </label>

            {categoriesLoading ? (
              <div className="flex min-h-[54px] items-center gap-2.5 rounded-2xl bg-[#F5F5F7] dark:bg-[#1E1E20] px-3.5 text-[15px] text-[#6E6E6E] dark:text-[#9CA3AF]">
                <RefreshCw className="h-4 w-4 animate-spin text-[#FF7A00]" aria-hidden="true" />
                <span>Chargement des métiers...</span>
              </div>
            ) : categories.length > 0 ? (
              <div
                className={`relative flex min-h-[54px] items-center rounded-2xl border-2 px-3.5 transition-colors focus-within:border-[#FF7A00] focus-within:bg-[#FFFFFF] dark:focus-within:bg-[#18181A] ${
                  errors.categoryId
                    ? 'border-[#C62828] bg-[#FEF2F2] dark:bg-[#450A0A]/40'
                    : 'border-transparent bg-[#F5F5F7] dark:bg-[#1E1E20]'
                }`}
              >
                <span className="me-3 flex shrink-0 items-center justify-center" aria-hidden="true">
                  <JobDuotoneIcon className="h-[22px] w-[22px]" />
                </span>
                <select
                  id="provider-category-select"
                  value={value.categoryId}
                  onChange={(e) => {
                    onChangeValue({ ...value, categoryId: e.target.value });
                    clearError('categoryId');
                  }}
                  aria-invalid={Boolean(errors.categoryId)}
                  className={`min-h-[50px] w-full cursor-pointer appearance-none bg-transparent pe-7 text-[16px] focus:outline-none ${
                    value.categoryId
                      ? 'text-[#151515] dark:text-[#FFFFFF]'
                      : 'text-[#8E8E93] dark:text-[#9CA3AF]'
                  }`}
                >
                  <option value="" className="bg-[#FFFFFF] text-[#8E8E93]">
                    Choisir votre métier
                  </option>
                  {categories.map((cat) => (
                    <option
                      key={cat.id}
                      value={cat.id}
                      className="bg-[#FFFFFF] text-[#151515]"
                    >
                      {cat.name}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  aria-hidden="true"
                  className="pointer-events-none absolute end-3.5 h-[18px] w-[18px] text-[#8E8E93] dark:text-[#9CA3AF]"
                />
              </div>
            ) : (
              <div className="rounded-2xl bg-[#FFF8F2] dark:bg-[#241B14] p-3.5 text-[14px] leading-5 text-[#151515] dark:text-[#FFFFFF]">
                <p className="font-medium">
                  {categoriesError ||
                    'Impossible de charger les catégories actives (public.categories).'}
                </p>
                <button
                  type="button"
                  onClick={onRetryCategories}
                  className="mt-2 inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl bg-[#FF7A00] px-3.5 py-1.5 text-[13px] font-bold text-[#FFFFFF] hover:bg-[#E86E00]"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Réessayer</span>
                </button>
              </div>
            )}

            {errors.categoryId ? (
              <p
                role="alert"
                className="mt-1.5 flex items-center gap-1.5 text-[13px] font-medium text-[#C62828] dark:text-[#FCA5A5]"
              >
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{errors.categoryId}</span>
              </p>
            ) : null}
          </div>

          <WebAuthInput
            label="Expérience (années)"
            optional
            inputMode="numeric"
            leftIcon={<ExperienceDuotoneIcon className="h-[22px] w-[22px]" />}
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
          />

          <div className="mb-4">
            <div className="mb-1.5 flex items-baseline justify-between gap-2">
              <label
                htmlFor="provider-bio-textarea"
                className="flex items-baseline gap-1.5 text-[14px] font-semibold leading-5 text-[#151515] dark:text-[#F5F5F5]"
              >
                <span>Description</span>
                <span className="text-[13px] font-normal text-[#8E8E93] dark:text-[#9CA3AF]">
                  facultatif
                </span>
              </label>
              <span className="text-[12px] font-medium tabular-nums text-[#8E8E93] dark:text-[#9CA3AF]">
                {value.bio.length} / {PROVIDER_BIO_MAX_LENGTH}
              </span>
            </div>
            <textarea
              id="provider-bio-textarea"
              rows={4}
              maxLength={PROVIDER_BIO_MAX_LENGTH}
              value={value.bio}
              onChange={(e) => {
                onChangeValue({ ...value, bio: e.target.value });
                clearError('bio');
              }}
              placeholder="Vos spécialités et services..."
              className="w-full rounded-2xl border-2 border-transparent bg-[#F5F5F7] dark:bg-[#1E1E20] px-3.5 py-3 text-[16px] leading-6 text-[#151515] dark:text-[#FFFFFF] placeholder:text-[#8E8E93] dark:placeholder:text-[#737378] focus:border-[#FF7A00] focus:bg-[#FFFFFF] dark:focus:bg-[#18181A] focus:outline-none"
            />
            {errors.bio ? (
              <p className="mt-1 text-[13px] font-medium text-[#C62828] dark:text-[#FCA5A5]">
                {errors.bio}
              </p>
            ) : null}
          </div>

          <div className="mt-auto pt-6">
            <WebPrimaryButton
              type="submit"
              label={copy.continueLabel}
              disabled={!canContinueJob}
            />
          </div>
        </>
      ) : null}

      {subStep === 'zone' ? (
        <>
          <h2 className="text-[24px] font-bold leading-tight text-[#151515] dark:text-[#FFFFFF]">
            Votre zone
          </h2>
          <p className="mt-1.5 mb-6 text-[15px] leading-6 text-[#6E6E6E] dark:text-[#9CA3AF]">
            Indiquez où vous travaillez et vos tarifs.
          </p>

          <WebAuthInput
            label="Commune principale"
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
            leftIcon={<DistrictDuotoneIcon className="h-[22px] w-[22px]" />}
            value={value.quartier}
            onChange={(quartier) => {
              onChangeValue({ ...value, quartier });
              clearError('quartier');
            }}
            placeholder="Ex. Matonge"
            error={errors.quartier}
          />

          <div className="grid grid-cols-2 gap-x-3">
            <WebAuthInput
              label="Prix min (CDF)"
              optional
              inputMode="numeric"
              leftIcon={<PriceDuotoneIcon className="h-[22px] w-[22px]" />}
              value={value.minPrice}
              onChange={(minPrice) => {
                onChangeValue({ ...value, minPrice: minPrice.replace(/\D/g, '') });
                clearError('minPrice');
                clearError('maxPrice');
              }}
              placeholder="15000"
              error={errors.minPrice}
            />

            <WebAuthInput
              label="Prix max (CDF)"
              optional
              inputMode="numeric"
              leftIcon={<PriceDuotoneIcon className="h-[22px] w-[22px]" />}
              value={value.maxPrice}
              onChange={(maxPrice) => {
                onChangeValue({ ...value, maxPrice: maxPrice.replace(/\D/g, '') });
                clearError('maxPrice');
              }}
              placeholder="60000"
              error={errors.maxPrice}
            />
          </div>

          {/* Zones d'intervention : ouvre une liste avec recherche */}
          <div className="mb-4">
            <div className="mb-1.5 flex items-baseline gap-1.5">
              <span className="text-[14px] font-semibold leading-5 text-[#151515] dark:text-[#F5F5F5]">
                Zones d&apos;intervention
              </span>
              <span className="text-[13px] font-normal text-[#8E8E93] dark:text-[#9CA3AF]">
                facultatif
              </span>
            </div>

            <button
              type="button"
              onClick={() => {
                setZoneQuery('');
                setIsZonesModalOpen(true);
              }}
              className="flex min-h-[54px] w-full cursor-pointer items-center justify-between gap-3 rounded-2xl bg-[#F5F5F7] dark:bg-[#1E1E20] px-3.5 text-start transition-colors hover:bg-[#ECECEF] dark:hover:bg-[#2A2A2D] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7A00]"
            >
              <div className="flex min-w-0 items-center gap-3">
                <CommuneDuotoneIcon className="h-[22px] w-[22px]" />
                <span
                  className={`truncate text-[16px] ${
                    value.serviceAreas.length > 0
                      ? 'font-medium text-[#151515] dark:text-[#FFFFFF]'
                      : 'text-[#8E8E93] dark:text-[#9CA3AF]'
                  }`}
                >
                  {value.serviceAreas.length > 0
                    ? `${value.serviceAreas.length} commune(s) sélectionnée(s)`
                    : 'Ajouter des communes'}
                </span>
              </div>
              <ChevronRight
                className="h-[18px] w-[18px] shrink-0 text-[#8E8E93] dark:text-[#9CA3AF] rtl:rotate-180"
                aria-hidden="true"
              />
            </button>

            {value.serviceAreas.length > 0 ? (
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {value.serviceAreas.map((name) => (
                  <button
                    key={name}
                    type="button"
                    onClick={() => toggleServiceArea(name)}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-[#FFF4EB] dark:bg-[#2E231B] px-3 py-1 text-[13px] font-semibold text-[#FF7A00]"
                    aria-label={`Retirer ${name}`}
                  >
                    <span>{name}</span>
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          <p className="mb-4 flex items-start gap-2 text-[13px] leading-5 text-[#6E6E6E] dark:text-[#9CA3AF]">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#FF7A00]" aria-hidden="true" />
            <span>{copy.providerVerificationReassurance}</span>
          </p>

          <div className="mb-5">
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
              label={copy.providerSubmitLabel}
              disabled={!canSubmit}
              loading={isLoading}
              loadingLabel="Création..."
            />
          </div>
        </>
      ) : null}

      {/* Modal de recherche des communes d'intervention */}
      {isZonesModalOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Ajouter des communes"
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#151515]/50 sm:items-center sm:p-4"
          onClick={() => setIsZonesModalOpen(false)}
        >
          <div
            className="flex max-h-[82dvh] w-full max-w-[460px] flex-col rounded-t-[24px] bg-[#FFFFFF] dark:bg-[#1C1C1E] text-[#151515] dark:text-[#FFFFFF] sm:rounded-[24px]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 pt-3 pb-3">
              <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[#E5E5E5] dark:bg-[#3A3A3D] sm:hidden" />
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[18px] font-bold">Ajouter des communes</h3>
                <button
                  type="button"
                  aria-label="Fermer"
                  onClick={() => setIsZonesModalOpen(false)}
                  className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-[#6E6E6E] hover:bg-[#F5F5F7] dark:hover:bg-[#2A2A2D]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="mt-3 flex min-h-[46px] items-center gap-2.5 rounded-2xl bg-[#F5F5F7] dark:bg-[#2A2A2D] px-3.5 focus-within:ring-2 focus-within:ring-[#FF7A00]">
                <Search className="h-[18px] w-[18px] shrink-0 text-[#8E8E93]" aria-hidden="true" />
                <input
                  type="search"
                  value={zoneQuery}
                  onChange={(e) => setZoneQuery(e.target.value)}
                  placeholder="Rechercher"
                  className="w-full bg-transparent text-[16px] text-[#151515] dark:text-[#FFFFFF] placeholder:text-[#8E8E93] focus:outline-none"
                />
                {zoneQuery ? (
                  <button
                    type="button"
                    aria-label="Effacer la recherche"
                    onClick={() => setZoneQuery('')}
                    className="cursor-pointer text-[#8E8E93] hover:text-[#151515] dark:hover:text-[#FFFFFF]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                ) : null}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-4">
              {filteredCommunes.length > 0 ? (
                filteredCommunes.map((c, idx) => {
                  const active = value.serviceAreas.includes(c.name);
                  const isLast = idx === filteredCommunes.length - 1;
                  return (
                    <div key={c.id} className="relative">
                      <button
                        type="button"
                        aria-pressed={active}
                        onClick={() => toggleServiceArea(c.name)}
                        className="flex min-h-[54px] w-full cursor-pointer items-center justify-between gap-3 py-3 text-start active:bg-[#F5F5F7] dark:active:bg-[#262628]"
                      >
                        <span
                          className={`text-[16px] ${
                            active
                              ? 'font-semibold text-[#FF7A00]'
                              : 'font-normal text-[#151515] dark:text-[#FFFFFF]'
                          }`}
                        >
                          {c.name}
                        </span>
                        {active ? (
                          <Check className="h-5 w-5 shrink-0 stroke-[2.5] text-[#FF7A00]" aria-hidden="true" />
                        ) : null}
                      </button>
                      {!isLast ? (
                        <div className="h-px bg-[#ECECEC] dark:bg-[#2E2E30]" aria-hidden="true" />
                      ) : null}
                    </div>
                  );
                })
              ) : (
                <p className="py-10 text-center text-[15px] text-[#8E8E93]">
                  Aucune commune trouvée.
                </p>
              )}
            </div>

            <div className="p-4">
              <WebPrimaryButton
                type="button"
                label={
                  value.serviceAreas.length > 0
                    ? `Valider (${value.serviceAreas.length})`
                    : 'Fermer'
                }
                onClick={() => setIsZonesModalOpen(false)}
              />
            </div>
          </div>
        </div>
      ) : null}

      <LegalConsentModal docType={legalDoc} onClose={() => setLegalDoc(null)} />
    </form>
  );
};
