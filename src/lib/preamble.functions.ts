import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/** Legacy axis keys that also live as dedicated columns on assessment_attempts. */
export const LEGACY_PREAMBLE_KEYS = ["role_tier", "fn_area", "sector", "ai_exposure"] as const;
export type LegacyPreambleKey = (typeof LEGACY_PREAMBLE_KEYS)[number];

/** Kept for backwards-compat in places that imported the union. Now any string is allowed. */
export type PreambleKey = string;

export type PreambleOption = {
  id: string;
  key: string;
  value: string;
  label: string;
  position: number;
};

export type PreambleQuestion = {
  key: string;
  prompt: string;
  helper_text: string | null;
  position: number;
  is_benchmark_axis: boolean;
  options: PreambleOption[];
};

const keyRegex = /^[a-z][a-z0-9_]{0,40}$/;
const valueRegex = /^[a-z0-9_]{1,80}$/;

/* ---------------- public read (used by assessment + benchmarks) ---------------- */

export const getPreambleConfig = createServerFn({ method: "GET" }).handler(
  async (): Promise<{ questions: PreambleQuestion[] }> => {
    const { data: qs, error: qErr } = await supabaseAdmin
      .from("preamble_questions")
      .select("key, prompt, helper_text, position, is_benchmark_axis")
      .order("position");
    if (qErr) throw new Error(qErr.message);
    const { data: opts, error: oErr } = await supabaseAdmin
      .from("preamble_options")
      .select("id, key, value, label, position")
      .order("position");
    if (oErr) throw new Error(oErr.message);
    const byKey: Record<string, PreambleOption[]> = {};
    for (const o of opts ?? []) {
      (byKey[o.key as string] ||= []).push(o as PreambleOption);
    }
    const questions: PreambleQuestion[] = (qs ?? []).map((q: any) => ({
      key: q.key as string,
      prompt: q.prompt,
      helper_text: q.helper_text,
      position: q.position,
      is_benchmark_axis: !!q.is_benchmark_axis,
      options: (byKey[q.key] ?? []).sort((a, b) => a.position - b.position),
    }));
    return { questions };
  }
);

/** Server helper for benchmark generation — returns the axes flagged for the matrix. */
export async function loadBenchmarkAxes(): Promise<
  Array<{ key: string; label: string; position: number; options: Array<{ value: string; label: string }> }>
> {
  const { data: qs } = await supabaseAdmin
    .from("preamble_questions")
    .select("key, prompt, position, is_benchmark_axis")
    .eq("is_benchmark_axis", true)
    .order("position");
  const keys = (qs ?? []).map((q) => q.key as string);
  if (!keys.length) return [];
  const { data: opts } = await supabaseAdmin
    .from("preamble_options")
    .select("key, value, label, position")
    .in("key", keys)
    .order("position");
  return (qs ?? []).map((q: any) => ({
    key: q.key,
    label: q.prompt,
    position: q.position,
    options: (opts ?? [])
      .filter((o) => o.key === q.key)
      .map((o: any) => ({ value: o.value as string, label: o.label as string })),
  }));
}

/** Compute a stable axes_key from a map of axis key → value (alphabetical keys). */
export function makeAxesKey(axes: Record<string, string>): string {
  const keys = Object.keys(axes).filter((k) => axes[k] != null && axes[k] !== "");
  keys.sort();
  return keys.map((k) => `${k}=${axes[k]}`).join("|");
}

/* ---------------- anonymous answer save ---------------- */

export const savePreambleAnswer = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z.object({
      attemptId: z.string().uuid(),
      reportToken: z.string().min(8).max(200),
      key: z.string().min(1).max(40).regex(keyRegex),
      value: z.string().min(1).max(120),
    }).parse(input)
  )
  .handler(async ({ data }) => {
    const { data: attempt, error: aErr } = await supabaseAdmin
      .from("assessment_attempts")
      .select("id, report_token, context_answers")
      .eq("id", data.attemptId)
      .maybeSingle();
    if (aErr || !attempt) throw new Error("Attempt not found");
    if (attempt.report_token !== data.reportToken) throw new Error("Invalid token");
    const existing = (attempt.context_answers ?? {}) as Record<string, string>;
    const updated = { ...existing, [data.key]: data.value };
    const patch: any = { context_answers: updated };
    // Mirror into legacy columns when the key matches.
    if ((LEGACY_PREAMBLE_KEYS as readonly string[]).includes(data.key)) {
      patch[data.key] = data.value;
    }
    const { error } = await supabaseAdmin
      .from("assessment_attempts")
      .update(patch)
      .eq("id", data.attemptId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/* ---------------- admin write ---------------- */

async function assertSuperAdmin(userId: string) {
  const { data } = await supabaseAdmin
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "super_admin")
    .maybeSingle();
  if (!data) throw new Error("Super admin only");
}

export const createPreambleQuestion = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({
      key: z.string().min(1).max(40).regex(keyRegex, "lowercase letters, numbers, underscores"),
      prompt: z.string().min(1).max(500),
      helper_text: z.string().max(500).nullable().optional(),
      is_benchmark_axis: z.boolean().optional().default(false),
    }).parse(input)
  )
  .handler(async ({ data, context }) => {
    await assertSuperAdmin(context.userId);
    const { data: existing } = await supabaseAdmin
      .from("preamble_questions")
      .select("key, position")
      .order("position", { ascending: false })
      .limit(1);
    const nextPos = (existing?.[0]?.position ?? 0) + 1;
    const { error } = await supabaseAdmin.from("preamble_questions").insert({
      key: data.key,
      prompt: data.prompt,
      helper_text: data.helper_text ?? null,
      is_benchmark_axis: data.is_benchmark_axis,
      position: nextPos,
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deletePreambleQuestion = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ key: z.string().min(1).max(40) }).parse(input))
  .handler(async ({ data, context }) => {
    await assertSuperAdmin(context.userId);
    const { error } = await supabaseAdmin.from("preamble_questions").delete().eq("key", data.key);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const updatePreambleQuestion = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({
      key: z.string().min(1).max(40),
      prompt: z.string().min(1).max(500),
      helper_text: z.string().max(500).nullable().optional(),
      position: z.number().int().min(0).max(100).optional(),
      is_benchmark_axis: z.boolean().optional(),
    }).parse(input)
  )
  .handler(async ({ data, context }) => {
    await assertSuperAdmin(context.userId);
    const update: any = { prompt: data.prompt, helper_text: data.helper_text ?? null };
    if (data.position != null) update.position = data.position;
    if (data.is_benchmark_axis != null) update.is_benchmark_axis = data.is_benchmark_axis;
    const { error } = await supabaseAdmin
      .from("preamble_questions")
      .update(update)
      .eq("key", data.key);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const upsertPreambleOption = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({
      id: z.string().uuid().optional(),
      key: z.string().min(1).max(40),
      value: z.string().min(1).max(80).regex(valueRegex, "lowercase letters, numbers, underscores"),
      label: z.string().min(1).max(200),
      position: z.number().int().min(0).max(100),
    }).parse(input)
  )
  .handler(async ({ data, context }) => {
    await assertSuperAdmin(context.userId);
    if (data.id) {
      const { error } = await supabaseAdmin
        .from("preamble_options")
        .update({ value: data.value, label: data.label, position: data.position })
        .eq("id", data.id);
      if (error) throw new Error(error.message);
    } else {
      const { error } = await supabaseAdmin
        .from("preamble_options")
        .insert({ key: data.key, value: data.value, label: data.label, position: data.position });
      if (error) throw new Error(error.message);
    }
    return { ok: true };
  });

export const deletePreambleOption = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    await assertSuperAdmin(context.userId);
    const { error } = await supabaseAdmin.from("preamble_options").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
