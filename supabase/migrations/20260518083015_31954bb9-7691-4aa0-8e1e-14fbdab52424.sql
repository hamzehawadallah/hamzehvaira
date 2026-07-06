
ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS version_id uuid REFERENCES public.assessment_versions(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS public.organization_invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  email text NOT NULL,
  role text NOT NULL DEFAULT 'respondent',
  token text NOT NULL UNIQUE DEFAULT encode(extensions.gen_random_bytes(24), 'base64'),
  status text NOT NULL DEFAULT 'pending',
  invited_by uuid,
  attempt_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  accepted_at timestamptz
);

CREATE INDEX IF NOT EXISTS idx_org_invites_org ON public.organization_invitations(organization_id);
CREATE INDEX IF NOT EXISTS idx_org_invites_email ON public.organization_invitations(email);

ALTER TABLE public.organization_invitations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "public read by token"
  ON public.organization_invitations FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY "admin manage org invites"
  ON public.organization_invitations FOR ALL
  TO authenticated
  USING (
    is_org_admin(auth.uid(), organization_id)
    OR has_role(auth.uid(), 'super_admin'::app_role)
  )
  WITH CHECK (
    is_org_admin(auth.uid(), organization_id)
    OR has_role(auth.uid(), 'super_admin'::app_role)
  );
