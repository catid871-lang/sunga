import React, { useId, useRef } from 'react';
import { AlertCircle } from 'lucide-react';
import { OTP_CODE_LENGTH, sanitizeOtpDigits } from '../../utils/authValidation';

interface OtpSixBoxInputProps {
  label: string;
  value: string;
  onChange: (nextCode: string) => void;
  error?: string;
  disabled?: boolean;
}

export const OtpSixBoxInput: React.FC<OtpSixBoxInputProps> = ({
  label,
  value,
  onChange,
  error,
  disabled = false,
}) => {
  const groupId = useId();
  const errorId = useId();
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);

  const digits = sanitizeOtpDigits(value).padEnd(OTP_CODE_LENGTH, ' ').split('');

  const focusBox = (index: number) => {
    const clamped = Math.max(0, Math.min(OTP_CODE_LENGTH - 1, index));
    inputRefs.current[clamped]?.focus();
    inputRefs.current[clamped]?.select();
  };

  const applyPastedOrMultiDigits = (raw: string, startIndex: number) => {
    const clean = sanitizeOtpDigits(raw);
    if (!clean) return;

    if (clean.length >= OTP_CODE_LENGTH) {
      const exact = clean.slice(0, OTP_CODE_LENGTH);
      onChange(exact);
      focusBox(OTP_CODE_LENGTH - 1);
      return;
    }

    const currentArr = sanitizeOtpDigits(value)
      .padEnd(OTP_CODE_LENGTH, ' ')
      .split('');

    for (let i = 0; i < clean.length && startIndex + i < OTP_CODE_LENGTH; i++) {
      currentArr[startIndex + i] = clean[i];
    }

    const next = currentArr.join('').replace(/\s+/g, '');
    onChange(next);
    focusBox(Math.min(OTP_CODE_LENGTH - 1, startIndex + clean.length));
  };

  return (
    <div className="mb-5">
      <p
        id={groupId}
        className="mb-2.5 text-center text-[0.9375rem] font-medium text-[#000000] dark:text-[#FFFFFF]"
      >
        {label}
      </p>

      <div
        role="group"
        aria-labelledby={groupId}
        aria-describedby={error ? errorId : undefined}
        className="grid grid-cols-6 gap-2 sm:gap-2.5"
      >
        {Array.from({ length: OTP_CODE_LENGTH }).map((_, idx) => {
          const char = digits[idx] === ' ' ? '' : digits[idx];
          return (
            <input
              key={idx}
              ref={(el) => {
                inputRefs.current[idx] = el;
              }}
              type="text"
              inputMode="numeric"
              autoComplete={idx === 0 ? 'one-time-code' : 'off'}
              maxLength={OTP_CODE_LENGTH}
              disabled={disabled}
              aria-label={`Chiffre ${idx + 1} sur ${OTP_CODE_LENGTH}`}
              aria-invalid={Boolean(error)}
              value={char}
              onPaste={(e) => {
                e.preventDefault();
                const pasted = e.clipboardData.getData('text');
                applyPastedOrMultiDigits(pasted, idx);
              }}
              onChange={(e) => {
                const rawVal = e.target.value;
                const clean = rawVal.replace(/\D/g, '');
                if (clean.length === 0) {
                  const arr = sanitizeOtpDigits(value).split('');
                  arr.splice(idx, 1);
                  onChange(arr.join(''));
                  return;
                }
                if (clean.length > 1) {
                  applyPastedOrMultiDigits(clean, idx);
                  return;
                }
                const arr = sanitizeOtpDigits(value).padEnd(OTP_CODE_LENGTH, ' ').split('');
                arr[idx] = clean;
                onChange(arr.join('').replace(/\s+/g, ''));
                if (idx < OTP_CODE_LENGTH - 1) {
                  focusBox(idx + 1);
                }
              }}
              onKeyDown={(e) => {
                if (e.key === 'Backspace' && !char && idx > 0) {
                  e.preventDefault();
                  const arr = sanitizeOtpDigits(value).padEnd(OTP_CODE_LENGTH, ' ').split('');
                  arr[idx - 1] = ' ';
                  onChange(arr.join('').replace(/\s+/g, ''));
                  focusBox(idx - 1);
                } else if (e.key === 'ArrowLeft' && idx > 0) {
                  e.preventDefault();
                  focusBox(idx - 1);
                } else if (e.key === 'ArrowRight' && idx < OTP_CODE_LENGTH - 1) {
                  e.preventDefault();
                  focusBox(idx + 1);
                }
              }}
              className={`h-14 w-full rounded-2xl border-[1.5px] text-center font-mono text-[1.5rem] font-bold tabular-nums transition-colors focus:outline-none sm:h-16 ${
                error
                  ? 'border-[#C62828] bg-[#FEF2F2] text-[#C62828] dark:bg-[#450A0A]/40 dark:text-[#FCA5A5]'
                  : char
                    ? 'border-[#FF7900] bg-[#FF7900]/[0.07] text-[#000000] dark:text-[#FFFFFF]'
                    : 'border-[#D9D9D9] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#121A2C] text-[#000000] dark:text-[#FFFFFF] focus:border-[#FF7900] focus:ring-2 focus:ring-[#FF7900]/20'
              }`}
            />
          );
        })}
      </div>

      {error ? (
        <p
          id={errorId}
          role="alert"
          className="mt-2.5 flex items-center justify-center gap-1.5 text-center text-[0.875rem] font-medium text-[#C62828] dark:text-[#FCA5A5]"
        >
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </p>
      ) : null}
    </div>
  );
};
