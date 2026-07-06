
-- assessment_attempts: drop token-bypass policies, replace with strict ones
DROP POLICY IF EXISTS "anon or auth can insert attempt" ON public.assessment_attempts;
DROP POLICY IF EXISTS "read own or admin attempts" ON public.assessment_attempts;
DROP POLICY IF EXISTS "update own attempt by token or auth" ON public.assessment_attempts;

CREATE POLICY "insert own attempt"
  ON public.assessment_attempts FOR INSERT
  TO authenticated
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "read own or admin attempts"
  ON public.assessment_attempts FOR SELECT
  TO authenticated
  USING (
    (user_id IS NOT NULL AND user_id = auth.uid())
    OR (organization_id IS NOT NULL AND public.is_org_admin(auth.uid(), organization_id))
    OR public.has_role(auth.uid(), 'super_admin'::public.app_role)
  );

CREATE POLICY "update own attempt"
  ON public.assessment_attempts FOR UPDATE
  TO authenticated
  USING (user_id IS NOT NULL AND user_id = auth.uid())
  WITH CHECK (user_id IS NOT NULL AND user_id = auth.uid());

-- attempt_answers: same hardening
DROP POLICY IF EXISTS "insert answers for accessible attempt" ON public.attempt_answers;
DROP POLICY IF EXISTS "read answers for accessible attempt" ON public.attempt_answers;
DROP POLICY IF EXISTS "update answers for accessible attempt" ON public.attempt_answers;

CREATE POLICY "insert answers for own attempt"
  ON public.attempt_answers FOR INSERT
  TO authenticated
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.assessment_attempts a
    WHERE a.id = attempt_answers.attempt_id
      AND a.user_id IS NOT NULL
      AND a.user_id = auth.uid()
  ));

CREATE POLICY "read answers for accessible attempt"
  ON public.attempt_answers FOR SELECT
  TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.assessment_attempts a
    WHERE a.id = attempt_answers.attempt_id
      AND (
        (a.user_id IS NOT NULL AND a.user_id = auth.uid())
        OR (a.organization_id IS NOT NULL AND public.is_org_admin(auth.uid(), a.organization_id))
        OR public.has_role(auth.uid(), 'super_admin'::public.app_role)
      )
  ));

CREATE POLICY "update answers for own attempt"
  ON public.attempt_answers FOR UPDATE
  TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.assessment_attempts a
    WHERE a.id = attempt_answers.attempt_id
      AND a.user_id IS NOT NULL
      AND a.user_id = auth.uid()
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.assessment_attempts a
    WHERE a.id = attempt_answers.attempt_id
      AND a.user_id IS NOT NULL
      AND a.user_id = auth.uid()
  ));

-- Delete answers for own attempt (was missing entirely)
CREATE POLICY "delete answers for own attempt"
  ON public.attempt_answers FOR DELETE
  TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.assessment_attempts a
    WHERE a.id = attempt_answers.attempt_id
      AND a.user_id IS NOT NULL
      AND a.user_id = auth.uid()
  ));

-- organization_invitations: drop fully-public read
DROP POLICY IF EXISTS "public read by token" ON public.organization_invitations;

-- email-assets bucket: restrict writes to super_admin only
DROP POLICY IF EXISTS "Authenticated users can upload email assets" ON storage.objects;

CREATE POLICY "Super admins can upload email assets"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'email-assets'
    AND public.has_role(auth.uid(), 'super_admin'::public.app_role)
  );

CREATE POLICY "Super admins can update email assets"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'email-assets'
    AND public.has_role(auth.uid(), 'super_admin'::public.app_role)
  )
  WITH CHECK (
    bucket_id = 'email-assets'
    AND public.has_role(auth.uid(), 'super_admin'::public.app_role)
  );

CREATE POLICY "Super admins can delete email assets"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'email-assets'
    AND public.has_role(auth.uid(), 'super_admin'::public.app_role)
  );
