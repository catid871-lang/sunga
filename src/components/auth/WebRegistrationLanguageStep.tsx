import React from 'react';
import { Check, Globe } from 'lucide-react';
import { RegisterFlowCopy } from '../../i18n/registerLocales';
import {
  REGISTRATION_LANGUAGES,
  RegistrationLanguageCode,
} from '../../utils/authValidation';

interface WebRegistrationLanguageStepProps {
  selectedLanguage: RegistrationLanguageCode;
  copy: RegisterFlowCopy;
  onSelectLanguage: (code: RegistrationLanguageCode) => void;
  onContinue: () => void;
  onNavigateToLogin: () => void;
}

export const WebRegistrationLanguageStep: React.FC<
  WebRegistrationLanguageStepProps
> = ({
  selectedLanguage,
  copy,
  onSelectLanguage,
  onContinue,
  onNavigateToLogin,
}) => {
  return (
    <div>
      <div className="mb-6 text-center">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FF7900]/12 text-[#FF7900]">
          <Globe className="h-6 w-6" aria-hidden="true" />
        </div>
        <h2 className="text-[1.625rem] font-bold leading-tight text-[#000000] dark:text-[#FFFFFF] [text-wrap:balance]">
          {copy.languageTitle}
        </h2>
        <p className="mx-auto mt-2 max-w-[440px] text-[0.9375rem] leading-6 text-[#4D4D4D] dark:text-[#CBD5E1]">
          {copy.languageSubtitle}
        </p>
      </div>

      <div
        role="radiogroup"
        aria-label={copy.languageTitle}
        className="grid grid-cols-1 gap-3 sm:grid-cols-2"
      >
        {REGISTRATION_LANGUAGES.map((lang) => {
          const isSelected = selectedLanguage === lang.code;
          return (
            <button
              key={lang.code}
              type="button"
              role="radio"
              aria-checked={isSelected}
              onClick={() => onSelectLanguage(lang.code)}
              className={`flex min-h-[78px] cursor-pointer items-center justify-between gap-3 rounded-2xl border-[1.5px] px-4 py-3.5 text-left transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7900] ${
                isSelected
                  ? 'border-[#FF7900] bg-[#FF7900]/[0.08]'
                  : 'border-[#D9D9D9] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#121A2C] hover:border-[#FF7900]'
              }`}
            >
              <div className="min-w-0">
                <p className="text-[1.0625rem] font-bold leading-6 text-[#000000] dark:text-[#FFFFFF]">
                  {lang.nativeName}
                </p>
                <p className="text-[0.8125rem] leading-5 text-[#737373] dark:text-[#94A3B8]">
                  {lang.frenchName}
                </p>
              </div>

              <span
                aria-hidden="true"
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 transition-colors ${
                  isSelected
                    ? 'border-[#FF7900] bg-[#FF7900] text-[#FFFFFF]'
                    : 'border-[#D9D9D9] dark:border-[#475569] bg-[#F2F2F2] dark:bg-[#0F172A]'
                }`}
              >
                {isSelected ? <Check className="h-4 w-4 stroke-[3]" /> : null}
              </span>
            </button>
          );
        })}
      </div>

      <button
        type="button"
        onClick={onContinue}
        className="mt-6 flex min-h-[54px] w-full cursor-pointer items-center justify-center rounded-2xl bg-[#FF7900] px-5 py-3.5 text-[1rem] font-bold text-[#FFFFFF] shadow-[0_8px_20px_rgba(255,121,0,0.25)] transition-colors hover:bg-[#FF922E] active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#000000]"
      >
        {copy.continueLabel}
      </button>

      <div className="mt-5 flex flex-wrap items-center justify-center gap-x-1.5 text-center text-[0.9375rem] leading-6">
        <span className="text-[#4D4D4D] dark:text-[#CBD5E1]">{copy.loginPrompt}</span>
        <button
          type="button"
          onClick={onNavigateToLogin}
          className="inline-flex min-h-[44px] cursor-pointer items-center px-1.5 font-bold text-[#FF7900] transition-opacity hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7900]"
        >
          {copy.loginAction}
        </button>
      </div>
    </div>
  );
};
