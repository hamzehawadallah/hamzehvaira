UPDATE public.email_templates SET body_html = $HTML$<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<meta name="color-scheme" content="light dark" />
<meta name="supported-color-schemes" content="light dark" />
<title>Your invitation</title>
<style>
  .logo-light { display: block !important; max-height: none !important; }
  .logo-dark { display: none; max-height: 0; overflow: hidden; mso-hide: all; }
  @media (prefers-color-scheme: dark) {
    .logo-light { display: none !important; max-height: 0 !important; overflow: hidden !important; }
    .logo-dark { display: block !important; max-height: none !important; }
    .card-bg { background-color: #0f172a !important; }
    .body-bg { background-color: #0b1220 !important; }
    .text-body { color: #cbd5e1 !important; }
    .text-strong { color: #ffffff !important; }
    .text-muted { color: #94a3b8 !important; }
    .divider { background-color: #1e293b !important; }
  }
  [data-ogsc] .logo-light { display: none !important; max-height: 0 !important; overflow: hidden !important; }
  [data-ogsc] .logo-dark { display: block !important; max-height: none !important; }
  [data-ogsc] .card-bg { background-color: #0f172a !important; }
  [data-ogsc] .body-bg { background-color: #0b1220 !important; }
  [data-ogsc] .text-body { color: #cbd5e1 !important; }
  [data-ogsc] .text-strong { color: #ffffff !important; }
  [data-ogsc] .text-muted { color: #94a3b8 !important; }
  [data-ogsc] .divider { background-color: #1e293b !important; }
</style>
</head>
<body class="body-bg" style="margin:0;padding:0;background-color:#f4f3ef;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1a1a1a;">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;color:#f4f3ef;opacity:0;">You have been invited to a private Vaira AI readiness assessment.</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="body-bg" style="background-color:#f4f3ef;padding:40px 16px;">
    <tr><td align="center">
      <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" class="card-bg" style="max-width:600px;width:100%;background-color:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(15,23,42,0.06);">
        <tr>
          <td bgcolor="#0f172a" style="background-color:#0f172a;background-image:linear-gradient(135deg,#0f172a 0%,#1e293b 50%,#334155 100%);padding:48px 48px 40px 48px;text-align:left;color:#ffffff;">
            <!--[if mso]>
            <img src="{{logo_dark_url}}" alt="Vaira" width="140" style="display:block;margin-bottom:28px;border:0;outline:none;text-decoration:none;" />
            <![endif]-->
            <!--[if !mso]><!-->
            <img src="{{logo_dark_url}}" alt="Vaira" width="140" class="logo-light" style="display:block;margin-bottom:28px;max-width:140px;height:auto;border:0;outline:none;text-decoration:none;" />
            <img src="{{logo_light_url}}" alt="Vaira" width="140" class="logo-dark" style="display:none;max-height:0;overflow:hidden;max-width:140px;height:auto;border:0;outline:none;text-decoration:none;" />
            <!--<![endif]-->
            <div style="display:inline-block;padding:6px 14px;border-radius:999px;background-color:#1e293b;border:1px solid #475569;color:#e2e8f0;font-size:11px;font-weight:600;letter-spacing:0.14em;text-transform:uppercase;mso-line-height-rule:exactly;line-height:14px;">Private Invitation</div>
            <h1 style="margin:24px 0 0 0;font-size:30px;line-height:1.2;font-weight:600;color:#ffffff;letter-spacing:-0.02em;">You're invited to participate in<br/><span style="color:#f1f5f9;">{{organization_name}}</span></h1>
          </td>
        </tr>
        <tr><td style="padding:40px 48px 8px 48px;">
          <p class="text-body" style="margin:0 0 20px 0;font-size:16px;line-height:1.6;color:#334155;">Hello,</p>
          <p class="text-body" style="margin:0 0 20px 0;font-size:16px;line-height:1.6;color:#334155;">You have been invited to take part in the <strong class="text-strong" style="color:#0f172a;">{{organization_name}}</strong> AI readiness assessment as <em class="text-strong" style="color:#0f172a;font-style:normal;font-weight:500;">{{role}}</em>.</p>
          <p class="text-body" style="margin:0 0 32px 0;font-size:16px;line-height:1.6;color:#334155;">The assessment takes only a few minutes and your responses help shape your organization's AI strategy.</p>
          <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 32px 0;"><tr><td bgcolor="#0f172a" style="border-radius:10px;background-color:#0f172a;background-image:linear-gradient(135deg,#0f172a,#1e293b);"><a href="{{invite_link}}" style="display:inline-block;padding:16px 32px;font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;letter-spacing:0.01em;border-radius:10px;">Begin the assessment &nbsp;&rarr;</a></td></tr></table>
          <div class="divider" style="height:1px;background-color:#e2e8f0;margin:8px 0 24px 0;font-size:0;line-height:0;">&nbsp;</div>
          <p class="text-muted" style="margin:0 0 8px 0;font-size:12px;font-weight:600;letter-spacing:0.1em;text-transform:uppercase;color:#64748b;">Or paste this link in your browser</p>
          <p style="margin:0 0 8px 0;font-size:13px;line-height:1.5;color:#475569;word-break:break-all;"><a href="{{invite_link}}" class="text-body" style="color:#475569;text-decoration:underline;">{{invite_link}}</a></p>
        </td></tr>
        <tr><td style="padding:32px 48px 40px 48px;border-top:1px solid #f1f5f9;">
          <p class="text-strong" style="margin:0 0 4px 0;font-size:14px;color:#0f172a;font-weight:600;">&mdash; {{from_name}}</p>
          <p class="text-muted" style="margin:0;font-size:12px;color:#94a3b8;line-height:1.5;">This invitation was sent to {{recipient_email}}. If you weren't expecting it, you can safely ignore this email.</p>
        </td></tr>
      </table>
      <p class="text-muted" style="margin:24px 0 0 0;font-size:11px;color:#94a3b8;letter-spacing:0.05em;">{{organization_name}} &middot; AI Readiness Assessment</p>
    </td></tr>
  </table>
</body>
</html>$HTML$
WHERE key = 'organization_invitation';

UPDATE public.email_templates SET body_html = $HTML$<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<meta name="color-scheme" content="light dark" />
<meta name="supported-color-schemes" content="light dark" />
<title>Your report</title>
<style>
  .logo-light { display: block !important; max-height: none !important; }
  .logo-dark { display: none; max-height: 0; overflow: hidden; mso-hide: all; }
  @media (prefers-color-scheme: dark) {
    .logo-light { display: none !important; max-height: 0 !important; overflow: hidden !important; }
    .logo-dark { display: block !important; max-height: none !important; }
    .card-bg { background-color: #0f172a !important; }
    .body-bg { background-color: #0b1220 !important; }
    .text-body { color: #cbd5e1 !important; }
    .text-strong { color: #ffffff !important; }
    .text-muted { color: #94a3b8 !important; }
    .divider { background-color: #1e293b !important; }
  }
  [data-ogsc] .logo-light { display: none !important; max-height: 0 !important; overflow: hidden !important; }
  [data-ogsc] .logo-dark { display: block !important; max-height: none !important; }
  [data-ogsc] .card-bg { background-color: #0f172a !important; }
  [data-ogsc] .body-bg { background-color: #0b1220 !important; }
  [data-ogsc] .text-body { color: #cbd5e1 !important; }
  [data-ogsc] .text-strong { color: #ffffff !important; }
  [data-ogsc] .text-muted { color: #94a3b8 !important; }
  [data-ogsc] .divider { background-color: #1e293b !important; }
</style>
</head>
<body class="body-bg" style="margin:0;padding:0;background-color:#f4f3ef;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1a1a1a;">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;color:#f4f3ef;opacity:0;">Your personal Vaira AI readiness diagnostic is ready to view.</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="body-bg" style="background-color:#f4f3ef;padding:40px 16px;">
    <tr><td align="center">
      <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" class="card-bg" style="max-width:600px;width:100%;background-color:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(15,23,42,0.06);">
        <tr>
          <td bgcolor="#0f172a" style="background-color:#0f172a;background-image:linear-gradient(135deg,#0f172a 0%,#1e293b 50%,#334155 100%);padding:48px 48px 40px 48px;text-align:left;color:#ffffff;">
            <!--[if mso]>
            <img src="{{logo_dark_url}}" alt="Vaira" width="140" style="display:block;margin-bottom:28px;border:0;outline:none;text-decoration:none;" />
            <![endif]-->
            <!--[if !mso]><!-->
            <img src="{{logo_dark_url}}" alt="Vaira" width="140" class="logo-light" style="display:block;margin-bottom:28px;max-width:140px;height:auto;border:0;outline:none;text-decoration:none;" />
            <img src="{{logo_light_url}}" alt="Vaira" width="140" class="logo-dark" style="display:none;max-height:0;overflow:hidden;max-width:140px;height:auto;border:0;outline:none;text-decoration:none;" />
            <!--<![endif]-->
            <div style="display:inline-block;padding:6px 14px;border-radius:999px;background-color:#1e293b;border:1px solid #475569;color:#e2e8f0;font-size:11px;font-weight:600;letter-spacing:0.14em;text-transform:uppercase;mso-line-height-rule:exactly;line-height:14px;">Individual Diagnostic</div>
            <h1 style="margin:24px 0 0 0;font-size:30px;line-height:1.2;font-weight:600;color:#ffffff;letter-spacing:-0.02em;">Your report is ready,<br/><span style="color:#f1f5f9;">{{respondent_name}}.</span></h1>
          </td>
        </tr>
        <tr><td style="padding:40px 48px 8px 48px;">
          <p class="text-body" style="margin:0 0 20px 0;font-size:16px;line-height:1.6;color:#334155;">Thank you for completing the <strong class="text-strong" style="color:#0f172a;">{{organization_name}}</strong> AI readiness assessment.</p>
          <p class="text-body" style="margin:0 0 20px 0;font-size:16px;line-height:1.6;color:#334155;">Your personal diagnostic has been calibrated against your role and function. It is confidential to you and accessible only with the secure link below.</p>
          <p class="text-body" style="margin:0 0 32px 0;font-size:16px;line-height:1.6;color:#334155;">Posture: <strong class="text-strong" style="color:#0f172a;">{{matrix_cell}}</strong> &middot; Maturity level: <strong class="text-strong" style="color:#0f172a;">{{maturity_level}}</strong></p>
          <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 32px 0;"><tr><td bgcolor="#0f172a" style="border-radius:10px;background-color:#0f172a;background-image:linear-gradient(135deg,#0f172a,#1e293b);"><a href="{{report_link}}" style="display:inline-block;padding:16px 32px;font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;letter-spacing:0.01em;border-radius:10px;">View your report &nbsp;&rarr;</a></td></tr></table>
          <div class="divider" style="height:1px;background-color:#e2e8f0;margin:8px 0 24px 0;font-size:0;line-height:0;">&nbsp;</div>
          <p class="text-muted" style="margin:0 0 8px 0;font-size:12px;font-weight:600;letter-spacing:0.1em;text-transform:uppercase;color:#64748b;">Or paste this link in your browser</p>
          <p style="margin:0 0 8px 0;font-size:13px;line-height:1.5;color:#475569;word-break:break-all;"><a href="{{report_link}}" class="text-body" style="color:#475569;text-decoration:underline;">{{report_link}}</a></p>
        </td></tr>
        <tr><td style="padding:32px 48px 40px 48px;border-top:1px solid #f1f5f9;">
          <p class="text-strong" style="margin:0 0 4px 0;font-size:14px;color:#0f172a;font-weight:600;">&mdash; {{from_name}}</p>
          <p class="text-muted" style="margin:0;font-size:12px;color:#94a3b8;line-height:1.5;">This report was prepared for {{recipient_email}}. Keep the link private &mdash; anyone holding it can view your results.</p>
        </td></tr>
      </table>
      <p class="text-muted" style="margin:24px 0 0 0;font-size:11px;color:#94a3b8;letter-spacing:0.05em;">{{organization_name}} &middot; AI Readiness Assessment</p>
    </td></tr>
  </table>
</body>
</html>$HTML$
WHERE key = 'assessment_result';