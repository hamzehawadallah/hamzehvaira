import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type ReportFact = {
  id: string;
  title: string;
  body: string;
  reference: string | null;
  position: number;
  is_active: boolean;
  duration_seconds: number;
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

/** Public — returns active facts for the report-generating screen. */
export const listActiveFacts = createServerFn({ method: "GET" }).handler(
  async (): Promise<{ facts: ReportFact[] }> => {
    const { data, error } = await supabaseAdmin
      .from("report_facts")
      .select("id, title, body, reference, position, is_active, duration_seconds")
      .eq("is_active", true)
      .order("position", { ascending: true });
    if (error) throw new Error(error.message);
    return { facts: (data ?? []).map((f) => ({ ...f, duration_seconds: f.duration_seconds ?? 5 })) as ReportFact[] };
  }
);

/** Admin — returns every fact, active or not. */
export const listAllFacts = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<{ facts: ReportFact[] }> => {
    await assertSuperAdmin(context.userId);
    const { data, error } = await supabaseAdmin
      .from("report_facts")
      .select("id, title, body, reference, position, is_active, duration_seconds")
      .order("position", { ascending: true });
    if (error) throw new Error(error.message);
    return { facts: (data ?? []).map((f) => ({ ...f, duration_seconds: f.duration_seconds ?? 5 })) as ReportFact[] };
  });

export const createFact = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({
      title: z.string().min(1).max(200),
      body: z.string().min(1).max(2000),
      reference: z.string().max(500).nullable().optional(),
      duration_seconds: z.coerce.number().int().min(1).max(300).default(5),
    }).parse(input)
  )
  .handler(async ({ data, context }) => {
    await assertSuperAdmin(context.userId);
    const { data: last } = await supabaseAdmin
      .from("report_facts")
      .select("position")
      .order("position", { ascending: false })
      .limit(1);
    const nextPos = (last?.[0]?.position ?? 0) + 1;
    const { error } = await supabaseAdmin.from("report_facts").insert({
      title: data.title,
      body: data.body,
      reference: data.reference ?? null,
      position: nextPos,
      is_active: true,
      duration_seconds: data.duration_seconds,
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const updateFact = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({
      id: z.string().uuid(),
      title: z.string().min(1).max(200).optional(),
      body: z.string().min(1).max(2000).optional(),
      reference: z.string().max(500).nullable().optional(),
      position: z.number().int().min(0).max(10000).optional(),
      is_active: z.boolean().optional(),
      duration_seconds: z.coerce.number().int().min(1).max(300).optional(),
    }).parse(input)
  )
  .handler(async ({ data, context }) => {
    await assertSuperAdmin(context.userId);
    const patch: any = {};
    if (data.title != null) patch.title = data.title;
    if (data.body != null) patch.body = data.body;
    if (data.reference !== undefined) patch.reference = data.reference;
    if (data.position != null) patch.position = data.position;
    if (data.is_active != null) patch.is_active = data.is_active;
    if (data.duration_seconds != null) patch.duration_seconds = data.duration_seconds;
    const { error } = await supabaseAdmin.from("report_facts").update(patch).eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deleteFact = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    await assertSuperAdmin(context.userId);
    const { error } = await supabaseAdmin.from("report_facts").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
