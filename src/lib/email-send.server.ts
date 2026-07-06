import { supabaseAdmin } from "@/integrations/supabase/client.server";

export type RenderedEmail = { subject: string; html: string; text: string };

export function renderTemplate(tpl: string, vars: Record<string, string>): string {
  return tpl.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_m, k) => vars[k] ?? "");
}

async function getGraphToken(tenantId: string, clientId: string, clientSecret: string) {
  const res = await fetch(`https://login.microsoftonline.com/${tenantId}/oauth2/v2.0/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      scope: "https://graph.microsoft.com/.default",
      grant_type: "client_credentials",
    }),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(`Microsoft token error [${res.status}]: ${JSON.stringify(json)}`);
  return json.access_token as string;
}

export type GraphSendInput = {
  to: string;
  subject: string;
  html?: string;
  text?: string;
};

export async function sendGraphEmail(input: GraphSendInput): Promise<void> {
  const { data: cfg } = await supabaseAdmin
    .from("email_settings")
    .select("*")
    .eq("id", 1)
    .maybeSingle();
  if (!cfg?.enabled) throw new Error("Email is disabled in settings.");
  if (!cfg.tenant_id || !cfg.client_id || !cfg.from_address) {
    throw new Error("Email settings are incomplete.");
  }
  const secret = process.env.MS_GRAPH_CLIENT_SECRET;
  if (!secret) throw new Error("MS_GRAPH_CLIENT_SECRET is not configured.");

  const token = await getGraphToken(cfg.tenant_id, cfg.client_id, secret);
  const contentType = input.html ? "HTML" : "Text";
  const content = input.html ?? input.text ?? "";

  const res = await fetch(
    `https://graph.microsoft.com/v1.0/users/${encodeURIComponent(cfg.from_address)}/sendMail`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        message: {
          subject: input.subject,
          body: { contentType, content },
          from: { emailAddress: { address: cfg.from_address, name: cfg.from_name ?? undefined } },
          toRecipients: [{ emailAddress: { address: input.to } }],
        },
        saveToSentItems: false,
      }),
    }
  );
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Microsoft Graph sendMail failed [${res.status}]: ${body}`);
  }
}

export async function getFromName(): Promise<string> {
  const { data } = await supabaseAdmin
    .from("email_settings")
    .select("from_name")
    .eq("id", 1)
    .maybeSingle();
  return data?.from_name ?? "The team";
}

export async function renderAndSendTemplate(
  templateKey: string,
  to: string,
  vars: Record<string, string>
): Promise<{ sent: boolean; reason?: string }> {
  const { data: tpl } = await supabaseAdmin
    .from("email_templates")
    .select("*")
    .eq("key", templateKey)
    .maybeSingle();
  if (!tpl) return { sent: false, reason: `Template "${templateKey}" not found` };
  if (!tpl.enabled) return { sent: false, reason: "Template disabled" };

  const fromName = await getFromName();
  const logoLightUrl = "https://kdxnsewmczhddzwmjyef.supabase.co/storage/v1/object/public/email-assets/vaira-logo.png";
  const logoDarkUrl = "https://vaira2.vcl.solutions/assets/vaira-logo-white-CUqpcf2j.png";
  const merged = {
    logo_url: logoLightUrl,
    logo_light_url: logoLightUrl,
    logo_dark_url: logoDarkUrl,
    from_name: fromName,
    recipient_email: to,
    ...vars,
  };

  await sendGraphEmail({
    to,
    subject: renderTemplate(tpl.subject, merged),
    html: renderTemplate(tpl.body_html, merged),
    text: tpl.body_text ? renderTemplate(tpl.body_text, merged) : undefined,
  });
  return { sent: true };
}
