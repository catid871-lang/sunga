import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Bell,
  ChevronRight,
  Globe,
  Info,
  LifeBuoy,
  LogOut,
  Palette,
  Settings,
} from 'lucide-react';
import { useSungaI18n } from '../../i18n';
import { useSungaTheme } from '../../theme/ThemeContext';
import { AboutSettings } from '../settings/AboutSettings';
import { AppearanceSettings } from '../settings/AppearanceSettings';
import { CustomerServiceSettings } from '../settings/CustomerServiceSettings';
import { LanguageSettings } from '../settings/LanguageSettings';
import { NotificationsSettings } from '../settings/NotificationsSettings';
import { ReportProblemSettings } from '../settings/ReportProblemSettings';

type SettingsRubricId =
  | 'notifications'
  | 'appearance'
  | 'language'
  | 'report'
  | 'about'
  | 'support';

interface WebSettingsScreenProps {
  onBackToLogin: () => void;
}

export const WebSettingsScreen: React.FC<WebSettingsScreenProps> = ({
  onBackToLogin,
}) => {
  const { t, meta } = useSungaI18n();
  const { themeMode } = useSungaTheme();
  const [activeRubric, setActiveRubric] = useState<SettingsRubricId | null>(null);

  const rubrics: {
    id: SettingsRubricId;
    title: string;
    description: string;
    badge?: string;
    icon: typeof Bell;
  }[] = [
    {
      id: 'notifications',
      title: t.settings.notifications,
      description: t.settings.notificationsDesc,
      icon: Bell,
    },
    {
      id: 'appearance',
      title: t.settings.appearance,
      description: t.settings.appearanceDesc,
      badge:
        themeMode === 'light'
          ? t.appearance.lightMode
          : themeMode === 'dark'
            ? t.appearance.darkMode
            : t.appearance.systemMode,
      icon: Palette,
    },
    {
      id: 'language',
      title: t.settings.language,
      description: t.settings.languageDesc,
      badge: `${meta.nativeName} (${meta.code.toUpperCase()})`,
      icon: Globe,
    },
    {
      id: 'report',
      title: t.settings.reportProblem,
      description: t.settings.reportProblemDesc,
      icon: AlertTriangle,
    },
    {
      id: 'about',
      title: t.settings.about,
      description: t.settings.aboutDesc,
      badge: 'v1.2.0',
      icon: Info,
    },
    {
      id: 'support',
      title: t.settings.customerService,
      description: t.settings.customerServiceDesc,
      icon: LifeBuoy,
    },
  ];

  // Si une sous-rubrique est ouverte
  if (activeRubric) {
    const activeItem = rubrics.find((r) => r.id === activeRubric);
    return (
      <div className="space-y-5 pb-8 max-w-4xl mx-auto">
        {/* Barre de retour vers la liste des paramètres */}
        <div className="flex items-center justify-between border-b border-[#D9D9D9] dark:border-[#334155] pb-4">
          <button
            type="button"
            onClick={() => setActiveRubric(null)}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#D9D9D9] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#121829] px-4 py-2 text-[0.9375rem] font-bold text-[#000000] dark:text-[#FFFFFF] hover:border-[#FF7900] transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>{t.common.back}</span>
          </button>

          <div className="text-right">
            <h2 className="text-[1.25rem] font-bold text-[#000000] dark:text-[#FFFFFF]">
              {activeItem?.title}
            </h2>
            <p className="text-[0.8125rem] text-[#737373] dark:text-[#94A3B8]">
              {t.settings.title} · SUNGA
            </p>
          </div>
        </div>

        {/* Composant de la rubrique active */}
        {activeRubric === 'notifications' && <NotificationsSettings />}
        {activeRubric === 'appearance' && <AppearanceSettings />}
        {activeRubric === 'language' && <LanguageSettings />}
        {activeRubric === 'report' && <ReportProblemSettings />}
        {activeRubric === 'about' && <AboutSettings />}
        {activeRubric === 'support' && <CustomerServiceSettings />}
      </div>
    );
  }

  // Écran principal des 6 rubriques de Paramètres
  return (
    <div className="space-y-6 pb-8 max-w-4xl mx-auto">
      {/* En-tête des Paramètres */}
      <div className="rounded-2xl border-[1.5px] border-[#D9D9D9] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#121829] p-6 shadow-sm">
        <div className="flex items-center gap-3.5">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#000000] text-[#FF7900] shadow-sm">
            <Settings className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-[1.5rem] font-bold text-[#000000] dark:text-[#FFFFFF] leading-tight">
              {t.settings.title}
            </h1>
            <p className="text-[0.9375rem] text-[#737373] dark:text-[#94A3B8] mt-0.5">
              {t.settings.subtitle}
            </p>
          </div>
        </div>
      </div>

      {/* Grille des 6 rubriques */}
      <div className="divide-y divide-[#D9D9D9] dark:divide-[#1E293B] rounded-2xl border-[1.5px] border-[#D9D9D9] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#121829] overflow-hidden shadow-sm">
        {rubrics.map((rubric) => {
          const Icon = rubric.icon;
          return (
            <button
              key={rubric.id}
              type="button"
              onClick={() => setActiveRubric(rubric.id)}
              className="w-full flex items-center justify-between p-4 sm:p-5 text-left transition-colors cursor-pointer hover:bg-[#F2F2F2]/60 dark:hover:bg-[#1E293B]"
            >
              <div className="flex items-start gap-4">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#F2F2F2] dark:bg-[#1E293B] text-[#FF7900] border border-[#D9D9D9] dark:border-[#334155]">
                  <Icon className="h-5 w-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-bold text-[1.0625rem] text-[#000000] dark:text-[#FFFFFF]">
                      {rubric.title}
                    </h3>
                    {rubric.badge ? (
                      <span className="rounded-md bg-[#FF7900]/10 text-[#FF7900] px-2 py-0.5 text-[0.75rem] font-bold">
                        {rubric.badge}
                      </span>
                    ) : null}
                  </div>
                  <p className="text-[0.875rem] text-[#737373] dark:text-[#94A3B8] mt-0.5 leading-relaxed">
                    {rubric.description}
                  </p>
                </div>
              </div>

              <ChevronRight className="h-5 w-5 text-[#737373] dark:text-[#94A3B8] shrink-0 ml-3" />
            </button>
          );
        })}
      </div>

      {/* Bouton de déconnexion / retour à la connexion */}
      <div className="pt-2">
        <button
          type="button"
          onClick={onBackToLogin}
          className="w-full min-h-[52px] flex cursor-pointer items-center justify-center gap-2 rounded-2xl border-[1.5px] border-[#D9D9D9] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#121829] px-5 py-3 text-[0.9375rem] font-bold text-[#000000] dark:text-[#FFFFFF] transition-colors hover:border-[#FF7900] hover:text-[#FF7900]"
        >
          <LogOut className="h-4 w-4" />
          <span>{t.profile.logoutButton}</span>
        </button>
      </div>
    </div>
  );
};
