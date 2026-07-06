CREATE TABLE IF NOT EXISTS public.email_templates (
  key text PRIMARY KEY,
  name text NOT NULL,
  description text,
  subject text NOT NULL,
  body_html text NOT NULL,
  body_text text,
  variables text[] NOT NULL DEFAULT '{}',
  enabled boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid
);

ALTER TABLE public.email_templates ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Super admins read templates"
  ON public.email_templates FOR SELECT TO authenticated
  USING (has_role(auth.uid(), 'super_admin'::app_role));

CREATE POLICY "Super admins write templates"
  ON public.email_templates FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'super_admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'super_admin'::app_role));

CREATE TRIGGER email_templates_set_updated_at
  BEFORE UPDATE ON public.email_templates
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

INSERT INTO public.email_templates (key, name, description, subject, body_html, body_text, variables)
VALUES (
  'organization_invitation',
  'Organization invitation',
  'Sent to a participant when invited to an organization assessment.',
  'You''ve been invited to {{organization_name}}',
  '<p>Hello,</p><p>You have been invited to participate in the <strong>{{organization_name}}</strong> AI readiness assessment as <em>{{role}}</em>.</p><p><a href="{{invite_link}}">Start the assessment</a></p><p>Or paste this link in your browser:<br/>{{invite_link}}</p><p>— {{from_name}}</p>',
  'Hello,

You have been invited to participate in the {{organization_name}} AI readiness assessment as {{role}}.

Start the assessment: {{invite_link}}

— {{from_name}}',
  ARRAY['organization_name','role','invite_link','recipient_email','from_name']
)
ON CONFLICT (key) DO NOTHING;