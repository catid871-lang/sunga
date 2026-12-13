import React, { useMemo, useState } from 'react';
import { Check, CheckCircle2, Globe, Search, Sparkles } from 'lucide-react';
import { LanguageMeta, SUNGA_LANGUAGES, useSungaI18n } from '../../i18n';

export const LanguageSettings: React.FC = () => {
  const { language, setLanguage, t } = useSungaI18n();
  const [searchQuery, setSearchQuery] = useState('');
  const [successBanner, setSuccessBanner] = useState<string | null>(null);

  const filteredLanguages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return SUNGA_LANGUAGES;
    return SUNGA_LANGUAGES.filter(
      (lang) =>
        lang.nativeName.toLowerCase().includes(q) ||
        lang.frenchName.toLowerCase().includes(q) ||
        lang.code.toLowerCase().includes(q),
    );
  }, [searchQuery]);

  const congoleseLanguages = useMemo(
    () => filteredLanguages.filter((l) => l.isCongolese),
    [filteredLanguages],
  );

  const otherLanguages = useMemo(
    () => filteredLanguages.filter((l) => !l.isCongolese),
    [filteredLanguages],
  );

  const handleSelectLanguage = async (lang: LanguageMeta) => {
    if (lang.code === language) return;
    await setLanguage(lang.code);
    setSuccessBanner(`${lang.nativeName} (${lang.frenchName}) : ${t.languageScreen.successMessage}`);
    setTimeout(() => setSuccessBanner(null), 3500);
  };

  return (
    <div className="space-y-5">
      {/* Barre de recherche */}
      <div className="relative">
        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-5 w-5 text-[#737373]" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder={t.languageScreen.searchPlaceholder}
          className="w-full rounded-2xl border-[1.5px] border-[#D9D9D9] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#121829] py-3 pl-11 pr-4 text-[0.9375rem] text-[#000000] dark:text-[#FFFFFF] focus:border-[#FF7900] focus:outline-none"
        />
        {searchQuery ? (
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[0.8125rem] font-bold text-[#737373] hover:text-[#000000]"
          >
            Effacer
          </button>
        ) : null}
      </div>

      {/* Message de succès */}
      {successBanner ? (
        <div className="flex items-center gap-2.5 rounded-xl border-[1.5px] border-[#FF7900] bg-[#FF7900]/10 p-3 text-[0.9375rem] font-bold text-[#000000] dark:text-[#FFFFFF]">
          <CheckCircle2 className="h-5 w-5 text-[#FF7900] shrink-0" />
          <span>{successBanner}</span>
        </div>
      ) : null}

      {/* Section 1 : Langues nationales de la RDC */}
      {congoleseLanguages.length > 0 ? (
        <section className="space-y-2.5">
          <div className="flex items-center gap-2 px-1">
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#FF7900] text-[#FFFFFF]">
              <Sparkles className="h-3 w-3" />
            </span>
            <h3 className="font-bold text-[0.9375rem] text-[#000000] dark:text-[#FFFFFF] uppercase tracking-wider">
              {t.languageScreen.congoleseSection} ({congoleseLanguages.length})
            </h3>
          </div>

          <div className="divide-y divide-[#D9D9D9] dark:divide-[#1E293B] rounded-2xl border-[1.5px] border-[#FF7900] bg-[#FFFFFF] dark:bg-[#121829] overflow-hidden shadow-sm">
            {congoleseLanguages.map((lang) => (
              <LanguageRow
                key={lang.code}
                lang={lang}
                isSelected={language === lang.code}
                onSelect={() => handleSelectLanguage(lang)}
              />
            ))}
          </div>
        </section>
      ) : null}

      {/* Section 2 : Autres langues internationales */}
      {otherLanguages.length > 0 ? (
        <section className="space-y-2.5 pt-2">
          <div className="flex items-center gap-2 px-1">
            <Globe className="h-4 w-4 text-[#737373]" />
            <h3 className="font-bold text-[0.9375rem] text-[#737373] dark:text-[#94A3B8] uppercase tracking-wider">
              {t.languageScreen.otherSection} ({otherLanguages.length})
            </h3>
          </div>

          <div className="divide-y divide-[#D9D9D9] dark:divide-[#1E293B] rounded-2xl border-[1.5px] border-[#D9D9D9] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#121829] overflow-hidden shadow-sm">
            {otherLanguages.map((lang) => (
              <LanguageRow
                key={lang.code}
                lang={lang}
                isSelected={language === lang.code}
                onSelect={() => handleSelectLanguage(lang)}
              />
            ))}
          </div>
        </section>
      ) : null}

      {filteredLanguages.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#D9D9D9] p-8 text-center text-[#737373]">
          Aucune langue trouvée pour « {searchQuery} ».
        </div>
      ) : null}
    </div>
  );
};

const LanguageRow: React.FC<{
  lang: LanguageMeta;
  isSelected: boolean;
  onSelect: () => void;
}> = ({ lang, isSelected, onSelect }) => (
  <button
    type="button"
    onClick={onSelect}
    className={`w-full flex items-center justify-between p-4 text-left transition-colors cursor-pointer ${
      isSelected
        ? 'bg-[#FF7900]/10 dark:bg-[#FF7900]/15'
        : 'hover:bg-[#F2F2F2] dark:hover:bg-[#1E293B]'
    }`}
  >
    <div className="flex items-center gap-3">
      <span className="font-mono text-[0.75rem] font-bold rounded-md bg-[#000000] text-[#FF7900] px-2 py-1">
        {lang.code.toUpperCase()}
      </span>
      <div>
        <p className="font-bold text-[1rem] text-[#000000] dark:text-[#FFFFFF] leading-snug">
          {lang.nativeName}
        </p>
        <p className="text-[0.8125rem] text-[#737373] dark:text-[#94A3B8]">
          {lang.frenchName} {lang.isRTL ? '· (RTL)' : ''}
        </p>
      </div>
    </div>

    {isSelected ? (
      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#FF7900] text-[#FFFFFF] shadow-sm">
        <Check className="h-4 w-4" />
      </span>
    ) : (
      <span className="h-6 w-6 rounded-full border border-[#D9D9D9] dark:border-[#334155]" />
    )}
  </button>
);
