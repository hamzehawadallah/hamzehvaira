
CREATE TABLE IF NOT EXISTS public.ai_settings (
  id integer PRIMARY KEY DEFAULT 1,
  provider text NOT NULL DEFAULT 'anthropic',
  model text NOT NULL DEFAULT 'claude-sonnet-4-5-20250929',
  enabled boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid,
  CONSTRAINT ai_settings_single_row CHECK (id = 1),
  CONSTRAINT ai_settings_provider_check CHECK (provider IN ('anthropic','gemini','lovable'))
);

ALTER TABLE public.ai_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Super admins read ai settings"
  ON public.ai_settings FOR SELECT TO authenticated
  USING (has_role(auth.uid(), 'super_admin'::app_role));

CREATE POLICY "Super admins insert ai settings"
  ON public.ai_settings FOR INSERT TO authenticated
  WITH CHECK (has_role(auth.uid(), 'super_admin'::app_role));

CREATE POLICY "Super admins update ai settings"
  ON public.ai_settings FOR UPDATE TO authenticated
  USING (has_role(auth.uid(), 'super_admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'super_admin'::app_role));

INSERT INTO public.ai_settings (id, provider, model, enabled)
VALUES (1, 'anthropic', 'claude-sonnet-4-5-20250929', true)
ON CONFLICT (id) DO NOTHING;
