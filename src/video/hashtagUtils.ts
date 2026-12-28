export const MAX_HASHTAGS_PER_PUBLICATION = 8;
export const MIN_HASHTAG_LENGTH = 2;
export const MAX_HASHTAG_LENGTH = 40;

const DANGEROUS_HASHTAG_PATTERN = /[<>'"`/\\;{}()[\]|$*=]/;
const SAFE_HASHTAG_SLUG_PATTERN = /^[a-z0-9_]+$/;

export interface HashtagValidationResult {
  valid: boolean;
  normalized?: string;
  error?: string;
}

/**
 * Normalise un hashtag en minuscules ASCII sans accents ni préfixe `#`.
 * Ex: `#Électricité_Kinshasa` -> `electricite_kinshasa`.
 */
export function normalizeHashtag(raw: string): string {
  const trimmed = String(raw ?? '').trim().replace(/^#+/, '');
  if (!trimmed) return '';
  return trimmed
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[\s-]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');
}

/**
 * Valide strictement un hashtag avant association ou recherche.
 * Rejette caractères dangereux, longueurs excessives et formats invalides.
 */
export function validateHashtag(raw: string): HashtagValidationResult {
  const rawTrimmed = String(raw ?? '').trim();
  if (!rawTrimmed) {
    return { valid: false, error: 'Saisissez un hashtag valide.' };
  }
  if (rawTrimmed.length > MAX_HASHTAG_LENGTH + 8) {
    return {
      valid: false,
      error: `Le hashtag est trop long (max ${MAX_HASHTAG_LENGTH} caractères).`,
    };
  }
  if (DANGEROUS_HASHTAG_PATTERN.test(rawTrimmed)) {
    return {
      valid: false,
      error: 'Caractères non autorisés dans le hashtag.',
    };
  }

  const normalized = normalizeHashtag(rawTrimmed);
  if (!normalized || normalized.length < MIN_HASHTAG_LENGTH) {
    return {
      valid: false,
      error: `Un hashtag doit contenir au moins ${MIN_HASHTAG_LENGTH} caractères.`,
    };
  }
  if (normalized.length > MAX_HASHTAG_LENGTH) {
    return {
      valid: false,
      error: `Un hashtag ne peut pas dépasser ${MAX_HASHTAG_LENGTH} caractères.`,
    };
  }
  if (!SAFE_HASHTAG_SLUG_PATTERN.test(normalized)) {
    return {
      valid: false,
      error: 'Utilisez uniquement des lettres, chiffres et tirets bas.',
    };
  }
  return { valid: true, normalized };
}

/**
 * Déduplique et normalise une liste de hashtags en appliquant la limite UX de 8.
 */
export function normalizeHashtagList(
  rawTags: readonly string[],
  maxCount: number = MAX_HASHTAGS_PER_PUBLICATION,
): { tags: string[]; rejected: Array<{ raw: string; error: string }> } {
  const seen = new Set<string>();
  const tags: string[] = [];
  const rejected: Array<{ raw: string; error: string }> = [];

  for (const raw of rawTags) {
    const check = validateHashtag(raw);
    if (!check.valid || !check.normalized) {
      rejected.push({ raw, error: check.error || 'Hashtag invalide.' });
      continue;
    }
    if (seen.has(check.normalized)) {
      continue;
    }
    if (tags.length >= maxCount) {
      rejected.push({
        raw,
        error: `Limite maximale atteinte (${maxCount} hashtags par publication).`,
      });
      continue;
    }
    seen.add(check.normalized);
    tags.push(check.normalized);
  }

  return { tags, rejected };
}

/**
 * Découpe une saisie libre (ex: "#plomberie, gombe electricite") en hashtags valides.
 */
export function parseHashtagInput(rawText: string): {
  tags: string[];
  rejected: Array<{ raw: string; error: string }>;
} {
  const tokens = String(rawText ?? '')
    .split(/[\s,;]+/)
    .map((t) => t.trim())
    .filter(Boolean);
  return normalizeHashtagList(tokens);
}

/**
 * Fusionne des hashtags existants avec de nouveaux ajouts (déduplication + limite 8).
 */
export function mergeHashtags(
  existing: readonly string[],
  additions: readonly string[],
  maxCount: number = MAX_HASHTAGS_PER_PUBLICATION,
): { tags: string[]; rejected: Array<{ raw: string; error: string }> } {
  return normalizeHashtagList([...existing, ...additions], maxCount);
}

/**
 * Extrait les tokens `#hashtag` éventuellement écrits dans une légende.
 */
export function extractHashtagsFromText(text: string): string[] {
  if (!text) return [];
  const matches = text.match(/#[a-zA-Z0-9_\u00C0-\u024F]{2,40}/g) ?? [];
  return normalizeHashtagList(matches).tags;
}

/**
 * Formate un hashtag normalisé pour affichage (`#electricite`).
 */
export function formatHashtagDisplay(tag: string): string {
  const normalized = normalizeHashtag(tag);
  return normalized ? `#${normalized}` : '';
}

/**
 * Calcule un score d'affinité simple à partir des hashtags vus/préférés par l'utilisateur.
 * S'ajoute aux signaux existants sans les remplacer.
 */
export function computeHashtagAffinityBoost(
  mediaHashtags: readonly string[] | undefined,
  preferredHashtags: readonly string[] | undefined,
): number {
  if (!mediaHashtags?.length || !preferredHashtags?.length) return 0;
  const preferredSet = new Set(preferredHashtags.map(normalizeHashtag).filter(Boolean));
  let hits = 0;
  for (const tag of mediaHashtags) {
    if (preferredSet.has(normalizeHashtag(tag))) {
      hits += 1;
    }
  }
  return hits;
}
