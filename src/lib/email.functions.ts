import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

export type EmailSettings = {
  provider: string;
  tenant_id: string | null;
  client_id: string | null;
  from_address: string | null;
  from_name: string | null;
  enabled: boolean;
  updated_at: string;
  has_client_secret: boolean;
};

async function assertSuperAdmin(userId: string) {
  const { data } = await supabaseAdmin
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "super_admin")
    .maybeSingle();
  if (!data) throw new Error("Super admin only");
}

export const getEmailSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<EmailSettings> => {
    await assertSuperAdmin(context.userId);
    const { data } = await supabaseAdmin
      .from("email_settings")
      .select("*")
      .eq("id", 1)
      .maybeSingle();
    return {
      provider: data?.provider ?? "microsoft_graph",
      tenant_id: data?.tenant_id ?? null,
      client_id: data?.client_id ?? null,
      from_address: data?.from_address ?? null,
      from_name: data?.from_name ?? null,
      enabled: !!data?.enabled,
      updated_at: data?.updated_at ?? new Date().toISOString(),
      has_client_secret: !!process.env.MS_GRAPH_CLIENT_SECRET,
    };
  });

export const saveEmailSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({
      tenant_id: z.string().trim().max(255).nullable(),
      client_id: z.string().trim().max(255).nullable(),
      from_address: z.string().trim().email().max(255).nullable(),
      from_name: z.string().trim().max(255).nullable(),
      enabled: z.boolean(),
    }).parse(input)
  )
  .handler(async ({ data, context }) => {
    await assertSuperAdmin(context.userId);
    const { error } = await supabaseAdmin
      .from("email_settings")
      .upsert({
        id: 1,
        provider: "microsoft_graph",
        tenant_id: data.tenant_id || null,
        client_id: data.client_id || null,
        from_address: data.from_address || null,
        from_name: data.from_name || null,
        enabled: data.enabled,
        updated_by: context.userId,
      });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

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

export const sendTestEmail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ to: z.string().trim().email().max(255) }).parse(input)
  )
  .handler(async ({ data, context }) => {
    await assertSuperAdmin(context.userId);
    const { data: cfg } = await supabaseAdmin
      .from("email_settings")
      .select("*")
      .eq("id", 1)
      .maybeSingle();
    if (!cfg?.enabled) throw new Error("Email is not enabled in settings.");
    if (!cfg.tenant_id || !cfg.client_id || !cfg.from_address) {
      throw new Error("Email settings are incomplete (tenant, client ID, and from address are required).");
    }
    const secret = process.env.MS_GRAPH_CLIENT_SECRET;
    if (!secret) throw new Error("MS_GRAPH_CLIENT_SECRET is not configured.");

    const token = await getGraphToken(cfg.tenant_id, cfg.client_id, secret);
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
            subject: "Test email from VCL AI Readiness Assessment",
            body: {
              contentType: "Text",
              content:
                "This is a test email confirming that your Microsoft 365 email configuration is working correctly.",
            },
            from: { emailAddress: { address: cfg.from_address, name: cfg.from_name ?? undefined } },
            toRecipients: [{ emailAddress: { address: data.to } }],
          },
          saveToSentItems: false,
        }),
      }
    );
    if (!res.ok) {
      const body = await res.text();
      throw new Error(`Microsoft Graph sendMail failed [${res.status}]: ${body}`);
    }
    return { ok: true };
  });
