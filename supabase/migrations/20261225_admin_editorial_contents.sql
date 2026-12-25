-- ============================================================================
-- SUNGA — TABLE DES CONTENUS ÉDITORIAUX ADMINISTRATIFS (Annonces et Publicités)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.admin_editorial_contents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  description text,
  media_type text NOT NULL CHECK (media_type IN ('image', 'video')),
  media_path text NOT NULL,
  is_banner boolean NOT NULL DEFAULT false,
  is_priority boolean NOT NULL DEFAULT false,
  audience text NOT NULL DEFAULT 'both' CHECK (audience IN ('client', 'provider', 'both')),
  status text NOT NULL DEFAULT 'published' CHECK (status IN ('published', 'suspended')),
  start_date timestamptz,
  end_date timestamptz,
  cta_label text,
  cta_url text,
  sort_order integer DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.admin_editorial_contents ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can view published editorial contents" ON public.admin_editorial_contents;
CREATE POLICY "Anyone can view published editorial contents" ON public.admin_editorial_contents
  FOR SELECT USING (
    status = 'published'
    AND (start_date IS NULL OR start_date <= now())
    AND (end_date IS NULL OR end_date >= now())
  );

DROP POLICY IF EXISTS "Admins manage editorial contents" ON public.admin_editorial_contents;
CREATE POLICY "Admins manage editorial contents" ON public.admin_editorial_contents
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM public.admin_users aus
      WHERE aus.user_id = auth.uid()
    )
  );
