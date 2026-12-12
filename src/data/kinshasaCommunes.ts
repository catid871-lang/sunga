export interface CommuneOption {
  id: string;
  name: string;
  city: string;
}

/**
 * Liste extensible des communes de Kinshasa (RDC).
 * Structurée avec le champ `city` pour permettre l'ajout ultérieur d'autres villes.
 */
export const KINSHASA_COMMUNES: readonly CommuneOption[] = [
  { id: 'bandalungwa', name: 'Bandalungwa', city: 'Kinshasa' },
  { id: 'barumbu', name: 'Barumbu', city: 'Kinshasa' },
  { id: 'gombe', name: 'Gombe', city: 'Kinshasa' },
  { id: 'kalamu', name: 'Kalamu', city: 'Kinshasa' },
  { id: 'kasa-vubu', name: 'Kasa-Vubu', city: 'Kinshasa' },
  { id: 'kimbanseke', name: 'Kimbanseke', city: 'Kinshasa' },
  { id: 'kinshasa', name: 'Kinshasa', city: 'Kinshasa' },
  { id: 'kintambo', name: 'Kintambo', city: 'Kinshasa' },
  { id: 'kisenso', name: 'Kisenso', city: 'Kinshasa' },
  { id: 'lemba', name: 'Lemba', city: 'Kinshasa' },
  { id: 'lingwala', name: 'Lingwala', city: 'Kinshasa' },
  { id: 'limete', name: 'Limete', city: 'Kinshasa' },
  { id: 'makala', name: 'Makala', city: 'Kinshasa' },
  { id: 'maluku', name: 'Maluku', city: 'Kinshasa' },
  { id: 'masina', name: 'Masina', city: 'Kinshasa' },
  { id: 'matete', name: 'Matete', city: 'Kinshasa' },
  { id: 'mont-ngafula', name: 'Mont-Ngafula', city: 'Kinshasa' },
  { id: 'ndjili', name: 'Ndjili', city: 'Kinshasa' },
  { id: 'ngaliema', name: 'Ngaliema', city: 'Kinshasa' },
  { id: 'ngiri-ngiri', name: 'Ngiri-Ngiri', city: 'Kinshasa' },
  { id: 'nsele', name: 'Nsele', city: 'Kinshasa' },
  { id: 'selembao', name: 'Selembao', city: 'Kinshasa' },
] as const;
