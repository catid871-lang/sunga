import React, { useMemo, useState } from 'react';
import { Check, Search, X } from 'lucide-react';
import 'flag-icons/css/flag-icons.min.css';
import { LanguageMeta, SUNGA_LANGUAGES, useSungaI18n } from '../../i18n';
import { formatLanguageSyncFeedback } from '../../utils/settingsWiring';

const LANGUAGE_FLAG_CODE: Record<string, string> = {
  // RDC
  ln: 'cd',
  kg: 'cd',
  sw: 'cd',
  lua: 'cd',
  // Autres langues
  fr: 'fr',
  en: 'gb',
  es: 'es',
  de: 'de',
  pt: 'pt',
  it: 'it',
  nl: 'nl',
  'zh-Hans': 'cn',
  ja: 'jp',
  ko: 'kr',
  hi: 'in',
  bn: 'bd',
  ur: 'pk',
  ar: 'sa',
  tr: 'tr',
  ru: 'ru',
  id: 'id',
  fil: 'ph',
  ro: 'ro',
  pl: 'pl',
  el: 'gr',
};

function getNativeFontClass(code: string): string {
  switch (code) {
    case 'zh-Hans':
      return "font-['Noto_Sans_SC','Figtree',sans-serif]";
    case 'ja':
      return "font-['Noto_Sans_JP','Figtree',sans-serif]";
    case 'ko':
      return "font-['Noto_Sans_KR','Figtree',sans-serif]";
    case 'hi':
      return "font-['Noto_Sans_Devanagari','Figtree',sans-serif]";
    case 'bn':
      return "font-['Noto_Sans_Bengali','Figtree',sans-serif]";
    case 'ar':
      return "font-['Noto_Sans_Arabic','Figtree',sans-serif]";
    case 'ur':
      return "font-['Noto_Nastaliq_Urdu','Noto_Sans_Arabic','Figtree',sans-serif] leading-[1.8]";
    default:
      return "font-['Figtree',sans-serif]";
  }
}

export const LanguageSettings: React.FC<{
  onFeedback?: (message: string) => void;
}> = ({ onFeedback }) => {
  const { language, setLanguage, t } = useSungaI18n();
  const [searchQuery, setSearchQuery] = useState('');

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
    const result = await setLanguage(lang.code);
    onFeedback?.(formatLanguageSyncFeedback(result));
  };

  return (
    <div className="font-['Figtree',sans-serif]">
      {/* Recherche */}
      <div className="mb-6 flex h-11 items-center gap-2.5 rounded-2xl bg-[#F5F5F5] ps-3.5 pe-2 transition-colors focus-within:ring-1 focus-within:ring-[#FF7A00] dark:bg-[#1E1E1E]">
        <Search className="h-4 w-4 shrink-0 text-[#7A7A7A]" aria-hidden="true" />
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder={t.common.search}
          aria-label={t.common.search}
          className="min-w-0 flex-1 bg-transparent font-['Manrope',sans-serif] text-[15px] text-[#151515] placeholder:text-[#7A7A7A] focus:outline-none dark:text-[#FFFFFF] dark:placeholder:text-[#A3A3A3]"
        />
        {searchQuery ? (
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            aria-label={t.ui.clear}
            className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#7A7A7A] hover:bg-[#EAEAEA] dark:hover:bg-[#333333]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      {/* Section 1 : Langues de la RDC */}
      {congoleseLanguages.length > 0 ? (
        <section>
          <h2 className="mb-1 text-[13px] font-medium text-[#6E6E6E] dark:text-[#A3A3A3]">
            {t.languageScreen.congoleseSection}
          </h2>
          <div className="-mx-4">
            {congoleseLanguages.map((lang, index) => (
              <LanguageRow
                key={lang.code}
                lang={lang}
                isSelected={language === lang.code}
                showDivider={index < congoleseLanguages.length - 1}
                onSelect={() => void handleSelectLanguage(lang)}
              />
            ))}
          </div>
        </section>
      ) : null}

      {/* Section 2 : Autres langues */}
      {otherLanguages.length > 0 ? (
        <section className={congoleseLanguages.length > 0 ? 'mt-7' : ''}>
          <h2 className="mb-1 text-[13px] font-medium text-[#6E6E6E] dark:text-[#A3A3A3]">
            {t.languageScreen.otherSection}
          </h2>
          <div className="-mx-4">
            {otherLanguages.map((lang, index) => (
              <LanguageRow
                key={lang.code}
                lang={lang}
                isSelected={language === lang.code}
                showDivider={index < otherLanguages.length - 1}
                onSelect={() => void handleSelectLanguage(lang)}
              />
            ))}
          </div>
        </section>
      ) : null}

      {filteredLanguages.length === 0 ? (
        <p className="py-14 text-center text-[15px] font-medium text-[#6E6E6E] dark:text-[#A3A3A3]">
          {t.ui.noLanguageFound}
        </p>
      ) : null}
    </div>
  );
};

const LanguageRow: React.FC<{
  lang: LanguageMeta;
  isSelected: boolean;
  showDivider: boolean;
  onSelect: () => void;
}> = ({ lang, isSelected, showDivider, onSelect }) => {
  const flagCode = LANGUAGE_FLAG_CODE[lang.code] ?? 'un';
  const nativeFontClass = getNativeFontClass(lang.code);

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={isSelected}
      className="relative flex w-full cursor-pointer items-center justify-between gap-3 bg-transparent px-4 py-3.5 text-start transition-colors duration-100 hover:bg-[#FAFAFA] active:bg-[#F0F0F0] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#FF7A00] dark:hover:bg-[#1C1C1C] dark:active:bg-[#242424]"
    >
      <div className="flex min-w-0 items-center gap-3.5">
        <span
          aria-hidden="true"
          className="inline-flex h-[24px] w-[32px] shrink-0 items-center justify-center overflow-hidden rounded-[4px] text-[24px] leading-none ring-1 ring-[#DEDEDE] dark:ring-[#3A3A3A]"
        >
          <span className={`fi fi-${flagCode}`} />
        </span>

        <div className="min-w-0">
          <p
            className={`truncate text-[16px] font-semibold leading-snug ${nativeFontClass} ${
              isSelected
                ? 'text-[#FF7A00]'
                : 'text-[#151515] dark:text-[#FFFFFF]'
            }`}
          >
            {lang.nativeName}
          </p>
          <p className="truncate font-['Manrope',sans-serif] text-[13px] font-normal text-[#6E6E6E] dark:text-[#A3A3A3]">
            {lang.frenchName}
          </p>
        </div>
      </div>

      {isSelected ? (
        <Check
          className="h-5 w-5 shrink-0 text-[#FF7A00]"
          strokeWidth={2.5}
          aria-hidden="true"
        />
      ) : null}

      {showDivider ? (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 start-[62px] end-4 h-px bg-[#ECECEC] dark:bg-[#2A2A2A]"
        />
      ) : null}
    </button>
  );
};
