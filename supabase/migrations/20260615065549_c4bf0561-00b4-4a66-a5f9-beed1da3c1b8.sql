
CREATE TABLE public.report_facts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  body text NOT NULL,
  reference text,
  position integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.report_facts TO anon, authenticated;
GRANT ALL ON public.report_facts TO service_role;

ALTER TABLE public.report_facts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public can read active facts"
  ON public.report_facts FOR SELECT
  USING (is_active = true);

CREATE POLICY "Super admins manage facts"
  ON public.report_facts FOR ALL
  USING (public.has_role(auth.uid(), 'super_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'super_admin'));

CREATE TRIGGER report_facts_updated_at
  BEFORE UPDATE ON public.report_facts
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
