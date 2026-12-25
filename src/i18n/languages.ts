export interface LanguageMeta {
  code: string;
  nativeName: string;
  frenchName: string;
  isCongolese: boolean;
  isRTL: boolean;
}

export const SUNGA_LANGUAGES: readonly LanguageMeta[] = [
  // Langues nationales et officielles de la RDC
  {
    code: 'fr',
    nativeName: 'Français',
    frenchName: 'Français',
    isCongolese: true,
    isRTL: false,
  },
  {
    code: 'ln',
    nativeName: 'Lingála',
    frenchName: 'Lingala',
    isCongolese: true,
    isRTL: false,
  },
  {
    code: 'kg',
    nativeName: 'Kikongo ya Leta',
    frenchName: 'Kikongo',
    isCongolese: true,
    isRTL: false,
  },
  {
    code: 'sw',
    nativeName: 'Kiswahili (RDC)',
    frenchName: 'Swahili',
    isCongolese: true,
    isRTL: false,
  },
  {
    code: 'lua',
    nativeName: 'Tshiluba',
    frenchName: 'Tshiluba',
    isCongolese: true,
    isRTL: false,
  },

  // Autres langues internationales
  {
    code: 'en',
    nativeName: 'English',
    frenchName: 'Anglais',
    isCongolese: false,
    isRTL: false,
  },
  {
    code: 'es',
    nativeName: 'Español',
    frenchName: 'Espagnol',
    isCongolese: false,
    isRTL: false,
  },
  {
    code: 'de',
    nativeName: 'Deutsch',
    frenchName: 'Allemand',
    isCongolese: false,
    isRTL: false,
  },
  {
    code: 'pt',
    nativeName: 'Português',
    frenchName: 'Portugais',
    isCongolese: false,
    isRTL: false,
  },
  {
    code: 'it',
    nativeName: 'Italiano',
    frenchName: 'Italien',
    isCongolese: false,
    isRTL: false,
  },
  {
    code: 'nl',
    nativeName: 'Nederlands',
    frenchName: 'Néerlandais',
    isCongolese: false,
    isRTL: false,
  },
  {
    code: 'zh-Hans',
    nativeName: '简体中文',
    frenchName: 'Chinois simplifié',
    isCongolese: false,
    isRTL: false,
  },
  {
    code: 'ja',
    nativeName: '日本語',
    frenchName: 'Japonais',
    isCongolese: false,
    isRTL: false,
  },
  {
    code: 'ko',
    nativeName: '한국어',
    frenchName: 'Coréen',
    isCongolese: false,
    isRTL: false,
  },
  {
    code: 'hi',
    nativeName: 'हिन्दी',
    frenchName: 'Hindi',
    isCongolese: false,
    isRTL: false,
  },
  {
    code: 'bn',
    nativeName: 'বাংলা',
    frenchName: 'Bengali',
    isCongolese: false,
    isRTL: false,
  },
  {
    code: 'ur',
    nativeName: 'اردو',
    frenchName: 'Ourdou',
    isCongolese: false,
    isRTL: true,
  },
  {
    code: 'ar',
    nativeName: 'العربية',
    frenchName: 'Arabe',
    isCongolese: false,
    isRTL: true,
  },
  {
    code: 'tr',
    nativeName: 'Türkçe',
    frenchName: 'Turc',
    isCongolese: false,
    isRTL: false,
  },
  {
    code: 'ru',
    nativeName: 'Русский',
    frenchName: 'Russe',
    isCongolese: false,
    isRTL: false,
  },
  {
    code: 'id',
    nativeName: 'Bahasa Indonesia',
    frenchName: 'Indonésien',
    isCongolese: false,
    isRTL: false,
  },
  {
    code: 'fil',
    nativeName: 'Filipino',
    frenchName: 'Filipino',
    isCongolese: false,
    isRTL: false,
  },
  {
    code: 'ro',
    nativeName: 'Română',
    frenchName: 'Roumain',
    isCongolese: false,
    isRTL: false,
  },
  {
    code: 'pl',
    nativeName: 'Polski',
    frenchName: 'Polonais',
    isCongolese: false,
    isRTL: false,
  },
  {
    code: 'el',
    nativeName: 'Ελληνικά',
    frenchName: 'Grec',
    isCongolese: false,
    isRTL: false,
  },
] as const;

export function getLanguageMeta(code: string): LanguageMeta {
  return (
    SUNGA_LANGUAGES.find((lang) => lang.code === code) ?? SUNGA_LANGUAGES[0]
  );
}

export function isSupportedLanguageCode(code: string | null | undefined): boolean {
  if (!code) return false;
  return SUNGA_LANGUAGES.some((lang) => lang.code === code);
}

export function normalizeLanguageCode(raw: string | null | undefined): string {
  if (!raw) return 'fr';
  const trimmed = raw.trim();
  const exact = SUNGA_LANGUAGES.find(
    (lang) => lang.code.toLowerCase() === trimmed.toLowerCase(),
  );
  if (exact) return exact.code;
  const lower = trimmed.toLowerCase();
  if (lower.startsWith('zh')) return 'zh-Hans';
  const base = lower.split('-')[0];
  if (base === 'tl') return 'fil';
  if (base === 'in') return 'id';
  const baseMatch = SUNGA_LANGUAGES.find((lang) => lang.code.toLowerCase() === base);
  return baseMatch ? baseMatch.code : 'fr';
}

