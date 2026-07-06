-- Create a public bucket for email assets
INSERT INTO storage.buckets (id, name, public)
VALUES ('email-assets', 'email-assets', true)
ON CONFLICT (id) DO NOTHING;

-- Public read policy for email assets
CREATE POLICY "Email assets are public"
ON storage.objects
FOR SELECT
USING (bucket_id = 'email-assets');

-- Allow authenticated uploads
CREATE POLICY "Authenticated users can upload email assets"
ON storage.objects
FOR INSERT
WITH CHECK (bucket_id = 'email-assets' AND auth.role() = 'authenticated');

-- Update organization_invitation template placeholder (logo will be inserted after upload)
-- We update the templates to include a logo placeholder that will be replaced with the real URL
UPDATE public.email_templates
SET body_html = REPLACE(body_html,
  '<div style="display:inline-block;padding:6px 14px;border-radius:999px;',
  '<img src="{{logo_url}}" alt="Vaira" width="120" style="display:block;margin-bottom:20px;" /><div style="display:inline-block;padding:6px 14px;border-radius:999px;'
)
WHERE key IN ('organization_invitation', 'assessment_result');

UPDATE public.email_templates
SET body_html = REPLACE(body_html,
  '<img src="{{logo_url}}" alt="Vaira" width="120" style="display:block;margin-bottom:20px;" />',
  '<img src="{{logo_url}}" alt="Vaira" width="120" style="display:block;margin-bottom:20px;max-width:120px;height:auto;" />'
)
WHERE key IN ('organization_invitation', 'assessment_result');

-- Add logo_url to variables for both templates
UPDATE public.email_templates
SET variables = array_append(variables, 'logo_url')
WHERE key IN ('organization_invitation', 'assessment_result')
  AND NOT ('logo_url' = ANY(variables));
