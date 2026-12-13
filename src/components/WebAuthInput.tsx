import React, { useId, useState } from 'react';
import {
  AlertCircle,
  ChevronDown,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  Phone,
} from 'lucide-react';
import { CountryDialCode, SUPPORTED_COUNTRY_CODES } from '../data/countryCodes';

export interface WebSelectOption {
  id: string;
  label: string;
}

interface WebAuthInputProps {
  label: string;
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
}

export const WebAuthInput: React.FC<WebAuthInputProps> = ({
  label,
  value,
  onChange,
  placeholder,
  error,
  entranceDelay = 0.2,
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
}) => {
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
      className="sunga-fade-up mb-4"
      style={{ animationDelay: `${entranceDelay}s` }}
    >
      <label
        htmlFor={inputId}
        className="mb-2 block pl-0.5 text-[0.9375rem] font-medium tracking-[0.01em] text-[#000000] dark:text-[#FFFFFF]"
      >
        {label}
      </label>

      <div
        className={`flex min-h-[54px] items-center rounded-2xl border-[1.5px] px-3.5 transition-colors duration-200 ${
          error
            ? 'border-[#C62828] bg-[#FEF2F2] dark:bg-[#450A0A]/40'
            : isFocused
              ? 'border-[#FF7900] bg-[#FFFFFF] dark:bg-[#121A2C] ring-2 ring-[#FF7900]/15'
              : 'border-[#D9D9D9] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#121A2C]'
        }`}
      >
        <span
          aria-hidden="true"
          className={`mr-2.5 flex shrink-0 items-center justify-center transition-colors duration-200 ${
            isFocused ? 'text-[#FF7900]' : 'text-[#4D4D4D] dark:text-[#94A3B8]'
          }`}
        >
          {leftIcon ? (
            leftIcon
          ) : isEmail ? (
            <Mail className="h-5 w-5" />
          ) : isOtp ? (
            <KeyRound className="h-5 w-5" />
          ) : isPhone ? (
            <Phone className="h-5 w-5" />
          ) : (
            <Lock className="h-5 w-5" />
          )}
        </span>

        {isPhone && selectedCountry && onSelectCountry ? (
          <div className="relative mr-3 flex min-h-[44px] shrink-0 items-center border-r border-[#D9D9D9] dark:border-[#334155] pr-3">
            <span className="pointer-events-none flex items-center gap-1 text-[1rem] font-medium text-[#000000] dark:text-[#FFFFFF] tabular-nums">
              <span>{selectedCountry.dialCode}</span>
              <ChevronDown
                aria-hidden="true"
                className="h-4 w-4 text-[#4D4D4D] dark:text-[#94A3B8]"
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
                <option key={c.iso} value={c.iso} className="bg-[#FFFFFF] text-[#000000]">
                  {c.dialCode} ({c.name})
                </option>
              ))}
            </select>
          </div>
        ) : null}

        {isSelectMode && selectOptions ? (
          <div className="relative flex min-h-[48px] flex-1 items-center">
            <select
              id={inputId}
              value={value}
              onChange={(e) => onChange(e.target.value)}
              onFocus={() => setIsFocused(true)}
              onBlur={() => setIsFocused(false)}
              aria-invalid={Boolean(error)}
              aria-describedby={error ? errorId : undefined}
              className={`min-h-[48px] w-full cursor-pointer appearance-none bg-transparent pr-7 text-[1rem] font-normal focus:outline-none ${
                value
                  ? 'text-[#000000] dark:text-[#FFFFFF]'
                  : 'text-[#737373] dark:text-[#94A3B8]'
              }`}
            >
              <option value="" className="bg-[#FFFFFF] text-[#737373]">
                {placeholder}
              </option>
              {selectOptions.map((opt) => (
                <option key={opt.id} value={opt.label} className="bg-[#FFFFFF] text-[#000000]">
                  {opt.label}
                </option>
              ))}
            </select>
            <ChevronDown
              aria-hidden="true"
              className="pointer-events-none absolute right-0 h-4 w-4 text-[#4D4D4D] dark:text-[#94A3B8]"
            />
          </div>
        ) : (
          <input
            id={inputId}
            type={inputType}
            inputMode={isOtp || isPhone ? 'numeric' : isEmail ? 'email' : undefined}
            maxLength={isOtp ? 6 : maxLength}
            autoComplete={autoComplete}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onFocus={() => setIsFocused(true)}
            onBlur={() => setIsFocused(false)}
            placeholder={placeholder}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? errorId : undefined}
            className={`min-h-[48px] w-full flex-1 bg-transparent text-[1rem] font-normal text-[#000000] dark:text-[#FFFFFF] placeholder:text-[#737373] dark:placeholder:text-[#94A3B8] focus:outline-none tabular-nums ${
              isOtp ? 'font-mono text-[1.25rem] font-bold tracking-[0.35em]' : ''
            }`}
          />
        )}

        {isPassword ? (
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={
              showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'
            }
            className="ml-1 flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-xl text-[#4D4D4D] transition-all duration-150 hover:text-[#000000] active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7900]"
          >
            {showPassword ? (
              <EyeOff className="h-5 w-5 text-[#FF7900]" />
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
          className="mt-1.5 flex items-center gap-1.5 pl-0.5 text-[0.875rem] font-medium leading-5 text-[#C62828] dark:text-[#FCA5A5]"
        >
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </p>
      ) : null}
    </div>
  );
};
