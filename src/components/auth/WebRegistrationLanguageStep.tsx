import React from 'react';
import { Check } from 'lucide-react';
import 'flag-icons/css/flag-icons.min.css';
import { RegisterFlowCopy } from '../../i18n/registerLocales';
import {
  REGISTRATION_LANGUAGES,
  RegistrationLanguageCode,
} from '../../utils/authValidation';
import { WebPrimaryButton } from '../WebPrimaryButton';

interface WebRegistrationLanguageStepProps {
  selectedLanguage: RegistrationLanguageCode;
  copy: RegisterFlowCopy;
  onSelectLanguage: (code: RegistrationLanguageCode) => void;
  onContinue: () => void;
  onNavigateToLogin: () => void;
}

const FLAG_BY_REG_LANGUAGE: Record<RegistrationLanguageCode, string> = {
  fr: 'fr',
  ln: 'cd',
  en: 'gb',
  sw: 'cd',
  kg: 'cd',
  lua: 'cd',
};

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
    <div className="flex flex-1 flex-col font-['Manrope',sans-serif]">
      <h2 className="text-[24px] font-bold leading-tight text-[#151515] dark:text-[#FFFFFF]">
        Choisissez votre langue
      </h2>

      <div
        role="radiogroup"
        aria-label="Choisissez votre langue"
        className="-mx-4 mt-5 flex-1"
      >
        {REGISTRATION_LANGUAGES.map((lang, idx) => {
          const isSelected = selectedLanguage === lang.code;
          const isLast = idx === REGISTRATION_LANGUAGES.length - 1;
          const flagCode = FLAG_BY_REG_LANGUAGE[lang.code] ?? 'cd';

          return (
            <div key={lang.code} className="relative">
              <button
                type="button"
                role="radio"
                aria-checked={isSelected}
                onClick={() => onSelectLanguage(lang.code)}
                className="flex min-h-[64px] w-full cursor-pointer items-center justify-between gap-3.5 px-4 py-3 text-start transition-colors active:bg-[#F5F5F7] dark:active:bg-[#222224] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#FF7A00]"
              >
                <div className="flex min-w-0 items-center gap-3.5">
                  <span
                    aria-hidden="true"
                    className={`fi fi-${flagCode} fis block h-[24px] w-[32px] shrink-0 overflow-hidden rounded-[4px] bg-cover bg-center ring-1 ring-[#DEDEDE] dark:ring-[#3A3A3D]`}
                    style={{ width: '32px', height: '24px' }}
                  />
                  <div className="min-w-0">
                    <p
                      className={`truncate text-[16px] font-semibold leading-5 ${
                        isSelected
                          ? 'text-[#FF7A00]'
                          : 'text-[#151515] dark:text-[#FFFFFF]'
                      }`}
                    >
                      {lang.nativeName}
                    </p>
                    <p className="mt-0.5 truncate text-[13px] font-normal leading-4 text-[#8E8E93] dark:text-[#9CA3AF]">
                      {lang.frenchName}
                    </p>
                  </div>
                </div>

                {isSelected ? (
                  <Check
                    className="h-5 w-5 shrink-0 stroke-[2.5] text-[#FF7A00]"
                    aria-hidden="true"
                  />
                ) : null}
              </button>

              {!isLast ? (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute bottom-0 end-4 start-[62px] h-px bg-[#ECECEC] dark:bg-[#2E2E30]"
                />
              ) : null}
            </div>
          );
        })}
      </div>

      <div className="mt-auto pt-8">
        <WebPrimaryButton
          type="button"
          label={copy.continueLabel}
          onClick={onContinue}
        />

        <div className="mt-4 flex flex-wrap items-center justify-center gap-x-1 text-center text-[15px]">
          <span className="text-[#6E6E6E] dark:text-[#9CA3AF]">
            {copy.loginPrompt}
          </span>
          <button
            type="button"
            onClick={onNavigateToLogin}
            className="inline-flex min-h-[40px] cursor-pointer items-center px-1 font-bold text-[#FF7A00] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7A00]"
          >
            {copy.loginAction}
          </button>
        </div>
      </div>
    </div>
  );
};
