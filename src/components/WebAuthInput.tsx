import React, { useId, useState } from 'react';
import { AlertCircle, ChevronDown, Eye, EyeOff, Lock, Phone } from 'lucide-react';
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
  isPhone?: boolean;
  isPassword?: boolean;
  leftIcon?: React.ReactNode;
  selectedCountry?: CountryDialCode;
  onSelectCountry?: (country: CountryDialCode) => void;
  selectOptions?: readonly WebSelectOption[];
  autoComplete?: string;
}

export const WebAuthInput: React.FC<WebAuthInputProps> = ({
  label,
  value,
  onChange,
  placeholder,
  error,
  entranceDelay = 0.36,
  isPhone = false,
  isPassword = false,
  leftIcon,
  selectedCountry,
  onSelectCountry,
  selectOptions,
  autoComplete,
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
        className="mb-2 block pl-0.5 text-[13px] font-medium tracking-[0.015em] text-[#F5F7FF]"
      >
        {label}
      </label>

      <div
        className={`flex min-h-[52px] items-center rounded-2xl border px-3.5 transition-colors duration-200 ${
          error
            ? 'border-[#FF7A85]/80 bg-[#FF7A85]/[0.06]'
            : isFocused
              ? 'border-[#087FF5] bg-[#087FF5]/[0.08]'
              : 'border-[#343B5C] bg-[#05091F]/70'
        }`}
      >
        <span
          aria-hidden="true"
          className={`mr-2.5 flex shrink-0 items-center justify-center transition-colors duration-200 ${
            isFocused ? 'text-[#087FF5]' : 'text-[#F5F7FF]/50'
          }`}
        >
          {leftIcon ? (
            leftIcon
          ) : isPhone ? (
            <Phone className="h-[18px] w-[18px]" />
          ) : (
            <Lock className="h-[18px] w-[18px]" />
          )}
        </span>

        {isPhone && selectedCountry && onSelectCountry ? (
          <div className="relative mr-3 flex min-h-[44px] shrink-0 items-center border-r border-[#343B5C] pr-3">
            <span className="pointer-events-none flex items-center gap-1 text-[15px] font-medium text-[#F5F7FF] tabular-nums">
              <span>{selectedCountry.dialCode}</span>
              <ChevronDown
                aria-hidden="true"
                className="h-3.5 w-3.5 text-[#F5F7FF]/70"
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
                <option key={c.iso} value={c.iso} className="bg-[#05091F] text-[#F5F7FF]">
                  {c.dialCode} ({c.name})
                </option>
              ))}
            </select>
          </div>
        ) : null}

        {isSelectMode && selectOptions ? (
          <div className="relative flex min-h-[46px] flex-1 items-center">
            <select
              id={inputId}
              value={value}
              onChange={(e) => onChange(e.target.value)}
              onFocus={() => setIsFocused(true)}
              onBlur={() => setIsFocused(false)}
              aria-invalid={Boolean(error)}
              aria-describedby={error ? errorId : undefined}
              className={`min-h-[46px] w-full cursor-pointer appearance-none bg-transparent pr-7 text-[15px] font-normal focus:outline-none ${
                value ? 'text-[#F5F7FF]' : 'text-[#F5F7FF]/42'
              }`}
            >
              <option value="" className="bg-[#05091F] text-[#F5F7FF]/60">
                {placeholder}
              </option>
              {selectOptions.map((opt) => (
                <option key={opt.id} value={opt.label} className="bg-[#05091F] text-[#F5F7FF]">
                  {opt.label}
                </option>
              ))}
            </select>
            <ChevronDown
              aria-hidden="true"
              className="pointer-events-none absolute right-0 h-4 w-4 text-[#F5F7FF]/70"
            />
          </div>
        ) : (
          <input
            id={inputId}
            type={inputType}
            inputMode={isPhone ? 'numeric' : undefined}
            autoComplete={autoComplete}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onFocus={() => setIsFocused(true)}
            onBlur={() => setIsFocused(false)}
            placeholder={placeholder}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? errorId : undefined}
            className="min-h-[46px] w-full flex-1 bg-transparent text-[15px] font-normal text-[#F5F7FF] placeholder:text-[#F5F7FF]/42 focus:outline-none tabular-nums"
          />
        )}

        {isPassword ? (
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={
              showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'
            }
            className="ml-1 flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-xl text-[#F5F7FF]/70 transition-all duration-150 hover:text-[#F5F7FF] active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#087FF5]"
          >
            {showPassword ? (
              <EyeOff className="h-[19px] w-[19px] text-[#087FF5]" />
            ) : (
              <Eye className="h-[19px] w-[19px]" />
            )}
          </button>
        ) : null}
      </div>

      {error ? (
        <p
          id={errorId}
          role="alert"
          className="mt-1.5 flex items-center gap-1.5 pl-0.5 text-[12.5px] leading-[17px] text-[#FF7A85]"
        >
          <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </p>
      ) : null}
    </div>
  );
};
