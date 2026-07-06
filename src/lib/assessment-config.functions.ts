import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

async function assertSuperAdmin(userId: string) {
  const { data, error } = await supabaseAdmin
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "super_admin")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Forbidden: super admin only");
}

export const DIMENSIONS = ["digital", "behavioural", "functional", "creative"] as const;
export const TAGS = ["readiness", "willingness", "preamble"] as const;

const dimensionSchema = z.enum(DIMENSIONS);
const tagSchema = z.enum(TAGS);

export const listVersions = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertSuperAdmin(context.userId);
    const { data: versions, error } = await supabaseAdmin
      .from("assessment_versions")
      .select("id, version, title, is_active, created_at")
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);

    const ids = (versions ?? []).map((v) => v.id);
    const counts: Record<string, number> = {};
    if (ids.length) {
      const { data: qs } = await supabaseAdmin
        .from("questions")
        .select("id, version_id")
        .in("version_id", ids);
      for (const q of qs ?? []) counts[q.version_id] = (counts[q.version_id] ?? 0) + 1;
    }
    return {
      versions: (versions ?? []).map((v) => ({ ...v, questions: counts[v.id] ?? 0 })),
    };
  });

export const createVersion = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({
      version: z.string().min(1).max(40),
      title: z.string().min(1).max(160),
    }).parse(input)
  )
  .handler(async ({ data, context }) => {
    await assertSuperAdmin(context.userId);
    const { data: row, error } = await supabaseAdmin
      .from("assessment_versions")
      .insert({ version: data.version, title: data.title, is_active: false })
      .select("id, version, title, is_active, created_at")
      .single();
    if (error) throw new Error(error.message);
    return { version: row };
  });

export const setVersionActive = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ id: z.string().uuid(), is_active: z.boolean() }).parse(input)
  )
  .handler(async ({ data, context }) => {
    await assertSuperAdmin(context.userId);
    if (data.is_active) {
      // deactivate others
      const { error: e1 } = await supabaseAdmin
        .from("assessment_versions")
        .update({ is_active: false })
        .neq("id", data.id);
      if (e1) throw new Error(e1.message);
    }
    const { error } = await supabaseAdmin
      .from("assessment_versions")
      .update({ is_active: data.is_active })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const getVersionDetail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    await assertSuperAdmin(context.userId);
    const { data: version, error: vErr } = await supabaseAdmin
      .from("assessment_versions")
      .select("id, version, title, is_active, created_at")
      .eq("id", data.id)
      .single();
    if (vErr || !version) throw new Error("Version not found");

    const { data: questions, error: qErr } = await supabaseAdmin
      .from("questions")
      .select("id, position, tag, dimension, preamble_key, prompt, helper_text")
      .eq("version_id", data.id)
      .order("position", { ascending: true });
    if (qErr) throw new Error(qErr.message);

    const qIds = (questions ?? []).map((q) => q.id);
    const options: Record<string, Array<{
      id: string; position: number; label: string; body: string;
      score: number | null; preamble_value: string | null;
    }>> = {};
    if (qIds.length) {
      const { data: opts } = await supabaseAdmin
        .from("question_options")
        .select("id, question_id, position, label, body, score, preamble_value")
        .in("question_id", qIds)
        .order("position", { ascending: true });
      for (const o of opts ?? []) {
        (options[o.question_id] ||= []).push({
          id: o.id, position: o.position, label: o.label, body: o.body,
          score: o.score, preamble_value: o.preamble_value,
        });
      }
    }

    return {
      version,
      questions: (questions ?? []).map((q) => ({ ...q, options: options[q.id] ?? [] })),
    };
  });

export const upsertQuestion = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({
      id: z.string().uuid().optional(),
      version_id: z.string().uuid(),
      position: z.number().int().min(0).max(999),
      tag: tagSchema,
      dimension: dimensionSchema.nullable(),
      preamble_key: z.string().max(80).nullable(),
      prompt: z.string().min(1).max(2000),
      helper_text: z.string().max(2000).nullable(),
    }).parse(input)
  )
  .handler(async ({ data, context }) => {
    await assertSuperAdmin(context.userId);
    const payload = {
      version_id: data.version_id,
      position: data.position,
      tag: data.tag,
      dimension: data.dimension,
      preamble_key: data.preamble_key,
      prompt: data.prompt,
      helper_text: data.helper_text,
    };
    if (data.id) {
      const { error } = await supabaseAdmin
        .from("questions").update(payload).eq("id", data.id);
      if (error) throw new Error(error.message);
      return { id: data.id };
    }
    const { data: row, error } = await supabaseAdmin
      .from("questions").insert(payload).select("id").single();
    if (error) throw new Error(error.message);
    return { id: row.id };
  });

export const deleteQuestion = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    await assertSuperAdmin(context.userId);
    await supabaseAdmin.from("question_options").delete().eq("question_id", data.id);
    const { error } = await supabaseAdmin.from("questions").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const upsertOption = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({
      id: z.string().uuid().optional(),
      question_id: z.string().uuid(),
      position: z.number().int().min(0).max(99),
      label: z.string().min(1).max(40),
      body: z.string().min(1).max(1000),
      score: z.number().min(-100).max(100).nullable(),
      preamble_value: z.string().max(120).nullable(),
    }).parse(input)
  )
  .handler(async ({ data, context }) => {
    await assertSuperAdmin(context.userId);
    const payload = {
      question_id: data.question_id,
      position: data.position,
      label: data.label,
      body: data.body,
      score: data.score,
      preamble_value: data.preamble_value,
    };
    if (data.id) {
      const { error } = await supabaseAdmin
        .from("question_options").update(payload).eq("id", data.id);
      if (error) throw new Error(error.message);
      return { id: data.id };
    }
    const { data: row, error } = await supabaseAdmin
      .from("question_options").insert(payload).select("id").single();
    if (error) throw new Error(error.message);
    return { id: row.id };
  });

export const deleteOption = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    await assertSuperAdmin(context.userId);
    const { error } = await supabaseAdmin.from("question_options").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
