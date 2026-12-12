import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  MapPin,
  Navigation,
  ShieldCheck,
  User,
} from 'lucide-react';
import { CountryDialCode, DEFAULT_COUNTRY_CODE } from '../data/countryCodes';
import { KINSHASA_COMMUNES } from '../data/kinshasaCommunes';
import {
  AccountType,
  executeIsolatedRegister,
  formatPhoneDisplay,
  isRegisterFormSubmittable,
  RegisterFormInput,
  RegisterValidationErrors,
  sanitizePhoneDigits,
  validateRegisterFields,
} from '../utils/authValidation';
import { WebAccountTypeSelector } from './WebAccountTypeSelector';
import { WebAuthInput, WebSelectOption } from './WebAuthInput';
import { WebBrandHeader } from './WebBrandHeader';
import { WebGlassCard } from './WebGlassCard';
import { WebPrimaryButton } from './WebPrimaryButton';

export interface RegisterDemoSeed {
  accountType: AccountType;
  lastName: string;
  middleName: string;
  firstName: string;
  dialCode: string;
  phoneDigits: string;
  commune: string;
  quartier: string;
}

interface WebRegisterScreenProps {
  onNavigateToLogin: () => void;
  onRegisterDemoSuccess?: (seed: RegisterDemoSeed) => void;
}

export const WebRegisterScreen: React.FC<WebRegisterScreenProps> = ({
  onNavigateToLogin,
  onRegisterDemoSuccess,
}) => {
  const [accountType, setAccountType] = useState<AccountType | null>(null);
  const [lastName, setLastName] = useState('');
  const [middleName, setMiddleName] = useState('');
  const [firstName, setFirstName] = useState('');
  const [selectedCountry, setSelectedCountry] = useState<CountryDialCode>(DEFAULT_COUNTRY_CODE);
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [commune, setCommune] = useState('');
  const [quartier, setQuartier] = useState('');

  const [errors, setErrors] = useState<RegisterValidationErrors>({});
  const [isLoading, setIsLoading] = useState(false);
  const [noticeMessage, setNoticeMessage] = useState<string | null>(null);

  const communeOptions = useMemo<readonly WebSelectOption[]>(
    () => KINSHASA_COMMUNES.map((c) => ({ id: c.id, label: c.name })),
    [],
  );

  const formInput: RegisterFormInput = {
    accountType,
    lastName,
    middleName,
    firstName,
    phone,
    password,
    confirmPassword,
    commune,
    quartier,
  };

  const isSubmitEnabled = isRegisterFormSubmittable(formInput);

  const clearFieldError = (field: keyof RegisterValidationErrors) => {
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: undefined }));
    }
    if (noticeMessage) {
      setNoticeMessage(null);
    }
  };

  const handlePhoneChange = (rawText: string) => {
    setPhone(formatPhoneDisplay(rawText, selectedCountry.maxDigits));
    clearFieldError('phone');
  };

  const handleCountrySelect = (country: CountryDialCode) => {
    setSelectedCountry(country);
    setPhone((prev) => formatPhoneDisplay(prev, country.maxDigits));
    clearFieldError('phone');
  };

  /**
   * Fonction isolée prête pour connecter ultérieurement le véritable
   * service d'inscription SUNGA. Aucun mot de passe n'est stocké localement.
   */
  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setNoticeMessage(null);

    const validation = validateRegisterFields(formInput, selectedCountry);
    if (!validation.isValid) {
      setErrors(validation.errors);
      return;
    }

    setErrors({});
    setIsLoading(true);

    try {
      const outcome = await executeIsolatedRegister({
        input: formInput,
        country: selectedCountry,
      });

      if (outcome.status === 'validation_error' && outcome.errors) {
        setErrors(outcome.errors);
        return;
      }

      setNoticeMessage(outcome.message);
      if (accountType) {
        onRegisterDemoSuccess?.({
          accountType,
          lastName: lastName.trim(),
          middleName: middleName.trim(),
          firstName: firstName.trim(),
          dialCode: selectedCountry.dialCode,
          phoneDigits: sanitizePhoneDigits(phone),
          commune,
          quartier: quartier.trim(),
        });
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <main className="relative z-10 mx-auto flex w-full max-w-[480px] flex-col items-center">
      {/* Bouton de retour vers la connexion */}
      <div className="mb-3 flex w-full items-center justify-start">
        <button
          type="button"
          onClick={onNavigateToLogin}
          className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-[#343B5C] bg-[#05091F]/75 px-3.5 py-2 text-[13.5px] font-medium text-[#F5F7FF] transition-colors hover:border-[#087FF5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#087FF5]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Retour</span>
        </button>
      </div>

      {/* En-tête SUNGA réutilisé */}
      <WebBrandHeader showTagline={false} />

      <WebGlassCard maxWidthClass="max-w-[480px]">
        <form onSubmit={handleRegister} noValidate>
          {/* Titre et sous-titre */}
          <div className="mb-5 text-center">
            <h2 className="text-[25px] font-bold tracking-[0.01em] text-[#F5F7FF] leading-tight">
              Rejoignez SUNGA
            </h2>
            <p className="mx-auto mt-1.5 max-w-[360px] text-[14px] font-normal leading-5 text-[#F5F7FF]/75">
              Créez votre compte et trouvez les bonnes personnes pour vous aider, ou
              proposez vos services.
            </p>
          </div>

          {/* Choix du type de compte */}
          <WebAccountTypeSelector
            value={accountType}
            onChange={(next) => {
              setAccountType(next);
              clearFieldError('accountType');
            }}
            error={errors.accountType}
          />

          {/* 1. Nom */}
          <WebAuthInput
            label="Nom"
            leftIcon={<User className="h-[18px] w-[18px]" />}
            value={lastName}
            onChange={(val) => {
              setLastName(val);
              clearFieldError('lastName');
            }}
            placeholder="Ex. Kabila"
            autoComplete="family-name"
            error={errors.lastName}
            entranceDelay={0.34}
          />

          {/* 2. Postnom & 3. Prénom */}
          <div className="grid grid-cols-1 gap-x-3 sm:grid-cols-2">
            <WebAuthInput
              label="Postnom"
              leftIcon={<User className="h-[18px] w-[18px]" />}
              value={middleName}
              onChange={(val) => {
                setMiddleName(val);
                clearFieldError('middleName');
              }}
              placeholder="Optionnel"
              autoComplete="additional-name"
              error={errors.middleName}
              entranceDelay={0.37}
            />

            <WebAuthInput
              label="Prénom"
              leftIcon={<User className="h-[18px] w-[18px]" />}
              value={firstName}
              onChange={(val) => {
                setFirstName(val);
                clearFieldError('firstName');
              }}
              placeholder="Ex. Grâce"
              autoComplete="given-name"
              error={errors.firstName}
              entranceDelay={0.4}
            />
          </div>

          {/* 4. Numéro de téléphone */}
          <WebAuthInput
            label="Numéro de téléphone"
            isPhone
            selectedCountry={selectedCountry}
            onSelectCountry={handleCountrySelect}
            value={phone}
            onChange={handlePhoneChange}
            placeholder={selectedCountry.placeholder}
            autoComplete="tel-national"
            error={errors.phone}
            entranceDelay={0.43}
          />

          {/* 5. Mot de passe */}
          <WebAuthInput
            label="Mot de passe"
            isPassword
            value={password}
            onChange={(val) => {
              setPassword(val);
              clearFieldError('password');
              if (errors.confirmPassword) {
                clearFieldError('confirmPassword');
              }
            }}
            placeholder="Minimum 6 caractères"
            autoComplete="new-password"
            error={errors.password}
            entranceDelay={0.46}
          />

          {/* 6. Confirmer le mot de passe */}
          <WebAuthInput
            label="Confirmer le mot de passe"
            isPassword
            leftIcon={<ShieldCheck className="h-[18px] w-[18px]" />}
            value={confirmPassword}
            onChange={(val) => {
              setConfirmPassword(val);
              clearFieldError('confirmPassword');
            }}
            placeholder="Retapez votre mot de passe"
            autoComplete="new-password"
            error={errors.confirmPassword}
            entranceDelay={0.49}
          />

          {/* 7. Commune & 8. Quartier */}
          <div className="grid grid-cols-1 gap-x-3 sm:grid-cols-2">
            <WebAuthInput
              label="Commune"
              leftIcon={<MapPin className="h-[18px] w-[18px]" />}
              value={commune}
              onChange={(val) => {
                setCommune(val);
                clearFieldError('commune');
              }}
              placeholder="Choisir une commune"
              selectOptions={communeOptions}
              error={errors.commune}
              entranceDelay={0.52}
            />

            <WebAuthInput
              label="Quartier"
              leftIcon={<Navigation className="h-[18px] w-[18px]" />}
              value={quartier}
              onChange={(val) => {
                setQuartier(val);
                clearFieldError('quartier');
              }}
              placeholder="Ex. Socimat"
              error={errors.quartier}
              entranceDelay={0.55}
            />
          </div>

          {/* Message de démonstration après validation locale */}
          {noticeMessage ? (
            <div
              role="status"
              aria-live="polite"
              className="mb-4 flex items-start gap-2.5 rounded-xl border border-[#087FF5]/35 bg-[#087FF5]/[0.12] px-3 py-2.5 text-[13px] leading-[18px] text-[#F5F7FF]"
            >
              <CheckCircle2
                className="mt-0.5 h-4 w-4 shrink-0 text-[#087FF5]"
                aria-hidden="true"
              />
              <span>{noticeMessage}</span>
            </div>
          ) : null}

          {/* Bouton principal */}
          <WebPrimaryButton
            label="Créer mon compte"
            disabled={!isSubmitEnabled}
            loading={isLoading}
            entranceDelay={0.58}
          />

          {/* Lien vers la connexion */}
          <div className="mt-4 flex flex-wrap items-center justify-center gap-x-1.5 text-center text-[13.5px] leading-5">
            <span className="text-[#F5F7FF]/75">Vous avez déjà un compte ?</span>
            <button
              type="button"
              onClick={onNavigateToLogin}
              className="inline-flex min-h-[44px] cursor-pointer items-center px-1 font-medium text-[#087FF5] transition-opacity hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#087FF5]"
            >
              Se connecter
            </button>
          </div>
        </form>
      </WebGlassCard>
    </main>
  );
};
