import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { renderAndSendTemplate } from "./email-send.server";

export type EmailTemplate = {
  key: string;
  name: string;
  description: string | null;
  subject: string;
  body_html: string;
  body_text: string | null;
  variables: string[];
  enabled: boolean;
  updated_at: string;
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

export const listEmailTemplates = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<EmailTemplate[]> => {
    await assertSuperAdmin(context.userId);
    const { data, error } = await supabaseAdmin
      .from("email_templates")
      .select("*")
      .order("name");
    if (error) throw new Error(error.message);
    return (data ?? []) as EmailTemplate[];
  });

export const saveEmailTemplate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({
      key: z.string().min(1).max(64),
      subject: z.string().min(1).max(500),
      body_html: z.string().min(1).max(50000),
      body_text: z.string().max(50000).nullable(),
      enabled: z.boolean(),
    }).parse(input)
  )
  .handler(async ({ data, context }) => {
    await assertSuperAdmin(context.userId);
    const { error } = await supabaseAdmin
      .from("email_templates")
      .update({
        subject: data.subject,
        body_html: data.body_html,
        body_text: data.body_text,
        enabled: data.enabled,
        updated_by: context.userId,
      })
      .eq("key", data.key);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const previewEmailTemplate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({
      key: z.string().min(1).max(64),
      to: z.string().email(),
      sampleVars: z.record(z.string(), z.string()).default({}),
    }).parse(input)
  )
  .handler(async ({ data, context }) => {
    await assertSuperAdmin(context.userId);
    const r = await renderAndSendTemplate(data.key, data.to, data.sampleVars);
    if (!r.sent) throw new Error(r.reason ?? "Send failed");
    return { ok: true };
  });
