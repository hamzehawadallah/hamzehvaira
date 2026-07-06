
CREATE TABLE public.benchmarks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  version_id uuid NOT NULL,
  role_tier role_tier NOT NULL,
  fn_area text NOT NULL,
  sector text NOT NULL,
  digital_readiness numeric(3,2),
  behavioural_readiness numeric(3,2),
  functional_readiness numeric(3,2),
  creative_readiness numeric(3,2),
  rationale jsonb,
  source text NOT NULL DEFAULT 'ai_generated',
  generated_at timestamptz,
  edited_at timestamptz,
  edited_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (version_id, role_tier, fn_area, sector)
);

CREATE INDEX benchmarks_combo_idx ON public.benchmarks (role_tier, fn_area, sector);
CREATE INDEX benchmarks_version_idx ON public.benchmarks (version_id);

ALTER TABLE public.benchmarks ENABLE ROW LEVEL SECURITY;

CREATE POLICY "public read benchmarks"
  ON public.benchmarks FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY "super admin manage benchmarks"
  ON public.benchmarks FOR ALL
  TO authenticated
  USING (has_role(auth.uid(), 'super_admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'super_admin'::app_role));

CREATE TRIGGER benchmarks_set_updated_at
  BEFORE UPDATE ON public.benchmarks
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
