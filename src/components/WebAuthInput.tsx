import React, { useId, useState } from 'react';
import {
  AlertCircle,
  ChevronDown,
  Eye,
  EyeOff,
  KeyRound,
  Phone,
} from 'lucide-react';
import { CountryDialCode, SUPPORTED_COUNTRY_CODES } from '../data/countryCodes';
import {
  EmailDuotoneIcon,
  PasswordDuotoneIcon,
} from './icons/AuthDuotoneIcons';
import { useSungaI18n } from '../i18n';
import { getUiChromeCopy } from '../i18n/locales/uiChrome25';

export interface WebSelectOption {
  id: string;
  label: string;
}

interface WebAuthInputProps {
  label: string;
  optional?: boolean;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  error?: string;
  entranceDelay?: number;
  isEmail?: boolean;
  isOtp?: boolean;
  isPhone?: boolean;
  isPassword?: boolean;
  leftIcon?: React.ReactNode;
  selectedCountry?: CountryDialCode;
  onSelectCountry?: (country: CountryDialCode) => void;
  selectOptions?: readonly WebSelectOption[];
  autoComplete?: string;
  maxLength?: number;
  inputMode?: React.HTMLAttributes<HTMLInputElement>['inputMode'];
}

export const WebAuthInput: React.FC<WebAuthInputProps> = ({
  label,
  optional = false,
  value,
  onChange,
  placeholder,
  error,
  entranceDelay = 0,
  isEmail = false,
  isOtp = false,
  isPhone = false,
  isPassword = false,
  leftIcon,
  selectedCountry,
  onSelectCountry,
  selectOptions,
  autoComplete,
  maxLength,
  inputMode,
}) => {
  const { language } = useSungaI18n();
  const chrome = getUiChromeCopy(language);
  const inputId = useId();
  const errorId = useId();

  const [isFocused, setIsFocused] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const isSelectMode = Boolean(selectOptions && selectOptions.length > 0);

  const inputType = isPassword
    ? showPassword
      ? 'text'
      : 'password'
    : isEmail
      ? 'email'
      : isPhone
        ? 'tel'
        : 'text';

  return (
    <div
      className="mb-4 font-['Manrope',sans-serif]"
      style={entranceDelay > 0 ? { animationDelay: `${entranceDelay}s` } : undefined}
    >
      <label
        htmlFor={inputId}
        className="mb-1.5 flex items-baseline gap-1.5 text-[14px] font-semibold leading-5 text-[#151515] dark:text-[#F5F5F5]"
      >
        <span>{label}</span>
        {optional ? (
          <span className="text-[13px] font-normal text-[#8E8E93] dark:text-[#9CA3AF]">
            facultatif
          </span>
        ) : null}
      </label>

      <div
        className={`flex min-h-[54px] items-center rounded-2xl border-2 px-3.5 transition-colors duration-150 ${
          error
            ? 'border-[#C62828] bg-[#FEF2F2] dark:bg-[#450A0A]/40'
            : isFocused
              ? 'border-[#FF7A00] bg-[#FFFFFF] dark:bg-[#18181A]'
              : 'border-transparent bg-[#F5F5F7] dark:bg-[#1E1E20]'
        }`}
      >
        <span
          aria-hidden="true"
          className="me-3 flex shrink-0 items-center justify-center"
        >
          {leftIcon ? (
            leftIcon
          ) : isEmail ? (
            <EmailDuotoneIcon className="h-[22px] w-[22px]" />
          ) : isPassword ? (
            <PasswordDuotoneIcon className="h-[22px] w-[22px]" />
          ) : isOtp ? (
            <KeyRound className="h-[22px] w-[22px] text-[#1C2229] dark:text-[#F3F4F6]" />
          ) : isPhone ? (
            <Phone className="h-[22px] w-[22px] text-[#1C2229] dark:text-[#F3F4F6]" />
          ) : null}
        </span>

        {isPhone && selectedCountry && onSelectCountry ? (
          <div className="relative me-3 flex min-h-[44px] shrink-0 items-center border-e border-[#E5E5E5] dark:border-[#2E2E2E] pe-3">
            <span className="pointer-events-none flex items-center gap-1 text-[16px] font-medium text-[#151515] dark:text-[#FFFFFF] tabular-nums">
              <span>{selectedCountry.dialCode}</span>
              <ChevronDown
                aria-hidden="true"
                className="h-4 w-4 text-[#6E6E6E] dark:text-[#9CA3AF]"
              />
            </span>
            <select
              aria-label="Indicatif international"
              value={selectedCountry.iso}
              onChange={(e) => {
                const next = SUPPORTED_COUNTRY_CODES.find((c) => c.iso === e.target.value);
                if (next) onSelectCountry(next);
              }}
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            >
              {SUPPORTED_COUNTRY_CODES.map((c) => (
                <option key={c.iso} value={c.iso} className="bg-[#FFFFFF] text-[#151515]">
                  {c.dialCode} ({c.name})
                </option>
              ))}
            </select>
          </div>
        ) : null}

        {isSelectMode && selectOptions ? (
          <div className="relative flex min-h-[50px] flex-1 items-center">
            <select
              id={inputId}
              value={value}
              onChange={(e) => onChange(e.target.value)}
              onFocus={() => setIsFocused(true)}
              onBlur={() => setIsFocused(false)}
              aria-invalid={Boolean(error)}
              aria-describedby={error ? errorId : undefined}
              className={`min-h-[50px] w-full cursor-pointer appearance-none bg-transparent pe-7 text-[16px] font-normal focus:outline-none ${
                value
                  ? 'text-[#151515] dark:text-[#FFFFFF]'
                  : 'text-[#8E8E93] dark:text-[#9CA3AF]'
              }`}
            >
              <option value="" className="bg-[#FFFFFF] text-[#8E8E93]">
                {placeholder}
              </option>
              {selectOptions.map((opt) => (
                <option key={opt.id} value={opt.label} className="bg-[#FFFFFF] text-[#151515]">
                  {opt.label}
                </option>
              ))}
            </select>
            <ChevronDown
              aria-hidden="true"
              className="pointer-events-none absolute end-0 h-[18px] w-[18px] text-[#8E8E93] dark:text-[#9CA3AF]"
            />
          </div>
        ) : (
          <input
            id={inputId}
            type={inputType}
            inputMode={inputMode ?? (isOtp || isPhone ? 'numeric' : isEmail ? 'email' : undefined)}
            maxLength={isOtp ? 6 : maxLength}
            autoComplete={autoComplete}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onFocus={() => setIsFocused(true)}
            onBlur={() => setIsFocused(false)}
            placeholder={placeholder}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? errorId : undefined}
            className={`min-h-[50px] w-full flex-1 bg-transparent text-[16px] font-normal text-[#151515] dark:text-[#FFFFFF] placeholder:text-[#8E8E93] dark:placeholder:text-[#737378] focus:outline-none tabular-nums ${
              isOtp ? 'font-mono text-[20px] font-bold tracking-[0.35em]' : ''
            }`}
          />
        )}

        {isPassword ? (
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? chrome.hidePassword : chrome.showPassword}
            className="ms-1 flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-xl text-[#6E6E6E] dark:text-[#9CA3AF] transition-colors hover:text-[#151515] dark:hover:text-[#FFFFFF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7A00]"
          >
            {showPassword ? (
              <EyeOff className="h-5 w-5 text-[#FF7A00]" />
            ) : (
              <Eye className="h-5 w-5" />
            )}
          </button>
        ) : null}
      </div>

      {error ? (
        <p
          id={errorId}
          role="alert"
          className="mt-1.5 flex items-center gap-1.5 text-[13px] font-medium leading-5 text-[#C62828] dark:text-[#FCA5A5]"
        >
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </p>
      ) : null}
    </div>
  );
};
