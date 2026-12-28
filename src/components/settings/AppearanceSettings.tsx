import React from 'react';
import { Check } from 'lucide-react';
import { useSungaI18n } from '../../i18n';
import { useSungaTheme } from '../../theme/ThemeContext';
import { SungaBrandMark } from '../SungaBrandMark';

type ThemeChoice = 'light' | 'dark';

interface PhonePreviewProps {
  variant: ThemeChoice;
}

const PhonePreview: React.FC<PhonePreviewProps> = ({ variant }) => {
  const isDarkPreview = variant === 'dark';

  const screenBg = isDarkPreview ? 'bg-[#151515]' : 'bg-[#FFFFFF]';
  const notchBg = isDarkPreview ? 'bg-[#2C2C2E]' : 'bg-[#E5E5E5]';
  const barStrong = isDarkPreview ? 'bg-[#E5E5E5]' : 'bg-[#1D1D1F]';
  const barMuted = isDarkPreview ? 'bg-[#3F3F46]' : 'bg-[#D9D9DE]';
  const surfaceBg = isDarkPreview ? 'bg-[#222224]' : 'bg-[#F5F5F7]';
  const dividerBg = isDarkPreview ? 'bg-[#2A2A2E]' : 'bg-[#ECECEF]';
  const navDotBg = isDarkPreview ? 'bg-[#52525B]' : 'bg-[#CFCFD4]';

  return (
    <div
      className={`flex h-full w-full flex-col justify-between overflow-hidden rounded-[20px] px-3 pt-2.5 pb-2.5 ${screenBg}`}
      aria-hidden="true"
    >
      {/* Barre supérieure téléphone */}
      <div className="space-y-3.5">
        <div className="flex justify-center">
          <span className={`h-1 w-9 rounded-full ${notchBg}`} />
        </div>

        {/* En-tête miniature SUNGA */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <SungaBrandMark sizePx={14} roundedClass="rounded-[4px]" />
            <span className={`h-2 w-11 rounded-full ${barStrong}`} />
          </div>
          <span className={`h-2 w-4 rounded-full ${barMuted}`} />
        </div>

        {/* Bloc d'aperçu avec touche orange */}
        <div className={`rounded-xl p-2.5 ${surfaceBg}`}>
          <div className="flex items-center justify-between gap-2">
            <div className="space-y-1.5">
              <span className={`block h-2 w-14 rounded-full ${barStrong}`} />
              <span className={`block h-1.5 w-10 rounded-full ${barMuted}`} />
            </div>
            <span className="h-5 w-7 shrink-0 rounded-md bg-[#FF7A00]" />
          </div>
        </div>

        {/* Quelques barres de liste épurées */}
        <div className="space-y-2.5 px-0.5">
          <div className="flex items-center gap-2">
            <span className={`h-5 w-5 shrink-0 rounded-full ${surfaceBg}`} />
            <div className="flex-1 space-y-1.5">
              <span className={`block h-1.5 w-16 rounded-full ${barStrong} opacity-80`} />
              <span className={`block h-1.5 w-10 rounded-full ${barMuted}`} />
            </div>
          </div>

          <span className={`block h-px w-full ${dividerBg}`} />

          <div className="flex items-center gap-2">
            <span className={`h-5 w-5 shrink-0 rounded-full ${surfaceBg}`} />
            <div className="flex-1 space-y-1.5">
              <span className={`block h-1.5 w-14 rounded-full ${barStrong} opacity-80`} />
              <span className={`block h-1.5 w-9 rounded-full ${barMuted}`} />
            </div>
          </div>
        </div>
      </div>

      {/* Barre de navigation miniature */}
      <div className={`mt-2 flex items-center justify-around border-t pt-2 ${isDarkPreview ? 'border-[#262629]' : 'border-[#EFEFF2]'}`}>
        <span className="h-1.5 w-4 rounded-full bg-[#FF7A00]" />
        <span className={`h-1.5 w-1.5 rounded-full ${navDotBg}`} />
        <span className={`h-1.5 w-1.5 rounded-full ${navDotBg}`} />
        <span className={`h-1.5 w-1.5 rounded-full ${navDotBg}`} />
      </div>
    </div>
  );
};

export const AppearanceSettings: React.FC<{
  onFeedback?: (message: string) => void;
}> = ({ onFeedback }) => {
  const { themeMode, isDark, setThemeMode } = useSungaTheme();
  const { t } = useSungaI18n();

  const options: ReadonlyArray<{ id: ThemeChoice; label: string }> = [
    { id: 'light', label: t.ui.lightShort },
    { id: 'dark', label: t.ui.darkShort },
  ];

  const handleSelectTheme = async (mode: 'light' | 'dark' | 'system') => {
    await setThemeMode(mode);
    onFeedback?.('Appliqué sur cet appareil (non synchronisé au serveur)');
  };

  return (
    <div className="mx-auto w-full max-w-[360px] pt-4">
      <div
        className="grid grid-cols-2 gap-5 sm:gap-6"
        role="radiogroup"
        aria-label={t.appearance.title}
      >
        {options.map((option) => {
          const isSelected =
            themeMode === option.id ||
            (themeMode === 'system' && (option.id === 'dark' ? isDark : !isDark));

          return (
            <button
              key={option.id}
              type="button"
              role="radio"
              aria-checked={themeMode === option.id}
              onClick={() => void handleSelectTheme(option.id)}
              className="group flex cursor-pointer flex-col items-center focus:outline-none"
            >
              <div
                className={`h-[220px] w-full rounded-[22px] transition-colors duration-200 group-focus-visible:outline-2 group-focus-visible:outline-offset-2 group-focus-visible:outline-[#FF7A00] ${
                  isSelected
                    ? 'border-2 border-[#FF7A00]'
                    : 'border border-[#E6E6E6] dark:border-[#2C2C2E]'
                }`}
              >
                <PhonePreview variant={option.id} />
              </div>

              <span
                className={`mt-3 text-[0.9375rem] leading-tight transition-colors duration-200 ${
                  isSelected
                    ? 'font-bold text-[#151515] dark:text-[#FFFFFF]'
                    : 'font-medium text-[#6E6E6E] dark:text-[#A3A3A3]'
                }`}
              >
                {option.label}
              </span>

              <span className="mt-1 flex h-5 items-center justify-center">
                {themeMode === option.id ? (
                  <Check
                    className="h-4 w-4 text-[#FF7A00]"
                    strokeWidth={2.75}
                    aria-hidden="true"
                  />
                ) : null}
              </span>
            </button>
          );
        })}
      </div>

      <div className="mt-5">
        <button
          type="button"
          role="radio"
          aria-checked={themeMode === 'system'}
          onClick={() => void handleSelectTheme('system')}
          className={`flex min-h-[52px] w-full cursor-pointer items-center justify-between rounded-2xl px-4 py-3 text-start transition-colors ${
            themeMode === 'system'
              ? 'border-2 border-[#f5780a] bg-[#f6f2ee] text-[#171514] dark:bg-[#231e1b] dark:text-[#f8f1ea]'
              : 'border border-[#e6e0da] bg-transparent text-[#171514] hover:bg-[#f6f2ee] dark:border-[#2e2824] dark:text-[#f8f1ea] dark:hover:bg-[#231e1b]'
          }`}
        >
          <div>
            <p className="text-[15px] font-semibold">{t.appearance.systemMode}</p>
            <p className="text-[13px] text-[#766c64] dark:text-[#a89e95]">
              {t.appearance.systemDesc}
            </p>
          </div>
          {themeMode === 'system' ? (
            <Check className="h-4 w-4 shrink-0 text-[#f5780a]" strokeWidth={2.75} aria-hidden="true" />
          ) : null}
        </button>
      </div>
    </div>
  );
};
