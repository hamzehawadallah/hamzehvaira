
-- 1. assessment_activities
CREATE TABLE public.assessment_activities (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  organization_id uuid references public.organizations(id) on delete cascade,
  version_id uuid not null references public.assessment_versions(id),
  status text not null default 'active' check (status in ('active','closed')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
CREATE UNIQUE INDEX assessment_activities_name_org_uniq
  ON public.assessment_activities (organization_id, lower(name))
  WHERE organization_id IS NOT NULL;
CREATE UNIQUE INDEX assessment_activities_name_public_uniq
  ON public.assessment_activities (lower(name))
  WHERE organization_id IS NULL;
CREATE INDEX assessment_activities_org_idx ON public.assessment_activities(organization_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.assessment_activities TO authenticated;
GRANT ALL ON public.assessment_activities TO service_role;
ALTER TABLE public.assessment_activities ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Super admins manage activities"
  ON public.assessment_activities FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'super_admin'));

CREATE POLICY "Org admins view their activities"
  ON public.assessment_activities FOR SELECT TO authenticated
  USING (organization_id IS NOT NULL AND public.is_org_admin(auth.uid(), organization_id));

CREATE TRIGGER assessment_activities_set_updated
  BEFORE UPDATE ON public.assessment_activities
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2. activity_participants
CREATE TABLE public.activity_participants (
  id uuid primary key default gen_random_uuid(),
  activity_id uuid not null references public.assessment_activities(id) on delete cascade,
  email text not null,
  name text,
  invite_token text not null unique default encode(gen_random_bytes(24),'hex'),
  invited_at timestamptz not null default now(),
  last_emailed_at timestamptz,
  created_at timestamptz not null default now(),
  UNIQUE (activity_id, email)
);
CREATE INDEX activity_participants_activity_idx ON public.activity_participants(activity_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.activity_participants TO authenticated;
GRANT ALL ON public.activity_participants TO service_role;
ALTER TABLE public.activity_participants ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Super admins manage participants"
  ON public.activity_participants FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'super_admin'));

CREATE POLICY "Org admins view their participants"
  ON public.activity_participants FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.assessment_activities a
    WHERE a.id = activity_id
      AND a.organization_id IS NOT NULL
      AND public.is_org_admin(auth.uid(), a.organization_id)
  ));

-- 3. assessment_attempts.activity_id
ALTER TABLE public.assessment_attempts
  ADD COLUMN activity_id uuid references public.assessment_activities(id) on delete set null;
CREATE INDEX assessment_attempts_activity_email_idx
  ON public.assessment_attempts(activity_id, lower(respondent_email));

-- 4. Backfill: create Test 1 activity per (organization_id, version_id) and reassign attempts
DO $$
DECLARE
  r record;
  scope_count int;
  act_name text;
  ver_label text;
  new_id uuid;
BEGIN
  FOR r IN
    SELECT DISTINCT organization_id, version_id
    FROM public.assessment_attempts
  LOOP
    SELECT count(DISTINCT version_id) INTO scope_count
    FROM public.assessment_attempts
    WHERE organization_id IS NOT DISTINCT FROM r.organization_id;

    IF scope_count > 1 THEN
      SELECT version INTO ver_label FROM public.assessment_versions WHERE id = r.version_id;
      act_name := 'Test 1 (' || coalesce(ver_label,'v?') || ')';
    ELSE
      act_name := 'Test 1';
    END IF;

    INSERT INTO public.assessment_activities (name, organization_id, version_id, status)
    VALUES (act_name, r.organization_id, r.version_id, 'active')
    RETURNING id INTO new_id;

    UPDATE public.assessment_attempts
    SET activity_id = new_id
    WHERE organization_id IS NOT DISTINCT FROM r.organization_id
      AND version_id = r.version_id
      AND activity_id IS NULL;
  END LOOP;
END $$;
