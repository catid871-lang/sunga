export interface CountryDialCode {
  iso: string;
  name: string;
  dialCode: string;
  placeholder: string;
  minDigits: number;
  maxDigits: number;
}

/**
 * Structure extensible permettant d'ajouter facilement d'autres indicatifs
 * internationaux lors de l'expansion de SUNGA hors de la RDC.
 */
export const SUPPORTED_COUNTRY_CODES: readonly CountryDialCode[] = [
  {
    iso: 'CD',
    name: 'RD Congo (Kinshasa)',
    dialCode: '+243',
    placeholder: 'Ex. 812 345 678',
    minDigits: 9,
    maxDigits: 9,
  },
  {
    iso: 'CG',
    name: 'République du Congo',
    dialCode: '+242',
    placeholder: 'Ex. 06 123 4567',
    minDigits: 9,
    maxDigits: 9,
  },
  {
    iso: 'RW',
    name: 'Rwanda',
    dialCode: '+250',
    placeholder: 'Ex. 788 123 456',
    minDigits: 9,
    maxDigits: 9,
  },
  {
    iso: 'FR',
    name: 'France',
    dialCode: '+33',
    placeholder: 'Ex. 6 12 34 56 78',
    minDigits: 9,
    maxDigits: 9,
  },
  {
    iso: 'BE',
    name: 'Belgique',
    dialCode: '+32',
    placeholder: 'Ex. 470 12 34 56',
    minDigits: 9,
    maxDigits: 9,
  },
] as const;

export const DEFAULT_COUNTRY_CODE: CountryDialCode = SUPPORTED_COUNTRY_CODES[0];

export function findCountryByIso(iso: string): CountryDialCode {
  return SUPPORTED_COUNTRY_CODES.find((c) => c.iso === iso) ?? DEFAULT_COUNTRY_CODE;
}
