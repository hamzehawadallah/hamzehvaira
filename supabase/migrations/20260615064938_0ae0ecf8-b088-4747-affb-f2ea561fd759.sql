UPDATE public.email_templates SET body_html = $HTML$<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<meta name="color-scheme" content="light only" />
<meta name="supported-color-schemes" content="light only" />
<title>Your report</title>
</head>
<body style="margin:0;padding:0;background-color:#f4f3ef;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1a1a1a;"><div style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;color:#f4f3ef;opacity:0;">Your personal Vaira AI readiness diagnostic is ready to view.</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#f4f3ef;padding:40px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;width:100%;background-color:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(15,23,42,0.06);">
          <tr>
            <td bgcolor="#0f172a" style="background-color:#0f172a;background-image:linear-gradient(135deg,#0f172a 0%,#1e293b 50%,#334155 100%);padding:48px 48px 40px 48px;text-align:left;color:#ffffff;">
              <img src="{{logo_dark_url}}" alt="Vaira" width="140" style="display:block;margin-bottom:28px;max-width:140px;height:auto;border:0;outline:none;text-decoration:none;" />
              <div style="display:inline-block;padding:6px 14px;border-radius:999px;background-color:#1e293b;border:1px solid #475569;color:#e2e8f0;font-size:11px;font-weight:600;letter-spacing:0.14em;text-transform:uppercase;mso-line-height-rule:exactly;line-height:14px;">
                Individual Diagnostic
              </div>
              <h1 style="margin:24px 0 0 0;font-size:30px;line-height:1.2;font-weight:600;color:#ffffff;letter-spacing:-0.02em;">
                Your report is ready,<br/>
                <span style="color:#f1f5f9;">{{respondent_name}}.</span>
              </h1>
            </td>
          </tr>

          <tr>
            <td style="padding:40px 48px 8px 48px;">
              <p style="margin:0 0 20px 0;font-size:16px;line-height:1.6;color:#334155;">
                Thank you for completing the <strong style="color:#0f172a;">{{organization_name}}</strong> AI readiness assessment.
              </p>
              <p style="margin:0 0 20px 0;font-size:16px;line-height:1.6;color:#334155;">
                Your personal diagnostic has been calibrated against your role and function. It is confidential to you and accessible only with the secure link below.
              </p>
              <p style="margin:0 0 32px 0;font-size:16px;line-height:1.6;color:#334155;">
                Posture: <strong style="color:#0f172a;">{{matrix_cell}}</strong> &middot; Maturity level: <strong style="color:#0f172a;">{{maturity_level}}</strong>
              </p>

              <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 32px 0;">
                <tr>
                  <td bgcolor="#0f172a" style="border-radius:10px;background-color:#0f172a;background-image:linear-gradient(135deg,#0f172a,#1e293b);">
                    <a href="{{report_link}}" style="display:inline-block;padding:16px 32px;font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;letter-spacing:0.01em;border-radius:10px;">
                      View your report &nbsp;&rarr;
                    </a>
                  </td>
                </tr>
              </table>

              <div style="height:1px;background-color:#e2e8f0;margin:8px 0 24px 0;font-size:0;line-height:0;">&nbsp;</div>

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
                &mdash; {{from_name}}
              </p>
              <p style="margin:0;font-size:12px;color:#94a3b8;line-height:1.5;">
                This report was prepared for {{recipient_email}}. Keep the link private &mdash; anyone holding it can view your results.
              </p>
            </td>
          </tr>
        </table>

        <p style="margin:24px 0 0 0;font-size:11px;color:#94a3b8;letter-spacing:0.05em;">
          {{organization_name}} &middot; AI Readiness Assessment
        </p>
      </td>
    </tr>
  </table>
</body>
</html>$HTML$
WHERE key = 'assessment_result';