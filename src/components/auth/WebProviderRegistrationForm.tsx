import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Briefcase,
  Check,
  ChevronDown,
  ChevronRight,
  ImagePlus,
  Info,
  MapPin,
  Phone,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  User,
  Video,
  X,
} from 'lucide-react';
import { SungaFadeIn, SungaLoader } from '../SungaLoader';
import { KINSHASA_COMMUNES } from '../../data/kinshasaCommunes';
import { RegisterFlowCopy } from '../../i18n/registerLocales';
import { SupabaseCategoryOption } from '../../services/registrationService';
import {
  isProviderRegisterSubmittable,
  PROVIDER_BILLING_UNITS,
  PROVIDER_BIO_MAX_LENGTH,
  ProviderAdditionalServiceDraft,
  ProviderBillingUnit,
  ProviderPortfolioDraftItem,
  ProviderRegisterFormInput,
  ProviderRegisterValidationErrors,
  REGISTRATION_LANGUAGES,
  validateProviderRegisterFields,
  validateProviderStep1Personal,
  validateProviderStep2Identity,
  validateProviderStep3Services,
  validateProviderStep4Zone,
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

export type ProviderProfileSubStep =
  | 'personal'
  | 'identity'
  | 'services'
  | 'zone'
  | 'preview';

export const PROVIDER_STEPS: readonly {
  id: ProviderProfileSubStep;
  shortLabel: string;
  title: string;
  subtitle: string;
}[] = [
  {
    id: 'personal',
    shortLabel: 'Infos',
    title: 'Informations personnelles',
    subtitle: 'Vos coordonnées de connexion sécurisées.',
  },
  {
    id: 'identity',
    shortLabel: 'Identité',
    title: 'Identité professionnelle',
    subtitle: 'Comment les clients vous découvriront sur SUNGA.',
  },
  {
    id: 'services',
    shortLabel: 'Services',
    title: 'Services et compétences',
    subtitle: 'Votre métier principal, vos spécialités et vos tarifs.',
  },
  {
    id: 'zone',
    shortLabel: 'Zone',
    title: "Zone d'intervention",
    subtitle: 'Les communes de Kinshasa où vous intervenez.',
  },
  {
    id: 'preview',
    shortLabel: 'Aperçu',
    title: 'Présentation et finalisation',
    subtitle: 'Ajoutez vos réalisations (facultatif) et vérifiez votre profil.',
  },
] as const;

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
  onGoToSubStep: (step: ProviderProfileSubStep) => void;
  onNextSubStep: () => void;
  onSubmit: (parsed: {
    normalizedEmail: string;
    phoneE164: string | null;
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
  onGoToSubStep,
  onNextSubStep,
  onSubmit,
}) => {
  const [errors, setErrors] = useState<ProviderRegisterValidationErrors>({});
  const [legalDoc, setLegalDoc] = useState<'cgu' | 'privacy' | null>(null);
  const [isZonesModalOpen, setIsZonesModalOpen] = useState(false);
  const [zoneQuery, setZoneQuery] = useState('');
  const [specialtyInput, setSpecialtyInput] = useState('');
  const submittingRef = useRef(false);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);

  const activeStepIndex = Math.max(
    0,
    PROVIDER_STEPS.findIndex((s) => s.id === subStep),
  );
  const activeMeta = PROVIDER_STEPS[activeStepIndex] ?? PROVIDER_STEPS[0];

  const communeOptions = useMemo<readonly WebSelectOption[]>(
    () => KINSHASA_COMMUNES.map((c) => ({ id: c.id, label: c.name })),
    [],
  );

  const filteredCommunes = useMemo(() => {
    const q = zoneQuery.trim().toLowerCase();
    if (!q) return KINSHASA_COMMUNES;
    return KINSHASA_COMMUNES.filter((c) => c.name.toLowerCase().includes(q));
  }, [zoneQuery]);

  const selectedCategory = useMemo(
    () => categories.find((c) => c.id === value.categoryId) ?? null,
    [categories, value.categoryId],
  );

  const clearError = (field: keyof ProviderRegisterValidationErrors) => {
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: undefined }));
    }
  };

  const toggleLanguage = (code: string) => {
    const current = value.languages ?? [];
    const next = current.includes(code)
      ? current.filter((item) => item !== code)
      : [...current, code];
    onChangeValue({ ...value, languages: next });
  };

  const addSpecialty = () => {
    const clean = specialtyInput.trim();
    if (!clean) return;
    const current = value.specialties ?? [];
    if (!current.some((s) => s.toLowerCase() === clean.toLowerCase())) {
      onChangeValue({ ...value, specialties: [...current, clean].slice(0, 12) });
    }
    setSpecialtyInput('');
  };

  const removeSpecialty = (label: string) => {
    const current = value.specialties ?? [];
    onChangeValue({ ...value, specialties: current.filter((s) => s !== label) });
  };

  const addAdditionalService = () => {
    const current = value.additionalServices ?? [];
    const next: ProviderAdditionalServiceDraft = {
      id: `svc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      categoryId: value.categoryId,
      title: '',
      description: '',
      priceFrom: '',
      priceTo: '',
      currency: 'CDF',
      billingUnit: 'prestation',
    };
    onChangeValue({ ...value, additionalServices: [...current, next] });
    clearError('additionalServices');
  };

  const updateAdditionalService = (
    id: string,
    patch: Partial<ProviderAdditionalServiceDraft>,
  ) => {
    const current = value.additionalServices ?? [];
    onChangeValue({
      ...value,
      additionalServices: current.map((svc) =>
        svc.id === id ? { ...svc, ...patch } : svc,
      ),
    });
    clearError('additionalServices');
  };

  const removeAdditionalService = (id: string) => {
    const current = value.additionalServices ?? [];
    onChangeValue({
      ...value,
      additionalServices: current.filter((svc) => svc.id !== id),
    });
    clearError('additionalServices');
  };

  const toggleServiceArea = (communeName: string) => {
    const exists = value.serviceAreas.includes(communeName);
    const nextAreas = exists
      ? value.serviceAreas.filter((item) => item !== communeName)
      : [...value.serviceAreas, communeName];
    onChangeValue({ ...value, serviceAreas: nextAreas });
  };

  const handleAddPortfolioFiles = (
    files: FileList | null,
    mediaType: 'image' | 'video',
  ) => {
    if (!files || files.length === 0) return;
    const existing = value.portfolioDrafts ?? [];
    const additions: ProviderPortfolioDraftItem[] = [];
    for (const file of Array.from(files).slice(0, 6)) {
      const previewUrl =
        typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function'
          ? URL.createObjectURL(file)
          : '';
      additions.push({
        id: `media-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        mediaType,
        fileName: file.name,
        mimeType: file.type,
        sizeBytes: file.size,
        previewUrl,
        file,
      });
    }
    onChangeValue({
      ...value,
      portfolioDrafts: [...existing, ...additions].slice(0, 8),
    });
  };

  const removePortfolioItem = (id: string) => {
    const existing = value.portfolioDrafts ?? [];
    const removed = existing.find((item) => item.id === id);
    if (
      removed?.previewUrl &&
      typeof URL !== 'undefined' &&
      typeof URL.revokeObjectURL === 'function'
    ) {
      URL.revokeObjectURL(removed.previewUrl);
    }
    onChangeValue({
      ...value,
      portfolioDrafts: existing.filter((item) => item.id !== id),
    });
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoading || submittingRef.current) return;

    if (subStep === 'personal') {
      const check = validateProviderStep1Personal(value);
      if (!check.isValid) {
        setErrors(check.errors);
        return;
      }
      onChangeValue({ ...value, email: check.normalizedEmail });
      setErrors({});
      onNextSubStep();
      return;
    }

    if (subStep === 'identity') {
      const check = validateProviderStep2Identity(value);
      if (!check.isValid) {
        setErrors(check.errors);
        return;
      }
      setErrors({});
      onNextSubStep();
      return;
    }

    if (subStep === 'services') {
      const check = validateProviderStep3Services(value);
      if (!check.isValid) {
        setErrors(check.errors);
        return;
      }
      setErrors({});
      onNextSubStep();
      return;
    }

    if (subStep === 'zone') {
      const check = validateProviderStep4Zone(value);
      if (!check.isValid) {
        setErrors(check.errors);
        return;
      }
      setErrors({});
      onNextSubStep();
      return;
    }

    const fullCheck = validateProviderRegisterFields(value);
    if (!fullCheck.isValid) {
      setErrors(fullCheck.errors);
      if (
        fullCheck.errors.firstName ||
        fullCheck.errors.lastName ||
        fullCheck.errors.email ||
        fullCheck.errors.phone ||
        fullCheck.errors.password ||
        fullCheck.errors.confirmPassword
      ) {
        onGoToSubStep('personal');
      } else if (
        fullCheck.errors.displayName ||
        fullCheck.errors.bio ||
        fullCheck.errors.yearsExperience
      ) {
        onGoToSubStep('identity');
      } else if (
        fullCheck.errors.categoryId ||
        fullCheck.errors.minPrice ||
        fullCheck.errors.maxPrice ||
        fullCheck.errors.additionalServices
      ) {
        onGoToSubStep('services');
      } else if (fullCheck.errors.commune || fullCheck.errors.quartier) {
        onGoToSubStep('zone');
      }
      return;
    }

    setErrors({});
    submittingRef.current = true;
    try {
      onSubmit({
        normalizedEmail: fullCheck.normalizedEmail,
        phoneE164: fullCheck.phoneE164,
        yearsExperience: fullCheck.parsedYearsExperience,
        minPrice: fullCheck.parsedMinPrice,
        maxPrice: fullCheck.parsedMaxPrice,
      });
    } finally {
      window.setTimeout(() => {
        submittingRef.current = false;
      }, 600);
    }
  };

  const canSubmit = isProviderRegisterSubmittable(value) && !isLoading;
  const languagesSelected = value.languages ?? [];
  const specialtiesList = value.specialties ?? [];
  const extraServices = value.additionalServices ?? [];
  const portfolioDrafts = value.portfolioDrafts ?? [];

  return (
    <form
      onSubmit={handleFormSubmit}
      noValidate
      data-testid="provider-registration-form"
      className="flex flex-1 flex-col font-['Manrope',sans-serif]"
    >
      {/* Indicateur d'étape clair et cliquable en retour */}
      <nav aria-label="Étapes d'inscription prestataire" className="mb-5">
        <ol className="grid grid-cols-5 gap-1.5">
          {PROVIDER_STEPS.map((st, idx) => {
            const isActive = idx === activeStepIndex;
            const isCompleted = idx < activeStepIndex;
            return (
              <li key={st.id} className="min-w-0">
                <button
                  type="button"
                  disabled={!isCompleted}
                  onClick={() => {
                    if (isCompleted) onGoToSubStep(st.id);
                  }}
                  className={`flex w-full flex-col items-start gap-1 text-start transition-colors ${
                    isCompleted ? 'cursor-pointer' : 'cursor-default'
                  }`}
                >
                  <span
                    className={`h-1.5 w-full rounded-full transition-colors ${
                      isActive
                        ? 'bg-[#FF7A00]'
                        : isCompleted
                          ? 'bg-[#151515] dark:bg-[#FFFFFF]'
                          : 'bg-[#ECECEC] dark:bg-[#2E2E30]'
                    }`}
                  />
                  <span
                    className={`truncate text-[11px] font-bold ${
                      isActive
                        ? 'text-[#FF7A00]'
                        : isCompleted
                          ? 'text-[#151515] dark:text-[#FFFFFF]'
                          : 'text-[#8E8E93]'
                    }`}
                  >
                    {idx + 1}. {st.shortLabel}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      <h2 className="text-[24px] font-bold leading-tight text-[#151515] dark:text-[#FFFFFF]">
        {activeMeta.title}
      </h2>
      <p className="mt-1.5 mb-6 text-[15px] leading-6 text-[#6E6E6E] dark:text-[#9CA3AF]">
        {activeMeta.subtitle}
      </p>

      {/* ÉTAPE 1 — Informations personnelles */}
      {subStep === 'personal' ? (
        <>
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
            label="Téléphone"
            optional
            inputMode="tel"
            leftIcon={
              <Phone className="h-[20px] w-[20px] text-[#1C2229] dark:text-[#F3F4F6]" />
            }
            value={value.phone ?? ''}
            onChange={(phone) => {
              onChangeValue({ ...value, phone });
              clearError('phone');
            }}
            placeholder="+243 812 345 678"
            autoComplete="tel"
            error={errors.phone}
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

          <div className="mt-auto pt-5">
            <WebPrimaryButton type="submit" label={copy.continueLabel} />
          </div>
        </>
      ) : null}

      {/* ÉTAPE 2 — Identité professionnelle */}
      {subStep === 'identity' ? (
        <>
          <WebAvatarPickerCropper
            value={avatar}
            onChange={onChangeAvatar}
            recommended={true}
          />

          <WebAuthInput
            label="Nom professionnel ou commercial"
            leftIcon={<JobDuotoneIcon className="h-[22px] w-[22px]" />}
            value={value.displayName}
            onChange={(displayName) => {
              onChangeValue({ ...value, displayName });
              clearError('displayName');
            }}
            placeholder="Ex. Atelier Nzuzi Plomberie"
            error={errors.displayName}
          />

          <div className="mb-4">
            <div className="mb-1.5 flex items-baseline justify-between gap-2">
              <label
                htmlFor="provider-bio-textarea"
                className="flex items-baseline gap-1.5 text-[14px] font-semibold leading-5 text-[#151515] dark:text-[#F5F5F5]"
              >
                <span>Présentation professionnelle</span>
                <span className="text-[13px] font-normal text-[#8E8E93] dark:text-[#9CA3AF]">
                  facultatif
                </span>
              </label>
              <span className="text-[12px] font-medium tabular-nums text-[#8E8E93]">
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
              placeholder="Décrivez votre savoir-faire, vos engagements et votre expérience..."
              className="w-full rounded-2xl border-2 border-transparent bg-[#F5F5F7] dark:bg-[#1E1E20] px-3.5 py-3 text-[16px] leading-6 text-[#151515] dark:text-[#FFFFFF] placeholder:text-[#8E8E93] focus:border-[#FF7A00] focus:bg-[#FFFFFF] dark:focus:bg-[#18181A] focus:outline-none"
            />
            {errors.bio ? (
              <p className="mt-1 text-[13px] font-medium text-[#C62828] dark:text-[#FCA5A5]">
                {errors.bio}
              </p>
            ) : null}
          </div>

          <WebAuthInput
            label="Années d'expérience"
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
            <div className="mb-2 flex items-baseline gap-1.5">
              <span className="text-[14px] font-semibold text-[#151515] dark:text-[#F5F5F5]">
                Langues parlées
              </span>
              <span className="text-[13px] font-normal text-[#8E8E93]">
                facultatif
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {REGISTRATION_LANGUAGES.map((lang) => {
                const active = languagesSelected.includes(lang.code);
                return (
                  <button
                    key={lang.code}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleLanguage(lang.code)}
                    className={`min-h-[38px] cursor-pointer rounded-full px-3.5 py-1.5 text-[13px] font-semibold transition-colors ${
                      active
                        ? 'bg-[#FF7A00] text-[#FFFFFF]'
                        : 'bg-[#F5F5F7] text-[#151515] hover:bg-[#ECECEF] dark:bg-[#1E1E20] dark:text-[#E5E5E5]'
                    }`}
                  >
                    {lang.frenchName}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-auto pt-5">
            <WebPrimaryButton type="submit" label={copy.continueLabel} />
          </div>
        </>
      ) : null}

      {/* ÉTAPE 3 — Services et compétences */}
      {subStep === 'services' ? (
        <>
          <div className="mb-4">
            <label
              htmlFor="provider-category-select"
              className="mb-1.5 block text-[14px] font-semibold leading-5 text-[#151515] dark:text-[#F5F5F5]"
            >
              Catégorie principale
            </label>

            {categoriesLoading ? (
              <div className="flex min-h-[54px] items-center rounded-2xl bg-[#F5F5F7] dark:bg-[#1E1E20] px-3.5">
                <SungaLoader variant="inline" label="Chargement des métiers..." />
              </div>
            ) : categories.length > 0 ? (
              <SungaFadeIn>
                <div
                  className={`relative flex min-h-[54px] items-center rounded-2xl border-2 px-3.5 transition-colors focus-within:border-[#FF7A00] focus-within:bg-[#FFFFFF] dark:focus-within:bg-[#18181A] ${
                    errors.categoryId
                      ? 'border-[#C62828] bg-[#FEF2F2] dark:bg-[#450A0A]/40'
                      : 'border-transparent bg-[#F5F5F7] dark:bg-[#1E1E20]'
                  }`}
                >
                  <span
                    className="me-3 flex shrink-0 items-center justify-center"
                    aria-hidden="true"
                  >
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
                        : 'text-[#8E8E93]'
                    }`}
                  >
                    <option value="" className="bg-[#FFFFFF] text-[#8E8E93]">
                      Choisir votre métier principal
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
                    className="pointer-events-none absolute end-3.5 h-[18px] w-[18px] text-[#8E8E93]"
                  />
                </div>
              </SungaFadeIn>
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

          {/* Spécialités */}
          <div className="mb-4">
            <label
              htmlFor="provider-specialty-input"
              className="mb-1.5 flex items-baseline gap-1.5 text-[14px] font-semibold text-[#151515] dark:text-[#F5F5F5]"
            >
              <span>Spécialités</span>
              <span className="text-[13px] font-normal text-[#8E8E93]">
                facultatif
              </span>
            </label>
            <div className="flex gap-2">
              <input
                id="provider-specialty-input"
                type="text"
                value={specialtyInput}
                onChange={(e) => setSpecialtyInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addSpecialty();
                  }
                }}
                placeholder="Ex. Dépannage urgent, Tuyauterie PVC"
                className="min-h-[48px] flex-1 rounded-2xl border-2 border-transparent bg-[#F5F5F7] dark:bg-[#1E1E20] px-3.5 text-[15px] text-[#151515] dark:text-[#FFFFFF] placeholder:text-[#8E8E93] focus:border-[#FF7A00] focus:outline-none"
              />
              <button
                type="button"
                onClick={addSpecialty}
                aria-label="Ajouter la spécialité"
                className="inline-flex min-h-[48px] min-w-[48px] cursor-pointer items-center justify-center rounded-2xl bg-[#151515] text-[#FFFFFF] hover:bg-[#2A2A2A] dark:bg-[#FF7A00]"
              >
                <Plus className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            {specialtiesList.length > 0 ? (
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {specialtiesList.map((spec) => (
                  <button
                    key={spec}
                    type="button"
                    onClick={() => removeSpecialty(spec)}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-[#FFF4EB] dark:bg-[#2E231B] px-3 py-1 text-[13px] font-semibold text-[#FF7A00]"
                  >
                    <span>{spec}</span>
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          {/* Description du service principal */}
          <div className="mb-4">
            <label
              htmlFor="provider-primary-svc-desc"
              className="mb-1.5 flex items-baseline gap-1.5 text-[14px] font-semibold text-[#151515] dark:text-[#F5F5F5]"
            >
              <span>Description du service principal</span>
              <span className="text-[13px] font-normal text-[#8E8E93]">
                facultatif
              </span>
            </label>
            <textarea
              id="provider-primary-svc-desc"
              rows={2}
              value={value.primaryServiceDescription ?? ''}
              onChange={(e) =>
                onChangeValue({
                  ...value,
                  primaryServiceDescription: e.target.value,
                })
              }
              placeholder="Ce qui est inclus dans votre intervention..."
              className="w-full rounded-2xl border-2 border-transparent bg-[#F5F5F7] dark:bg-[#1E1E20] px-3.5 py-2.5 text-[15px] text-[#151515] dark:text-[#FFFFFF] placeholder:text-[#8E8E93] focus:border-[#FF7A00] focus:outline-none"
            />
          </div>

          {/* Tarifs et unité de facturation */}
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

          <div className="mb-5">
            <label
              htmlFor="provider-billing-unit"
              className="mb-1.5 flex items-baseline gap-1.5 text-[14px] font-semibold text-[#151515] dark:text-[#F5F5F5]"
            >
              <span>Unité de facturation</span>
              <span className="text-[13px] font-normal text-[#8E8E93]">
                facultatif
              </span>
            </label>
            <div className="relative flex min-h-[48px] items-center rounded-2xl bg-[#F5F5F7] dark:bg-[#1E1E20] px-3.5">
              <select
                id="provider-billing-unit"
                value={value.primaryBillingUnit ?? 'prestation'}
                onChange={(e) =>
                  onChangeValue({
                    ...value,
                    primaryBillingUnit: e.target.value as ProviderBillingUnit,
                  })
                }
                className="min-h-[46px] w-full cursor-pointer appearance-none bg-transparent pe-6 text-[15px] text-[#151515] dark:text-[#FFFFFF] focus:outline-none"
              >
                {PROVIDER_BILLING_UNITS.map((unit) => (
                  <option key={unit.id} value={unit.id} className="text-[#151515]">
                    {unit.label}
                  </option>
                ))}
              </select>
              <ChevronDown
                className="pointer-events-none absolute end-3.5 h-[18px] w-[18px] text-[#8E8E93]"
                aria-hidden="true"
              />
            </div>
          </div>

          {/* Services supplémentaires */}
          <div className="mb-4 border-t border-[#ECECEC] dark:border-[#2E2E30] pt-4">
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="text-[14px] font-semibold text-[#151515] dark:text-[#F5F5F5]">
                Autres services{' '}
                <span className="font-normal text-[#8E8E93]">facultatif</span>
              </span>
              <button
                type="button"
                onClick={addAdditionalService}
                className="inline-flex min-h-[36px] cursor-pointer items-center gap-1 rounded-full bg-[#FFF4EB] dark:bg-[#2E231B] px-3 text-[13px] font-bold text-[#FF7A00]"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Ajouter</span>
              </button>
            </div>

            {extraServices.length > 0 ? (
              <div className="space-y-3">
                {extraServices.map((svc, idx) => (
                  <div
                    key={svc.id}
                    className="space-y-2 rounded-2xl border border-[#ECECEC] dark:border-[#2E2E30] p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12px] font-bold text-[#6E6E6E]">
                        Service #{idx + 2}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeAdditionalService(svc.id)}
                        aria-label="Supprimer ce service"
                        className="cursor-pointer text-[#8E8E93] hover:text-[#C62828]"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                    <input
                      type="text"
                      value={svc.title}
                      onChange={(e) =>
                        updateAdditionalService(svc.id, { title: e.target.value })
                      }
                      placeholder="Nom du service"
                      className="min-h-[44px] w-full rounded-xl bg-[#F5F5F7] dark:bg-[#1E1E20] px-3 text-[14px] text-[#151515] dark:text-[#FFFFFF] placeholder:text-[#8E8E93] focus:outline-none focus:ring-2 focus:ring-[#FF7A00]"
                    />
                    <input
                      type="text"
                      value={svc.description}
                      onChange={(e) =>
                        updateAdditionalService(svc.id, {
                          description: e.target.value,
                        })
                      }
                      placeholder="Courte description (facultatif)"
                      className="min-h-[42px] w-full rounded-xl bg-[#F5F5F7] dark:bg-[#1E1E20] px-3 text-[14px] text-[#151515] dark:text-[#FFFFFF] placeholder:text-[#8E8E93] focus:outline-none focus:ring-2 focus:ring-[#FF7A00]"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        inputMode="numeric"
                        value={svc.priceFrom}
                        onChange={(e) =>
                          updateAdditionalService(svc.id, {
                            priceFrom: e.target.value.replace(/\D/g, ''),
                          })
                        }
                        placeholder="Prix min"
                        className="min-h-[42px] rounded-xl bg-[#F5F5F7] dark:bg-[#1E1E20] px-3 text-[14px] text-[#151515] dark:text-[#FFFFFF] placeholder:text-[#8E8E93] focus:outline-none focus:ring-2 focus:ring-[#FF7A00]"
                      />
                      <input
                        type="text"
                        inputMode="numeric"
                        value={svc.priceTo}
                        onChange={(e) =>
                          updateAdditionalService(svc.id, {
                            priceTo: e.target.value.replace(/\D/g, ''),
                          })
                        }
                        placeholder="Prix max"
                        className="min-h-[42px] rounded-xl bg-[#F5F5F7] dark:bg-[#1E1E20] px-3 text-[14px] text-[#151515] dark:text-[#FFFFFF] placeholder:text-[#8E8E93] focus:outline-none focus:ring-2 focus:ring-[#FF7A00]"
                      />
                    </div>
                  </div>
                ))}
              </div>
            ) : null}

            {errors.additionalServices ? (
              <p
                role="alert"
                className="mt-2 flex items-center gap-1.5 text-[13px] font-medium text-[#C62828] dark:text-[#FCA5A5]"
              >
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{errors.additionalServices}</span>
              </p>
            ) : null}
          </div>

          <div className="mt-auto pt-4">
            <WebPrimaryButton type="submit" label={copy.continueLabel} />
          </div>
        </>
      ) : null}

      {/* ÉTAPE 4 — Zone d'intervention */}
      {subStep === 'zone' ? (
        <>
          <div className="mb-4 flex min-h-[50px] items-center gap-3 rounded-2xl bg-[#F5F5F7] dark:bg-[#1E1E20] px-3.5 text-[15px] font-semibold text-[#151515] dark:text-[#FFFFFF]">
            <MapPin className="h-5 w-5 shrink-0 text-[#FF7A00]" aria-hidden="true" />
            <span>Kinshasa, RDC</span>
          </div>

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

          <div className="mb-4">
            <div className="mb-1.5 flex items-baseline gap-1.5">
              <span className="text-[14px] font-semibold leading-5 text-[#151515] dark:text-[#F5F5F5]">
                Zones supplémentaires
              </span>
              <span className="text-[13px] font-normal text-[#8E8E93]">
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
                      : 'text-[#8E8E93]'
                  }`}
                >
                  {value.serviceAreas.length > 0
                    ? `${value.serviceAreas.length} commune(s) sélectionnée(s)`
                    : 'Ajouter des communes'}
                </span>
              </div>
              <ChevronRight
                className="h-[18px] w-[18px] shrink-0 text-[#8E8E93]"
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

          <div className="mt-auto pt-5">
            <WebPrimaryButton type="submit" label={copy.continueLabel} />
          </div>
        </>
      ) : null}

      {/* ÉTAPE 5 — Présentation et finalisation */}
      {subStep === 'preview' ? (
        <>
          {/* Sélection optionnelle de photos/vidéos (préparées pour envoi après activation) */}
          <div className="mb-5 space-y-2.5">
            <div className="flex items-baseline gap-1.5">
              <span className="text-[14px] font-semibold text-[#151515] dark:text-[#FFFFFF]">
                Réalisations
              </span>
              <span className="text-[13px] font-normal text-[#8E8E93]">
                facultatif
              </span>
            </div>
            <p className="text-[13px] leading-5 text-[#6E6E6E] dark:text-[#9CA3AF]">
              Vos médias seront téléversés en privé dans votre espace prestataire juste après confirmation de votre e-mail.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => photoInputRef.current?.click()}
                className="flex min-h-[46px] cursor-pointer items-center justify-center gap-2 rounded-2xl border border-[#E5E5E5] dark:border-[#2E2E30] bg-[#FFFFFF] dark:bg-[#1E1E20] px-3 text-[13px] font-semibold text-[#151515] dark:text-[#FFFFFF] hover:border-[#FF7A00]"
              >
                <ImagePlus className="h-4 w-4 text-[#FF7A00]" aria-hidden="true" />
                <span>Ajouter des photos</span>
              </button>
              <button
                type="button"
                onClick={() => videoInputRef.current?.click()}
                className="flex min-h-[46px] cursor-pointer items-center justify-center gap-2 rounded-2xl border border-[#E5E5E5] dark:border-[#2E2E30] bg-[#FFFFFF] dark:bg-[#1E1E20] px-3 text-[13px] font-semibold text-[#151515] dark:text-[#FFFFFF] hover:border-[#FF7A00]"
              >
                <Video className="h-4 w-4 text-[#FF7A00]" aria-hidden="true" />
                <span>Ajouter une vidéo</span>
              </button>
            </div>
            <input
              ref={photoInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              className="hidden"
              onChange={(e) => {
                handleAddPortfolioFiles(e.target.files, 'image');
                e.target.value = '';
              }}
            />
            <input
              ref={videoInputRef}
              type="file"
              accept="video/mp4,video/webm,video/quicktime"
              className="hidden"
              onChange={(e) => {
                handleAddPortfolioFiles(e.target.files, 'video');
                e.target.value = '';
              }}
            />

            {portfolioDrafts.length > 0 ? (
              <div className="flex flex-wrap gap-2 pt-1">
                {portfolioDrafts.map((item) => (
                  <div
                    key={item.id}
                    className="relative flex h-16 w-16 items-center justify-center overflow-hidden rounded-xl bg-[#151515]"
                  >
                    {item.mediaType === 'image' && item.previewUrl ? (
                      <img
                        src={item.previewUrl}
                        alt={item.fileName}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <Video className="h-5 w-5 text-[#FF7A00]" aria-hidden="true" />
                    )}
                    <button
                      type="button"
                      onClick={() => removePortfolioItem(item.id)}
                      aria-label={`Retirer ${item.fileName}`}
                      className="absolute top-1 end-1 flex h-5 w-5 cursor-pointer items-center justify-center rounded-full bg-[#151515]/80 text-[#FFFFFF]"
                    >
                      <X className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            ) : null}
          </div>

          {/* Aperçu fidèle du profil public */}
          <div className="mb-5 rounded-2xl border border-[#ECECEC] dark:border-[#2E2E30] bg-[#FAFAFA] dark:bg-[#1C1C1E] p-4">
            <p className="mb-3 text-[12px] font-bold uppercase tracking-[0.06em] text-[#8E8E93]">
              Aperçu de votre profil
            </p>
            <div className="flex items-center gap-3">
              {avatar?.previewUrl ? (
                <img
                  src={avatar.previewUrl}
                  alt={value.displayName || 'Avatar'}
                  className="h-14 w-14 rounded-full object-cover ring-2 ring-[#FF7A00]"
                />
              ) : (
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[#151515] text-[16px] font-extrabold text-[#FFFFFF] ring-2 ring-[#FF7A00]">
                  {(value.displayName || `${value.firstName} ${value.lastName}`)
                    .trim()
                    .slice(0, 2)
                    .toUpperCase() || 'PR'}
                </div>
              )}
              <div className="min-w-0">
                <p className="truncate text-[16px] font-bold text-[#151515] dark:text-[#FFFFFF]">
                  {value.displayName.trim() ||
                    `${value.firstName} ${value.lastName}`.trim() ||
                    'Nom professionnel'}
                </p>
                <p className="flex items-center gap-1 truncate text-[13px] text-[#6E6E6E] dark:text-[#9CA3AF]">
                  <Briefcase className="h-3.5 w-3.5 text-[#FF7A00]" aria-hidden="true" />
                  <span>{selectedCategory?.name || 'Catégorie non sélectionnée'}</span>
                </p>
                <p className="flex items-center gap-1 truncate text-[13px] text-[#6E6E6E] dark:text-[#9CA3AF]">
                  <MapPin className="h-3.5 w-3.5 text-[#FF7A00]" aria-hidden="true" />
                  <span>
                    {[value.quartier.trim(), value.commune, 'Kinshasa']
                      .filter(Boolean)
                      .join(', ')}
                  </span>
                </p>
              </div>
            </div>

            {value.bio.trim() ? (
              <p className="mt-3 text-[13px] leading-5 text-[#4A4A4A] dark:text-[#C7C7C2]">
                {value.bio.trim()}
              </p>
            ) : null}

            {(value.minPrice || value.maxPrice || extraServices.length > 0) ? (
              <p className="mt-2.5 text-[13px] font-semibold text-[#151515] dark:text-[#FFFFFF]">
                {value.minPrice && value.maxPrice
                  ? `${value.minPrice} – ${value.maxPrice} CDF`
                  : value.minPrice
                    ? `À partir de ${value.minPrice} CDF`
                    : value.maxPrice
                      ? `Jusqu’à ${value.maxPrice} CDF`
                      : ''}
                {extraServices.length > 0
                  ? `${value.minPrice || value.maxPrice ? ' · ' : ''}+${extraServices.length} service(s)`
                  : ''}
              </p>
            ) : null}
          </div>

          <p className="mb-4 flex items-start gap-2 text-[13px] leading-5 text-[#6E6E6E] dark:text-[#9CA3AF]">
            <ShieldCheck
              className="mt-0.5 h-4 w-4 shrink-0 text-[#FF7A00]"
              aria-hidden="true"
            />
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
              <Info
                className="mt-0.5 h-[18px] w-[18px] shrink-0 text-[#FF7A00]"
                aria-hidden="true"
              />
              <span>{noticeMessage}</span>
            </div>
          ) : null}

          <div className="mt-auto pt-3">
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
                          <Check
                            className="h-5 w-5 shrink-0 stroke-[2.5] text-[#FF7A00]"
                            aria-hidden="true"
                          />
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
