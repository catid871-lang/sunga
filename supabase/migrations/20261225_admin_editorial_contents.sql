-- ============================================================================
-- SUNGA — MIGRATION LOCALE : CONTENUS ÉDITORIAUX ADMINISTRATIFS
-- (Annonces et Publicités — Zone éditoriale Accueil Client & Prestataire)
-- IMPORTANT : Migration locale uniquement. Ne pas exécuter à distance sans
-- validation préalable de l'administrateur.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.admin_editorial_contents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  content_type text NOT NULL DEFAULT 'announcement' CHECK (content_type IN ('announcement', 'ad')),
  title text NOT NULL CHECK (char_length(btrim(title)) > 0),
  description text,
  media_type text NOT NULL CHECK (media_type IN ('image', 'video')),
  media_path text NOT NULL CHECK (char_length(btrim(media_path)) > 0),
  thumbnail_path text,
  is_banner boolean NOT NULL DEFAULT false,
  is_priority boolean NOT NULL DEFAULT false,
  audience text NOT NULL DEFAULT 'both' CHECK (audience IN ('client', 'provider', 'both')),
  status text NOT NULL DEFAULT 'published' CHECK (status IN ('published', 'suspended')),
  start_date timestamptz,
  end_date timestamptz,
  cta_label text,
  cta_url text,
  sort_order integer NOT NULL DEFAULT 0,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT admin_editorial_dates_check CHECK (
    end_date IS NULL OR start_date IS NULL OR end_date >= start_date
  )
);

-- Compatibilité si une version antérieure de la table existe déjà localement
ALTER TABLE public.admin_editorial_contents
  ADD COLUMN IF NOT EXISTS content_type text NOT NULL DEFAULT 'announcement';
ALTER TABLE public.admin_editorial_contents
  ADD COLUMN IF NOT EXISTS thumbnail_path text;
ALTER TABLE public.admin_editorial_contents
  ADD COLUMN IF NOT EXISTS created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;

-- Index pour le chargement rapide du flux actif (accueil mobile RDC)
CREATE INDEX IF NOT EXISTS idx_admin_editorial_active_feed
  ON public.admin_editorial_contents (status, audience, is_banner, is_priority, sort_order)
  WHERE status = 'published';

CREATE INDEX IF NOT EXISTS idx_admin_editorial_schedule
  ON public.admin_editorial_contents (start_date, end_date);

-- Mise à jour automatique de updated_at
CREATE OR REPLACE FUNCTION public.set_admin_editorial_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_admin_editorial_updated_at ON public.admin_editorial_contents;
CREATE TRIGGER trg_admin_editorial_updated_at
  BEFORE UPDATE ON public.admin_editorial_contents
  FOR EACH ROW
  EXECUTE FUNCTION public.set_admin_editorial_updated_at();

-- Permissions SQL explicites (gouvernées par RLS)
REVOKE ALL ON public.admin_editorial_contents FROM PUBLIC;
GRANT SELECT ON public.admin_editorial_contents TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.admin_editorial_contents TO authenticated;
GRANT ALL ON public.admin_editorial_contents TO service_role;

-- Row Level Security (RLS)
ALTER TABLE public.admin_editorial_contents ENABLE ROW LEVEL SECURITY;

-- 1. Lecture publique (anon + authenticated) : uniquement les contenus publiés et actifs.
--    Note : n'appelle PAS public.is_admin() afin d'éviter toute erreur de permission pour anon.
DROP POLICY IF EXISTS "Anyone can view published editorial contents" ON public.admin_editorial_contents;
CREATE POLICY "Anyone can view published editorial contents"
  ON public.admin_editorial_contents
  FOR SELECT
  TO anon, authenticated
  USING (
    status = 'published'
    AND (start_date IS NULL OR start_date <= now())
    AND (end_date IS NULL OR end_date >= now())
  );

-- 2. Lecture complète administrateur (inclus suspendus, planifiés, expirés) via public.is_admin()
--    Note : public.admin_users est révoqué pour authenticated ; on utilise donc public.is_admin() (SECURITY DEFINER).
DROP POLICY IF EXISTS "Admins read all editorial contents" ON public.admin_editorial_contents;
CREATE POLICY "Admins read all editorial contents"
  ON public.admin_editorial_contents
  FOR SELECT
  TO authenticated
  USING (public.is_admin());

-- 3. Gestion complète administrateur (INSERT / UPDATE / DELETE) via public.is_admin()
DROP POLICY IF EXISTS "Admins manage editorial contents" ON public.admin_editorial_contents;
DROP POLICY IF EXISTS "Admins insert editorial contents" ON public.admin_editorial_contents;
CREATE POLICY "Admins insert editorial contents"
  ON public.admin_editorial_contents
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins update editorial contents" ON public.admin_editorial_contents;
CREATE POLICY "Admins update editorial contents"
  ON public.admin_editorial_contents
  FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins delete editorial contents" ON public.admin_editorial_contents;
CREATE POLICY "Admins delete editorial contents"
  ON public.admin_editorial_contents
  FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- 4. Bucket Storage dédié aux médias éditoriaux publics (images/vidéos officielles admin)
INSERT INTO storage.buckets (id, name, public)
VALUES ('sunga-editorial-media', 'sunga-editorial-media', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Editorial media public read" ON storage.objects;
CREATE POLICY "Editorial media public read"
  ON storage.objects
  FOR SELECT
  TO anon, authenticated
  USING (bucket_id = 'sunga-editorial-media');

DROP POLICY IF EXISTS "Editorial media admin insert" ON storage.objects;
CREATE POLICY "Editorial media admin insert"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'sunga-editorial-media' AND public.is_admin());

DROP POLICY IF EXISTS "Editorial media admin update" ON storage.objects;
CREATE POLICY "Editorial media admin update"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (bucket_id = 'sunga-editorial-media' AND public.is_admin())
  WITH CHECK (bucket_id = 'sunga-editorial-media' AND public.is_admin());

DROP POLICY IF EXISTS "Editorial media admin delete" ON storage.objects;
CREATE POLICY "Editorial media admin delete"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (bucket_id = 'sunga-editorial-media' AND public.is_admin());
