
UPDATE public.email_templates
SET
  subject = 'You''re invited to {{organization_name}}',
  body_html = $HTML$<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Your invitation</title>
</head>
<body style="margin:0;padding:0;background-color:#f4f3ef;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1a1a1a;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#f4f3ef;padding:40px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;width:100%;background-color:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(15,23,42,0.06);">
          <!-- Header -->
          <tr>
            <td style="background:linear-gradient(135deg,#0f172a 0%,#1e293b 50%,#334155 100%);padding:48px 48px 40px 48px;text-align:left;">
              <div style="display:inline-block;padding:6px 14px;border-radius:999px;background-color:rgba(255,255,255,0.08);border:1px solid rgba(255,255,255,0.14);color:#e2e8f0;font-size:11px;font-weight:600;letter-spacing:0.14em;text-transform:uppercase;">
                Private Invitation
              </div>
              <h1 style="margin:24px 0 0 0;font-size:32px;line-height:1.15;font-weight:600;color:#ffffff;letter-spacing:-0.02em;">
                You're invited to join<br/>
                <span style="background:linear-gradient(90deg,#fafafa,#cbd5e1);-webkit-background-clip:text;-webkit-text-fill-color:transparent;background-clip:text;">{{organization_name}}</span>
              </h1>
            </td>
          </tr>

          <!-- Body -->
          <tr>
            <td style="padding:40px 48px 8px 48px;">
              <p style="margin:0 0 20px 0;font-size:16px;line-height:1.6;color:#334155;">
                Hello,
              </p>
              <p style="margin:0 0 20px 0;font-size:16px;line-height:1.6;color:#334155;">
                You have been invited to take part in the <strong style="color:#0f172a;">{{organization_name}}</strong> AI readiness assessment as <em style="color:#0f172a;font-style:normal;font-weight:500;">{{role}}</em>.
              </p>
              <p style="margin:0 0 32px 0;font-size:16px;line-height:1.6;color:#334155;">
                The assessment takes only a few minutes and your responses help shape your organization's AI strategy.
              </p>

              <!-- CTA -->
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 32px 0;">
                <tr>
                  <td style="border-radius:10px;background:linear-gradient(135deg,#0f172a,#1e293b);">
                    <a href="{{invite_link}}" style="display:inline-block;padding:16px 32px;font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;letter-spacing:0.01em;border-radius:10px;">
                      Begin the assessment  →
                    </a>
                  </td>
                </tr>
              </table>

              <!-- Divider -->
              <div style="height:1px;background-color:#e2e8f0;margin:8px 0 24px 0;"></div>

              <p style="margin:0 0 8px 0;font-size:12px;font-weight:600;letter-spacing:0.1em;text-transform:uppercase;color:#64748b;">
                Or paste this link in your browser
              </p>
              <p style="margin:0 0 8px 0;font-size:13px;line-height:1.5;color:#475569;word-break:break-all;">
                <a href="{{invite_link}}" style="color:#475569;text-decoration:underline;">{{invite_link}}</a>
              </p>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding:32px 48px 40px 48px;border-top:1px solid #f1f5f9;">
              <p style="margin:0 0 4px 0;font-size:14px;color:#0f172a;font-weight:600;">
                — {{from_name}}
              </p>
              <p style="margin:0;font-size:12px;color:#94a3b8;line-height:1.5;">
                This invitation was sent to {{recipient_email}}. If you weren't expecting it, you can safely ignore this email.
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
  body_text = E'You''re invited to join {{organization_name}}\n\nHello,\n\nYou have been invited to take part in the {{organization_name}} AI readiness assessment as {{role}}.\n\nThe assessment takes only a few minutes and your responses help shape your organization''s AI strategy.\n\nBegin the assessment:\n{{invite_link}}\n\n— {{from_name}}\n\nThis invitation was sent to {{recipient_email}}. If you weren''t expecting it, you can safely ignore this email.'
WHERE key = 'organization_invitation';
