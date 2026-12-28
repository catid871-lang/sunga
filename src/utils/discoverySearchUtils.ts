import { DiscoverFeedItem } from '../video/videoTypes';

export const CLIENT_BOTTOM_NAV_IDS = ['home', 'chat', 'profile', 'settings'] as const;
export type ClientBottomNavId = (typeof CLIENT_BOTTOM_NAV_IDS)[number];

/**
 * Normalise une requête de recherche :
 * - supprime les espaces superflus en début/fin et réduit les espaces multiples
 * - retire un éventuel préfixe `#`
 * - retire les diacritiques/accents (NFD)
 * - passe en minuscules
 */
export function normalizeSearchQuery(raw: string): string {
  return String(raw ?? '')
    .trim()
    .replace(/^#+/, '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

/**
 * Teste si un texte correspond à une requête normalisée (insensible à la casse et aux accents).
 */
export function matchesNormalizedQuery(text: string | null | undefined, rawQuery: string): boolean {
  const q = normalizeSearchQuery(rawQuery);
  if (!q) return true;
  const target = normalizeSearchQuery(text ?? '');
  return target.includes(q);
}

/**
 * Filtre strictement les publications Discovery visibles et approuvées (vidéos et photos).
 */
export function filterPublicDiscoveryItems(
  items: readonly DiscoverFeedItem[],
  options?: { query?: string; mediaTypes?: readonly ('video' | 'photo' | 'document')[] },
): DiscoverFeedItem[] {
  const allowedTypes = options?.mediaTypes ?? ['video', 'photo'];
  const q = normalizeSearchQuery(options?.query ?? '');

  return items.filter((item) => {
    if (!item.media.isApproved || item.media.moderationStatus !== 'approved') {
      return false;
    }
    if (!allowedTypes.includes(item.media.mediaType)) {
      return false;
    }
    if (!q) return true;

    const haystack = [
      item.media.title,
      item.media.caption,
      item.provider.displayName,
      item.provider.profession,
      item.provider.commune,
      ...(item.media.hashtags ?? []),
    ]
      .filter(Boolean)
      .join(' ');

    return normalizeSearchQuery(haystack).includes(q);
  });
}

/**
 * Détermine le mode de préchargement vidéo strictement limité à la diapositive active
 * et à l'élément immédiatement suivant (jamais de chargement global du feed).
 */
export function getSlideVideoPreloadMode(
  slideIndex: number,
  activeIndex: number,
): 'auto' | 'metadata' | 'none' {
  if (slideIndex === activeIndex) return 'auto';
  if (slideIndex === activeIndex + 1) return 'metadata';
  return 'none';
}

/**
 * Attribue une proportion harmonieuse (carré / portrait) pour la mosaïque Discovery 2 colonnes.
 * L'alternance entre gauche et droite crée un rythme visuel éditorial équilibré sans coupure.
 */
export function getDiscoveryTileAspectClass(column: 'left' | 'right', rowIndex: number): string {
  if (column === 'left') {
    return rowIndex % 2 === 0 ? 'aspect-[4/5]' : 'aspect-square';
  }
  return rowIndex % 2 === 0 ? 'aspect-square' : 'aspect-[4/5]';
}

/**
 * Pagine une liste d'éléments sans duplication.
 */
export function splitIntoDiscoveryColumns<T>(items: readonly T[]): {
  left: T[];
  right: T[];
} {
  const left: T[] = [];
  const right: T[] = [];
  items.forEach((item, index) => {
    if (index % 2 === 0) {
      left.push(item);
    } else {
      right.push(item);
    }
  });
  return { left, right };
}
