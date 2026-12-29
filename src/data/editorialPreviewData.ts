import {
  EditorialItem,
  EditorialTargetAudience,
  selectActiveEditorialFeed,
} from '../services/editorialService';

/**
 * Données d'aperçu temporaires pour visualiser le rendu de la zone éditoriale
 * tant que la table Supabase `admin_editorial_contents` ne contient pas encore
 * de contenus réels publiés. Dès que Supabase renvoie des contenus actifs,
 * ils remplacent automatiquement cet aperçu.
 */
export const EDITORIAL_PREVIEW_ITEMS: readonly EditorialItem[] = [
  {
    id: 'preview-banner-kinshasa',
    contentType: 'announcement',
    title: 'Des pros vérifiés près de chez vous',
    description: 'Trouvez un électricien, plombier ou technicien climatisation à Kinshasa en quelques minutes.',
    mediaType: 'image',
    mediaPath: '/editorial/hero.jpg',
    isBanner: true,
    isPriority: true,
    audience: 'both',
    status: 'published',
    ctaLabel: 'Découvrir',
    ctaUrl: '/recherche',
    sortOrder: 1,
  },
  {
    id: 'preview-circle-electric',
    contentType: 'ad',
    title: 'Électricité',
    description: 'Contrôle de tableau électrique, mise aux normes et dépannage rapide à Gombe, Limete et Ngaliema.',
    mediaType: 'image',
    mediaPath: '/editorial/electric.jpg',
    isBanner: false,
    isPriority: false,
    audience: 'both',
    status: 'published',
    ctaLabel: 'Voir les pros',
    ctaUrl: '/recherche',
    sortOrder: 2,
  },
  {
    id: 'preview-circle-plumbing',
    contentType: 'ad',
    title: 'Plomberie',
    description: 'Installation sanitaire, réparation de fuites et robinetterie moderne garantie.',
    mediaType: 'image',
    mediaPath: '/editorial/plumbing.jpg',
    isBanner: false,
    isPriority: false,
    audience: 'client',
    status: 'published',
    ctaLabel: 'Demander',
    ctaUrl: '/recherche',
    sortOrder: 3,
  },
  {
    id: 'preview-circle-clim',
    contentType: 'ad',
    title: 'Climatisation',
    description: 'Entretien complet, nettoyage des filtres et recharge de gaz avant la saison chaude.',
    mediaType: 'image',
    mediaPath: '/editorial/clim.jpg',
    isBanner: false,
    isPriority: false,
    audience: 'both',
    status: 'published',
    ctaLabel: 'Planifier',
    ctaUrl: '/recherche',
    sortOrder: 4,
  },
  {
    id: 'preview-circle-sunga-one',
    contentType: 'announcement',
    title: 'SUNGA ONE',
    description: 'Mettez vos services en avant et activez votre badge vérifié pour recevoir plus de demandes.',
    mediaType: 'image',
    mediaPath: '/assets/aistudio/file_000000003f44920899a0b1d875146bc9_080070c5.png',
    isBanner: false,
    isPriority: false,
    audience: 'provider',
    status: 'published',
    ctaLabel: 'Découvrir',
    ctaUrl: '/profil',
    sortOrder: 5,
  },
  {
    id: 'preview-circle-kit-pro',
    contentType: 'ad',
    title: 'Outillage Pro',
    description: 'Offre partenaire : équipements de chantier et sécurité disponibles pour les artisans inscrits.',
    mediaType: 'image',
    mediaPath: '/editorial/pro.jpg',
    isBanner: false,
    isPriority: false,
    audience: 'both',
    status: 'published',
    ctaLabel: 'En savoir plus',
    sortOrder: 6,
  },
];

export function getEditorialPreviewFeed(audience: EditorialTargetAudience): {
  banner: EditorialItem | null;
  circles: EditorialItem[];
} {
  return selectActiveEditorialFeed(EDITORIAL_PREVIEW_ITEMS, audience, new Date());
}
