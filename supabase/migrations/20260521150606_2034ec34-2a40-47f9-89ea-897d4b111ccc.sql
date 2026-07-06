
UPDATE email_templates
SET body_html = replace(
  replace(
    body_html,
    '<body style="margin:0;padding:0;background-color:#f4f3ef;font-family:-apple-system,BlinkMacSystemFont,''Segoe UI'',Roboto,Helvetica,Arial,sans-serif;color:#1a1a1a;">',
    '<body style="margin:0;padding:0;background-color:#f4f3ef;font-family:-apple-system,BlinkMacSystemFont,''Segoe UI'',Roboto,Helvetica,Arial,sans-serif;color:#1a1a1a;"><div style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;color:#f4f3ef;opacity:0;">Your personal Vaira AI readiness diagnostic is ready to view.</div>'
  ),
  'width="120" style="display:block;margin-bottom:20px;max-width:120px;height:auto;"',
  'width="160" style="display:block;margin-bottom:28px;max-width:160px;height:auto;"'
)
WHERE key = 'assessment_result';

UPDATE email_templates
SET body_html = replace(
  replace(
    body_html,
    '<body style="margin:0;padding:0;background-color:#f4f3ef;font-family:-apple-system,BlinkMacSystemFont,''Segoe UI'',Roboto,Helvetica,Arial,sans-serif;color:#1a1a1a;">',
    '<body style="margin:0;padding:0;background-color:#f4f3ef;font-family:-apple-system,BlinkMacSystemFont,''Segoe UI'',Roboto,Helvetica,Arial,sans-serif;color:#1a1a1a;"><div style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;color:#f4f3ef;opacity:0;">You have been invited to a private Vaira AI readiness assessment.</div>'
  ),
  'width="120" style="display:block;margin-bottom:20px;max-width:120px;height:auto;"',
  'width="160" style="display:block;margin-bottom:28px;max-width:160px;height:auto;"'
)
WHERE key = 'organization_invitation';
