import React from 'react';
import { Check, Laptop, Moon, Sun } from 'lucide-react';
import { useSungaI18n } from '../../i18n';
import { useSungaTheme } from '../../theme/ThemeContext';
import { AppThemeMode } from '../../utils/settingsPreferences';

export const AppearanceSettings: React.FC = () => {
  const { t } = useSungaI18n();
  const { themeMode, isDark, setThemeMode } = useSungaTheme();

  const themes: {
    id: AppThemeMode;
    label: string;
    desc: string;
    icon: typeof Sun;
    previewBg: string;
    previewCard: string;
    previewText: string;
    previewBorder: string;
  }[] = [
    {
      id: 'light',
      label: t.appearance.lightMode,
      desc: t.appearance.lightDesc,
      icon: Sun,
      previewBg: '#FFFFFF',
      previewCard: '#F2F2F2',
      previewText: '#000000',
      previewBorder: '#D9D9D9',
    },
    {
      id: 'dark',
      label: t.appearance.darkMode,
      desc: t.appearance.darkDesc,
      icon: Moon,
      previewBg: '#0A0E1A',
      previewCard: '#1C2337',
      previewText: '#FFFFFF',
      previewBorder: '#2D3748',
    },
    {
      id: 'system',
      label: t.appearance.systemMode,
      desc: t.appearance.systemDesc,
      icon: Laptop,
      previewBg: 'linear-gradient(135deg, #FFFFFF 50%, #0A0E1A 50%)',
      previewCard: '#E2E8F0',
      previewText: isDark ? '#FFFFFF' : '#000000',
      previewBorder: '#94A3B8',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {themes.map((item) => {
          const isSelected = themeMode === item.id;
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setThemeMode(item.id)}
              className={`flex flex-col justify-between rounded-2xl border-[2px] p-5 text-left transition-all cursor-pointer shadow-sm ${
                isSelected
                  ? 'border-[#FF7900] bg-[#FF7900]/[0.05] ring-2 ring-[#FF7900]/20'
                  : 'border-[#D9D9D9] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#121829] hover:border-[#FF7900]'
              }`}
            >
              <div>
                <div className="flex items-center justify-between mb-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#000000] text-[#FF7900]">
                    <Icon className="h-5 w-5" />
                  </div>
                  {isSelected ? (
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#FF7900] text-[#FFFFFF]">
                      <Check className="h-4 w-4" />
                    </span>
                  ) : (
                    <span className="h-6 w-6 rounded-full border border-[#D9D9D9] dark:border-[#334155]" />
                  )}
                </div>

                <h3 className="font-bold text-[1rem] text-[#000000] dark:text-[#FFFFFF]">
                  {item.label}
                </h3>
                <p className="text-[0.8125rem] text-[#737373] dark:text-[#94A3B8] mt-1 leading-relaxed">
                  {item.desc}
                </p>
              </div>

              {/* Aperçu visuel miniature du thème */}
              <div
                className="mt-5 rounded-xl border p-3 flex flex-col gap-2"
                style={{
                  background: item.previewBg,
                  borderColor: item.previewBorder,
                }}
              >
                <div className="flex items-center justify-between">
                  <div className="h-2 w-14 rounded-full bg-[#FF7900]" />
                  <div
                    className="h-2 w-6 rounded-full"
                    style={{ background: item.previewBorder }}
                  />
                </div>
                <div
                  className="rounded-lg p-2 flex items-center justify-between"
                  style={{ background: item.previewCard }}
                >
                  <div
                    className="h-2.5 w-16 rounded"
                    style={{ background: item.previewText, opacity: 0.8 }}
                  />
                  <div className="h-3 w-8 rounded bg-[#FF7900]" />
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Résumé du thème actif */}
      <div className="rounded-2xl border border-[#D9D9D9] dark:border-[#334155] bg-[#F2F2F2] dark:bg-[#121829] p-4 flex items-center justify-between">
        <div>
          <p className="text-[0.75rem] font-bold uppercase tracking-wider text-[#737373] dark:text-[#94A3B8]">
            {t.appearance.currentPreview}
          </p>
          <p className="font-bold text-[#000000] dark:text-[#FFFFFF] text-[1rem] mt-0.5">
            {themeMode === 'light'
              ? t.appearance.lightMode
              : themeMode === 'dark'
                ? t.appearance.darkMode
                : `${t.appearance.systemMode} — ${isDark ? 'Actuellement sombre' : 'Actuellement clair'}`}
          </p>
        </div>
        <span className="rounded-xl bg-[#FF7900] px-3.5 py-1.5 text-[0.8125rem] font-bold text-[#FFFFFF]">
          Orange officiel #FF7900
        </span>
      </div>
    </div>
  );
};
