
-- ========== ENUMS ==========
CREATE TYPE public.app_role AS ENUM ('super_admin', 'client_admin', 'respondent');
CREATE TYPE public.dimension AS ENUM ('digital', 'behavioural', 'functional', 'creative');
CREATE TYPE public.question_tag AS ENUM ('readiness', 'willingness', 'preamble');
CREATE TYPE public.attempt_status AS ENUM ('in_progress', 'completed');
CREATE TYPE public.role_tier AS ENUM ('individual_contributor', 'team_lead', 'manager', 'senior_leader', 'executive');

-- ========== UTILITY: updated_at trigger ==========
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;

-- ========== ORGANIZATIONS ==========
CREATE TABLE public.organizations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  sector TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TRIGGER trg_organizations_updated BEFORE UPDATE ON public.organizations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ========== PROFILES ==========
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  display_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TRIGGER trg_profiles_updated BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ========== USER ROLES (system-wide) ==========
CREATE TABLE public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role app_role NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);

-- Security-definer helper to check roles without recursive RLS
CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role app_role)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role
  )
$$;

-- ========== ORGANIZATION MEMBERS ==========
CREATE TABLE public.organization_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role app_role NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (organization_id, user_id)
);
CREATE INDEX idx_org_members_user ON public.organization_members(user_id);

-- Helper: is user a member of org
CREATE OR REPLACE FUNCTION public.is_org_member(_user_id UUID, _org_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.organization_members
    WHERE user_id = _user_id AND organization_id = _org_id
  )
$$;

-- Helper: is user a client_admin of org
CREATE OR REPLACE FUNCTION public.is_org_admin(_user_id UUID, _org_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.organization_members
    WHERE user_id = _user_id AND organization_id = _org_id AND role = 'client_admin'
  )
$$;

-- ========== ASSESSMENT INSTRUMENT (global lookup) ==========
CREATE TABLE public.assessment_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  version TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  version_id UUID NOT NULL REFERENCES public.assessment_versions(id) ON DELETE CASCADE,
  position INT NOT NULL,
  tag question_tag NOT NULL,
  dimension dimension,  -- null for preamble
  preamble_key TEXT,    -- e.g. 'role_tier','function','ai_exposure','sector'
  prompt TEXT NOT NULL,
  helper_text TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (version_id, position)
);
CREATE INDEX idx_questions_version ON public.questions(version_id);

CREATE TABLE public.question_options (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  question_id UUID NOT NULL REFERENCES public.questions(id) ON DELETE CASCADE,
  position INT NOT NULL,
  label TEXT NOT NULL,            -- "A", "B", ...
  body TEXT NOT NULL,             -- the descriptive option text
  score NUMERIC(3,2),             -- 1.00–4.00 for scored items, null for preamble
  preamble_value TEXT,            -- e.g. 'executive' for preamble options
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (question_id, position)
);
CREATE INDEX idx_options_question ON public.question_options(question_id);

-- ========== ATTEMPTS ==========
CREATE TABLE public.assessment_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  organization_id UUID REFERENCES public.organizations(id) ON DELETE SET NULL,
  version_id UUID NOT NULL REFERENCES public.assessment_versions(id),
  status attempt_status NOT NULL DEFAULT 'in_progress',
  role_tier role_tier,
  fn_area TEXT,
  ai_exposure TEXT,
  sector TEXT,
  scores JSONB,            -- computed per-dimension/tag scores on completion
  matrix_cell TEXT,        -- e.g. 'high-high'
  maturity_level NUMERIC(3,2),
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_attempts_user ON public.assessment_attempts(user_id);
CREATE INDEX idx_attempts_org ON public.assessment_attempts(organization_id);
CREATE TRIGGER trg_attempts_updated BEFORE UPDATE ON public.assessment_attempts
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.attempt_answers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  attempt_id UUID NOT NULL REFERENCES public.assessment_attempts(id) ON DELETE CASCADE,
  question_id UUID NOT NULL REFERENCES public.questions(id) ON DELETE CASCADE,
  option_id UUID NOT NULL REFERENCES public.question_options(id) ON DELETE CASCADE,
  score NUMERIC(3,2),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (attempt_id, question_id)
);
CREATE TRIGGER trg_answers_updated BEFORE UPDATE ON public.attempt_answers
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ========== ENABLE RLS ==========
ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organization_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assessment_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.question_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assessment_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attempt_answers ENABLE ROW LEVEL SECURITY;

-- ========== POLICIES ==========

-- organizations
CREATE POLICY "members read own org" ON public.organizations FOR SELECT TO authenticated
  USING (public.is_org_member(auth.uid(), id) OR public.has_role(auth.uid(), 'super_admin'));
CREATE POLICY "super admin manage orgs" ON public.organizations FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'super_admin'));

-- profiles
CREATE POLICY "users read own profile" ON public.profiles FOR SELECT TO authenticated
  USING (id = auth.uid() OR public.has_role(auth.uid(), 'super_admin'));
CREATE POLICY "users update own profile" ON public.profiles FOR UPDATE TO authenticated
  USING (id = auth.uid()) WITH CHECK (id = auth.uid());
CREATE POLICY "users insert own profile" ON public.profiles FOR INSERT TO authenticated
  WITH CHECK (id = auth.uid());

-- user_roles
CREATE POLICY "users read own roles" ON public.user_roles FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'super_admin'));
CREATE POLICY "super admin manage roles" ON public.user_roles FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'super_admin'));

-- organization_members
CREATE POLICY "members read own org members" ON public.organization_members FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR public.is_org_admin(auth.uid(), organization_id)
    OR public.has_role(auth.uid(), 'super_admin')
  );
CREATE POLICY "admin manage org members" ON public.organization_members FOR ALL TO authenticated
  USING (
    public.is_org_admin(auth.uid(), organization_id)
    OR public.has_role(auth.uid(), 'super_admin')
  )
  WITH CHECK (
    public.is_org_admin(auth.uid(), organization_id)
    OR public.has_role(auth.uid(), 'super_admin')
  );

-- assessment_versions / questions / options — readable to any authenticated user
CREATE POLICY "auth read versions" ON public.assessment_versions FOR SELECT TO authenticated USING (true);
CREATE POLICY "auth read questions" ON public.questions FOR SELECT TO authenticated USING (true);
CREATE POLICY "auth read options" ON public.question_options FOR SELECT TO authenticated USING (true);
CREATE POLICY "super admin manage versions" ON public.assessment_versions FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin')) WITH CHECK (public.has_role(auth.uid(), 'super_admin'));
CREATE POLICY "super admin manage questions" ON public.questions FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin')) WITH CHECK (public.has_role(auth.uid(), 'super_admin'));
CREATE POLICY "super admin manage options" ON public.question_options FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin')) WITH CHECK (public.has_role(auth.uid(), 'super_admin'));

-- assessment_attempts
CREATE POLICY "users read own attempts" ON public.assessment_attempts FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR (organization_id IS NOT NULL AND public.is_org_admin(auth.uid(), organization_id))
    OR public.has_role(auth.uid(), 'super_admin')
  );
CREATE POLICY "users insert own attempt" ON public.assessment_attempts FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());
CREATE POLICY "users update own attempt" ON public.assessment_attempts FOR UPDATE TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- attempt_answers
CREATE POLICY "users read own answers" ON public.attempt_answers FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.assessment_attempts a
    WHERE a.id = attempt_id
      AND (
        a.user_id = auth.uid()
        OR (a.organization_id IS NOT NULL AND public.is_org_admin(auth.uid(), a.organization_id))
        OR public.has_role(auth.uid(), 'super_admin')
      )
  ));
CREATE POLICY "users insert own answers" ON public.attempt_answers FOR INSERT TO authenticated
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.assessment_attempts a WHERE a.id = attempt_id AND a.user_id = auth.uid()
  ));
CREATE POLICY "users update own answers" ON public.attempt_answers FOR UPDATE TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.assessment_attempts a WHERE a.id = attempt_id AND a.user_id = auth.uid()
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.assessment_attempts a WHERE a.id = attempt_id AND a.user_id = auth.uid()
  ));

-- ========== ON SIGNUP TRIGGER: create profile + default role ==========
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, email, display_name)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'display_name', split_part(NEW.email, '@', 1))
  );
  INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'respondent');
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ========== SEED: active assessment version v2.2 ==========
INSERT INTO public.assessment_versions (version, title, is_active)
VALUES ('2.2', 'AI Readiness Assessment v2.2', true);
