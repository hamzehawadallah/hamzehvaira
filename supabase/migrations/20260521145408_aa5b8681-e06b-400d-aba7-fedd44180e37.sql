INSERT INTO public.email_templates (key, name, description, subject, body_html, body_text, variables, enabled)
VALUES (
  'assessment_result',
  'Assessment result',
  'Sent to a participant when they finish the assessment, with a private link to their individual report.',
  'Your AI readiness report is ready, {{respondent_name}}',
  $HTML$<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Your report</title>
</head>
<body style="margin:0;padding:0;background-color:#f4f3ef;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1a1a1a;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#f4f3ef;padding:40px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;width:100%;background-color:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(15,23,42,0.06);">
          <tr>
            <td style="background:linear-gradient(135deg,#0f172a 0%,#1e293b 50%,#334155 100%);padding:48px 48px 40px 48px;text-align:left;">
              <div style="display:inline-block;padding:6px 14px;border-radius:999px;background-color:rgba(255,255,255,0.08);border:1px solid rgba(255,255,255,0.14);color:#e2e8f0;font-size:11px;font-weight:600;letter-spacing:0.14em;text-transform:uppercase;">
                Individual Diagnostic
              </div>
              <h1 style="margin:24px 0 0 0;font-size:32px;line-height:1.15;font-weight:600;color:#ffffff;letter-spacing:-0.02em;">
                Your report is ready,<br/>
                <span style="background:linear-gradient(90deg,#fafafa,#cbd5e1);-webkit-background-clip:text;-webkit-text-fill-color:transparent;background-clip:text;">{{respondent_name}}.</span>
              </h1>
            </td>
          </tr>

          <tr>
            <td style="padding:40px 48px 8px 48px;">
              <p style="margin:0 0 20px 0;font-size:16px;line-height:1.6;color:#334155;">
                Thank you for completing the <strong style="color:#0f172a;">{{organization_name}}</strong> AI readiness assessment.
              </p>
              <p style="margin:0 0 20px 0;font-size:16px;line-height:1.6;color:#334155;">
                Your personal diagnostic has been calibrated against your role, function and sector. It is confidential to you and accessible only with the secure link below.
              </p>
              <p style="margin:0 0 32px 0;font-size:16px;line-height:1.6;color:#334155;">
                Posture: <strong style="color:#0f172a;">{{matrix_cell}}</strong> · Maturity level: <strong style="color:#0f172a;">{{maturity_level}}</strong>
              </p>

              <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 32px 0;">
                <tr>
                  <td style="border-radius:10px;background:linear-gradient(135deg,#0f172a,#1e293b);">
                    <a href="{{report_link}}" style="display:inline-block;padding:16px 32px;font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;letter-spacing:0.01em;border-radius:10px;">
                      View your report  →
                    </a>
                  </td>
                </tr>
              </table>

              <div style="height:1px;background-color:#e2e8f0;margin:8px 0 24px 0;"></div>

              <p style="margin:0 0 8px 0;font-size:12px;font-weight:600;letter-spacing:0.1em;text-transform:uppercase;color:#64748b;">
                Or paste this link in your browser
              </p>
              <p style="margin:0 0 8px 0;font-size:13px;line-height:1.5;color:#475569;word-break:break-all;">
                <a href="{{report_link}}" style="color:#475569;text-decoration:underline;">{{report_link}}</a>
              </p>
            </td>
          </tr>

          <tr>
            <td style="padding:32px 48px 40px 48px;border-top:1px solid #f1f5f9;">
              <p style="margin:0 0 4px 0;font-size:14px;color:#0f172a;font-weight:600;">
                — {{from_name}}
              </p>
              <p style="margin:0;font-size:12px;color:#94a3b8;line-height:1.5;">
                This report was prepared for {{recipient_email}}. Keep the link private — anyone holding it can view your results.
              </p>
            </td>
          </tr>
        </table>

        <p style="margin:24px 0 0 0;font-size:11px;color:#94a3b8;letter-spacing:0.05em;">
          {{organization_name}} · AI Readiness Assessment
        </p>
      </td>
    </tr>
  </table>
</body>
</html>$HTML$,
  $TXT$Your AI readiness report is ready, {{respondent_name}}.

Thank you for completing the {{organization_name}} AI readiness assessment.

Posture: {{matrix_cell}}
Maturity level: {{maturity_level}}

View your private report:
{{report_link}}

Keep this link confidential.

— {{from_name}}
{{organization_name}} · AI Readiness Assessment$TXT$,
  ARRAY['respondent_name','organization_name','matrix_cell','maturity_level','report_link','recipient_email','from_name'],
  true
)
ON CONFLICT (key) DO NOTHING;