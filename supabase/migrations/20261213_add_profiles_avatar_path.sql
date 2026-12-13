-- Migration non destructive : ajout de avatar_path sur public.profiles
-- Objectif : permettre aux comptes Client et Prestataire de stocker le chemin
-- de leur photo de profil dans le bucket public Supabase Storage "sunga-avatars"
-- ({auth.uid()}/avatar-{uniqueId}.{ext}) tout en conservant provider_profiles.avatar_path.

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS avatar_path text;

COMMENT ON COLUMN public.profiles.avatar_path IS
  'Chemin relatif du fichier avatar dans le bucket Storage sunga-avatars ({auth.uid()}/avatar-{id}.{ext}).';

-- Synchronisation non destructive optionnelle pour les prestataires existants
-- dont profiles.avatar_path est encore NULL.
UPDATE public.profiles AS p
SET avatar_path = pp.avatar_path
FROM public.provider_profiles AS pp
WHERE pp.user_id = p.id
  AND p.avatar_path IS NULL
  AND pp.avatar_path IS NOT NULL;

-- Note sécurité / RLS :
-- Conserver les politiques RLS existantes sur public.profiles et storage.objects :
-- 1. Chaque utilisateur authentifié ne peut insérer/modifier que sa propre ligne (auth.uid() = id).
-- 2. Le bucket "sunga-avatars" limite le premier segment de chemin à auth.uid()::text,
--    la taille maximale à 5 Mo (5242880 octets) et les types MIME à image/jpeg, image/png, image/webp.
