import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

export const DIMENSIONS = ["digital", "behavioural", "functional", "creative"] as const;
const dimensionSchema = z.enum(DIMENSIONS);

export const listDimensionIntros = createServerFn({ method: "GET" }).handler(async () => {
  const { data, error } = await supabaseAdmin
    .from("dimension_intros")
    .select("id, dimension, eyebrow, title, body, enabled")
    .order("dimension");
  if (error) throw new Error(error.message);
  return { intros: data ?? [] };
});

export const upsertDimensionIntro = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({
      dimension: dimensionSchema,
      eyebrow: z.string().max(120).nullable(),
      title: z.string().min(1).max(200),
      body: z.string().max(4000).nullable(),
      enabled: z.boolean(),
    }).parse(input)
  )
  .handler(async ({ data, context }) => {
    const { data: isAdmin } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "super_admin",
    });
    if (!isAdmin) throw new Error("Forbidden: super admin only");
    const { error } = await supabaseAdmin
      .from("dimension_intros")
      .upsert(
        {
          dimension: data.dimension,
          eyebrow: data.eyebrow,
          title: data.title,
          body: data.body,
          enabled: data.enabled,
        },
        { onConflict: "dimension" }
      );
    if (error) throw new Error(error.message);
    return { ok: true };
  });
