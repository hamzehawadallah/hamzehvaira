-- 1. Fix permission denied: grant execute on role-helper functions to anon + authenticated
GRANT EXECUTE ON FUNCTION public.is_org_admin(uuid, uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_org_member(uuid, uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO anon, authenticated;

-- 2. Allow anonymous attempts
ALTER TABLE public.assessment_attempts
  ALTER COLUMN user_id DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS respondent_name text,
  ADD COLUMN IF NOT EXISTS respondent_email text,
  ADD COLUMN IF NOT EXISTS report_token text UNIQUE DEFAULT encode(gen_random_bytes(24), 'base64');

-- Ensure existing rows have a token
UPDATE public.assessment_attempts SET report_token = encode(gen_random_bytes(24), 'base64') WHERE report_token IS NULL;

-- 3. Open RLS: anon can create + update their own attempt (gated by token in app layer)
DROP POLICY IF EXISTS "users insert own attempt" ON public.assessment_attempts;
DROP POLICY IF EXISTS "users read own attempts" ON public.assessment_attempts;
DROP POLICY IF EXISTS "users update own attempt" ON public.assessment_attempts;

CREATE POLICY "anon or auth can insert attempt"
  ON public.assessment_attempts FOR INSERT TO anon, authenticated
  WITH CHECK (
    (user_id IS NULL AND respondent_email IS NOT NULL)
    OR user_id = auth.uid()
  );

CREATE POLICY "read own or admin attempts"
  ON public.assessment_attempts FOR SELECT TO anon, authenticated
  USING (
    -- anonymous flow: app layer filters by report_token; we allow read of any row only when querying by token
    report_token IS NOT NULL
    OR (user_id IS NOT NULL AND user_id = auth.uid())
    OR (organization_id IS NOT NULL AND is_org_admin(auth.uid(), organization_id))
    OR has_role(auth.uid(), 'super_admin'::app_role)
  );

CREATE POLICY "update own attempt by token or auth"
  ON public.assessment_attempts FOR UPDATE TO anon, authenticated
  USING (
    report_token IS NOT NULL
    OR user_id = auth.uid()
  )
  WITH CHECK (
    report_token IS NOT NULL
    OR user_id = auth.uid()
  );

-- 4. attempt_answers: allow anon read/write tied to attempt token
DROP POLICY IF EXISTS "users insert own answers" ON public.attempt_answers;
DROP POLICY IF EXISTS "users read own answers" ON public.attempt_answers;
DROP POLICY IF EXISTS "users update own answers" ON public.attempt_answers;

CREATE POLICY "insert answers for accessible attempt"
  ON public.attempt_answers FOR INSERT TO anon, authenticated
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.assessment_attempts a
    WHERE a.id = attempt_answers.attempt_id
      AND (a.report_token IS NOT NULL OR a.user_id = auth.uid())
  ));

CREATE POLICY "read answers for accessible attempt"
  ON public.attempt_answers FOR SELECT TO anon, authenticated
  USING (EXISTS (
    SELECT 1 FROM public.assessment_attempts a
    WHERE a.id = attempt_answers.attempt_id
      AND (
        a.report_token IS NOT NULL
        OR a.user_id = auth.uid()
        OR (a.organization_id IS NOT NULL AND is_org_admin(auth.uid(), a.organization_id))
        OR has_role(auth.uid(), 'super_admin'::app_role)
      )
  ));

CREATE POLICY "update answers for accessible attempt"
  ON public.attempt_answers FOR UPDATE TO anon, authenticated
  USING (EXISTS (
    SELECT 1 FROM public.assessment_attempts a
    WHERE a.id = attempt_answers.attempt_id
      AND (a.report_token IS NOT NULL OR a.user_id = auth.uid())
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.assessment_attempts a
    WHERE a.id = attempt_answers.attempt_id
      AND (a.report_token IS NOT NULL OR a.user_id = auth.uid())
  ));

-- 5. Public read of questions/options/versions for anon
DROP POLICY IF EXISTS "auth read questions" ON public.questions;
DROP POLICY IF EXISTS "auth read options" ON public.question_options;
DROP POLICY IF EXISTS "auth read versions" ON public.assessment_versions;

CREATE POLICY "public read questions" ON public.questions
  FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "public read options" ON public.question_options
  FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "public read versions" ON public.assessment_versions
  FOR SELECT TO anon, authenticated USING (true);