
CREATE TABLE public.preamble_questions (
  key text PRIMARY KEY CHECK (key IN ('role_tier','fn_area','sector','ai_exposure')),
  prompt text NOT NULL,
  helper_text text,
  position integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.preamble_questions TO anon, authenticated;
GRANT ALL ON public.preamble_questions TO service_role;
ALTER TABLE public.preamble_questions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "preamble_questions readable by all" ON public.preamble_questions FOR SELECT USING (true);
CREATE POLICY "preamble_questions writable by super_admin" ON public.preamble_questions FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'super_admin')) WITH CHECK (public.has_role(auth.uid(),'super_admin'));
CREATE TRIGGER preamble_questions_updated BEFORE UPDATE ON public.preamble_questions FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.preamble_options (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key text NOT NULL REFERENCES public.preamble_questions(key) ON DELETE CASCADE,
  value text NOT NULL,
  label text NOT NULL,
  position integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(key, value)
);
GRANT SELECT ON public.preamble_options TO anon, authenticated;
GRANT ALL ON public.preamble_options TO service_role;
ALTER TABLE public.preamble_options ENABLE ROW LEVEL SECURITY;
CREATE POLICY "preamble_options readable by all" ON public.preamble_options FOR SELECT USING (true);
CREATE POLICY "preamble_options writable by super_admin" ON public.preamble_options FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'super_admin')) WITH CHECK (public.has_role(auth.uid(),'super_admin'));
CREATE TRIGGER preamble_options_updated BEFORE UPDATE ON public.preamble_options FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Seed default preamble questions
INSERT INTO public.preamble_questions (key, prompt, helper_text, position) VALUES
  ('role_tier', 'Which best describes your current role?', NULL, 1),
  ('fn_area', 'Which function best describes your work?', NULL, 2),
  ('ai_exposure', 'How much AI exposure do you have in your current work?', NULL, 3),
  ('sector', 'Which sector do you operate in?', NULL, 4);

-- Seed options
INSERT INTO public.preamble_options (key, value, label, position) VALUES
  ('role_tier','executive','Executive (C-suite, board-level)',1),
  ('role_tier','senior_leader','Senior leader (director, VP, head-of)',2),
  ('role_tier','manager','Manager (team or function lead)',3),
  ('role_tier','individual_contributor','Individual contributor (specialist, analyst)',4),
  ('role_tier','operational','Operational / frontline staff',5),
  ('fn_area','strategy','Strategy, corporate development, transformation',1),
  ('fn_area','operations','Operations, supply chain, delivery',2),
  ('fn_area','technology','Technology, engineering, data, IT',3),
  ('fn_area','commercial','Commercial (sales, marketing, growth, partnerships)',4),
  ('fn_area','finance','Finance (FP&A, controlling, treasury, audit)',5),
  ('fn_area','people','People & HR (talent, L&D, ops)',6),
  ('fn_area','creative_product','Creative, design, product',7),
  ('fn_area','other','Other / cross-functional',8),
  ('ai_exposure','none','No exposure',1),
  ('ai_exposure','occasional','Occasional use',2),
  ('ai_exposure','regular','Regular use',3),
  ('ai_exposure','embedded','Embedded in daily work',4),
  ('sector','financial_services','Banking, insurance and financial services',1),
  ('sector','healthcare','Healthcare, life sciences and pharma',2),
  ('sector','public_sector','Public sector and government',3),
  ('sector','technology','Technology, software and internet',4),
  ('sector','industrials','Industrials, manufacturing, energy',5),
  ('sector','consumer','Consumer goods, retail and hospitality',6),
  ('sector','professional_services','Professional services and consulting',7),
  ('sector','education','Education and academia',8),
  ('sector','other','Other / cross-sector',9);
