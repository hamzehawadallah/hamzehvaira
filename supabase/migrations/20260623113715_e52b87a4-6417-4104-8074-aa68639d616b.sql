
CREATE TABLE public.dimension_intros (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dimension TEXT NOT NULL UNIQUE CHECK (dimension IN ('digital','behavioural','functional','creative')),
  eyebrow TEXT,
  title TEXT NOT NULL,
  body TEXT,
  enabled BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT ON public.dimension_intros TO anon;
GRANT SELECT ON public.dimension_intros TO authenticated;
GRANT ALL ON public.dimension_intros TO service_role;

ALTER TABLE public.dimension_intros ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can read dimension intros"
  ON public.dimension_intros FOR SELECT
  USING (true);

CREATE POLICY "Super admins manage dimension intros"
  ON public.dimension_intros FOR ALL
  USING (public.has_role(auth.uid(), 'super_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'super_admin'));

CREATE TRIGGER dimension_intros_set_updated_at
  BEFORE UPDATE ON public.dimension_intros
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

INSERT INTO public.dimension_intros (dimension, eyebrow, title, body) VALUES
  ('digital',     'Dimension 01', 'Digital',     'Technical fluency and data literacy. The next few questions explore how comfortably you work with digital tools and data.'),
  ('behavioural', 'Dimension 02', 'Behavioural', 'Mindset, adaptability and ethics. The next few questions explore how you respond to change and uncertainty around AI.'),
  ('functional',  'Dimension 03', 'Functional',  'Workflow integration and efficiency. The next few questions explore how AI fits into your day-to-day work.'),
  ('creative',    'Dimension 04', 'Creative',    'Innovation and generative potential. The next few questions explore how you use AI to imagine and create.');
