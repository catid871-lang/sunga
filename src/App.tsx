import React, { useState } from 'react';
import { Info } from 'lucide-react';
import { CountryDialCode, DEFAULT_COUNTRY_CODE } from './data/countryCodes';
import {
  executeIsolatedLogin,
  formatPhoneDisplay,
  isLoginFormSubmittable,
  LoginValidationErrors,
  validateLoginFields,
} from './utils/authValidation';
import { WebAuthInput } from './components/WebAuthInput';
import { WebBackgroundEffects } from './components/WebBackgroundEffects';
import { WebBrandHeader } from './components/WebBrandHeader';
import { WebGlassCard } from './components/WebGlassCard';
import { WebPrimaryButton } from './components/WebPrimaryButton';
import { WebRegisterScreen } from './components/WebRegisterScreen';

type AuthRoute = 'login' | 'register';

export default function App() {
  const [activeRoute, setActiveRoute] = useState<AuthRoute>('login');
  const [selectedCountry, setSelectedCountry] = useState<CountryDialCode>(DEFAULT_COUNTRY_CODE);
  const [phoneNumber, setPhoneNumber] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<LoginValidationErrors>({});
  const [isLoading, setIsLoading] = useState(false);
  const [noticeMessage, setNoticeMessage] = useState<string | null>(null);

  const isSubmitEnabled = isLoginFormSubmittable(phoneNumber, password);

  const handlePhoneChange = (rawText: string) => {
    setPhoneNumber(formatPhoneDisplay(rawText, selectedCountry.maxDigits));
    if (errors.phone) {
      setErrors((prev) => ({ ...prev, phone: undefined }));
    }
    if (noticeMessage) {
      setNoticeMessage(null);
    }
  };

  const handlePasswordChange = (text: string) => {
    setPassword(text);
    if (errors.password) {
      setErrors((prev) => ({ ...prev, password: undefined }));
    }
    if (noticeMessage) {
      setNoticeMessage(null);
    }
  };

  const handleCountrySelect = (country: CountryDialCode) => {
    setSelectedCountry(country);
    setPhoneNumber((prev) => formatPhoneDisplay(prev, country.maxDigits));
    setErrors((prev) => ({ ...prev, phone: undefined }));
  };

  /**
   * Fonction isolée prête pour intégrer ultérieurement le véritable
   * système d'authentification SUNGA. Aucun mot de passe n'est stocké localement.
   */
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setNoticeMessage(null);

    const localValidation = validateLoginFields(phoneNumber, password, selectedCountry);
    if (!localValidation.isValid) {
      setErrors(localValidation.errors);
      return;
    }

    setErrors({});
    setIsLoading(true);

    try {
      const outcome = await executeIsolatedLogin({
        phoneInput: phoneNumber,
        passwordInput: password,
        country: selectedCountry,
      });

      if (outcome.status === 'validation_error' && outcome.errors) {
        setErrors(outcome.errors);
        return;
      }

      setNoticeMessage(outcome.message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleForgotPassword = () => {
    setNoticeMessage(
      'La récupération de mot de passe par SMS sera activée dans une prochaine phase.',
    );
  };

  const navigateTo = (route: AuthRoute) => {
    setActiveRoute(route);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  return (
    <div className="relative flex min-h-dvh w-full flex-col justify-center overflow-x-hidden bg-black px-4 py-6 sm:px-6 sm:py-10">
      <WebBackgroundEffects />

      {activeRoute === 'register' ? (
        <WebRegisterScreen onNavigateToLogin={() => navigateTo('login')} />
      ) : (
        <main className="relative z-10 mx-auto flex w-full max-w-[420px] flex-col items-center">
          {/* A. En-tête de marque */}
          <WebBrandHeader />

          {/* Carte Glassmorphism */}
          <WebGlassCard>
            <form onSubmit={handleLogin} noValidate>
              {/* B. Titre principal */}
              <div className="mb-6 text-center">
                <h2 className="text-[25px] font-bold tracking-[0.01em] text-[#F5F7FF] leading-tight">
                  Bon retour !
                </h2>
                <p className="mt-1.5 text-[14px] font-normal leading-5 text-[#F5F7FF]/75">
                  Connectez-vous pour continuer avec SUNGA.
                </p>
              </div>

              {/* C. Champ numéro de téléphone */}
              <WebAuthInput
                label="Numéro de téléphone"
                isPhone
                selectedCountry={selectedCountry}
                onSelectCountry={handleCountrySelect}
                value={phoneNumber}
                onChange={handlePhoneChange}
                placeholder={selectedCountry.placeholder}
                autoComplete="tel-national"
                error={errors.phone}
                entranceDelay={0.36}
              />

              {/* D. Champ mot de passe */}
              <WebAuthInput
                label="Mot de passe"
                isPassword
                value={password}
                onChange={handlePasswordChange}
                placeholder="Votre mot de passe"
                autoComplete="current-password"
                error={errors.password}
                entranceDelay={0.42}
              />

              {/* E. Mot de passe oublié */}
              <div className="-mt-1 mb-4 flex justify-end">
                <button
                  type="button"
                  onClick={handleForgotPassword}
                  className="min-h-[40px] cursor-pointer px-1 text-[13.5px] font-medium text-[#087FF5] transition-opacity hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#087FF5]"
                >
                  Mot de passe oublié ?
                </button>
              </div>

              {/* Message contextuel non trompeur */}
              {noticeMessage ? (
                <div
                  role="status"
                  aria-live="polite"
                  className="mb-4 flex items-start gap-2.5 rounded-xl border border-[#087FF5]/35 bg-[#087FF5]/[0.12] px-3 py-2.5 text-[13px] leading-[18px] text-[#F5F7FF]"
                >
                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#087FF5]" aria-hidden="true" />
                  <span>{noticeMessage}</span>
                </div>
              ) : null}

              {/* F. Bouton de connexion */}
              <WebPrimaryButton
                label="Se connecter"
                disabled={!isSubmitEnabled}
                loading={isLoading}
                entranceDelay={0.48}
              />

              {/* G. Création de compte */}
              <div className="mt-4 flex flex-wrap items-center justify-center gap-x-1.5 text-center text-[13.5px] leading-5">
                <span className="text-[#F5F7FF]/75">Vous n'avez pas encore de compte ?</span>
                <button
                  type="button"
                  onClick={() => navigateTo('register')}
                  className="inline-flex min-h-[44px] cursor-pointer items-center px-1 font-medium text-[#087FF5] transition-opacity hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#087FF5]"
                >
                  Créer un compte
                </button>
              </div>
            </form>
          </WebGlassCard>
        </main>
      )}
    </div>
  );
}
