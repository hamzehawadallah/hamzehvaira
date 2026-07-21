import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { generateText, Output } from "ai";
import { getAiModel } from "./ai-model.server";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { DIMENSIONS, DIMENSION_LABEL, type Dimension } from "./scoring";
import { loadBenchmarkAxes, makeAxesKey } from "./preamble.functions";

export type AxesMap = Record<string, string>;

async function loadAllLabelMaps(): Promise<Record<string, Record<string, string>>> {
  const { data } = await supabaseAdmin.from("preamble_options").select("key, value, label");
  const out: Record<string, Record<string, string>> = {};
  for (const r of data ?? []) (out[r.key as string] ||= {})[r.value as string] = r.label as string;
  return out;
}

/** Client-facing config fetch for the admin matrix UI — returns the currently-flagged axes. */
export const getBenchmarkAxes = createServerFn({ method: "GET" }).handler(
  async (): Promise<{
    axes: Array<{ key: string; label: string; options: Array<{ value: string; label: string }> }>;
    // Legacy aliases kept so older callers keep working.
    role_tiers: Array<{ value: string; label: string }>;
    fn_areas: Array<{ value: string; label: string }>;
    sectors: Array<{ value: string; label: string }>;
  }> => {
    const axes = await loadBenchmarkAxes();
    const find = (k: string) => axes.find((a) => a.key === k)?.options ?? [];
    return {
      axes: axes.map((a) => ({ key: a.key, label: a.label, options: a.options })),
      role_tiers: find("role_tier"),
      fn_areas: find("fn_area"),
      sectors: find("sector"),
    };
  }
);

export type Benchmark = {
  id: string;
  version_id: string;
  axes_key: string;
  axes: AxesMap;
  // Legacy columns retained for backwards compatibility but may be null on new rows.
  role_tier: string | null;
  fn_area: string | null;
  sector: string | null;
  digital_readiness: number | null;
  behavioural_readiness: number | null;
  functional_readiness: number | null;
  creative_readiness: number | null;
  rationale: BenchmarkRationale | null;
  source: "ai_generated" | "admin_edited";
  generated_at: string | null;
  edited_at: string | null;
  updated_at: string;
};

export type BenchmarkRationale = {
  digital: string;
  behavioural: string;
  functional: string;
  creative: string;
  summary: string;
};

async function assertSuperAdmin(userId: string) {
  const { data } = await supabaseAdmin
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "super_admin")
    .maybeSingle();
  if (!data) throw new Error("Forbidden — super admin only");
}

async function getActiveVersionId(): Promise<string> {
  const { data } = await supabaseAdmin
    .from("assessment_versions")
    .select("id")
    .eq("is_active", true)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!data) throw new Error("No active assessment version configured");
  return data.id;
}

function rowToBenchmark(row: any): Benchmark {
  return {
    ...row,
    axes: (row.axes ?? {}) as AxesMap,
  } as Benchmark;
}

/* ---------------- public read ---------------- */

export const listBenchmarks = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z.object({ versionId: z.string().uuid().optional() }).parse(input ?? {})
  )
  .handler(async ({ data }): Promise<{ versionId: string; benchmarks: Benchmark[] }> => {
    const versionId = data.versionId ?? (await getActiveVersionId());
    const { data: rows, error } = await supabaseAdmin
      .from("benchmarks")
      .select("*")
      .eq("version_id", versionId);
    if (error) throw new Error(error.message);
    return { versionId, benchmarks: (rows ?? []).map(rowToBenchmark) };
  });

/**
 * Look up a benchmark cell. Accepts a flexible map of axis-key → value
 * (and supports the legacy {role_tier, fn_area, sector} call shape).
 * Only the keys currently flagged as benchmark axes contribute to the lookup.
 */
export async function lookupBenchmark(
  combined: AxesMap,
  versionId?: string
): Promise<Benchmark | null> {
  const vId = versionId ?? (await getActiveVersionId());
  const allAxes = await loadBenchmarkAxes();
  const flaggedKeys = allAxes.map((a) => a.key);
  const filtered: AxesMap = {};
  for (const k of flaggedKeys) if (combined[k]) filtered[k] = combined[k];
  if (Object.keys(filtered).length !== flaggedKeys.length) return null;
  const axesKey = makeAxesKey(filtered);
  const { data: row } = await supabaseAdmin
    .from("benchmarks")
    .select("*")
    .eq("version_id", vId)
    .eq("axes_key", axesKey)
    .maybeSingle();
  return row ? rowToBenchmark(row) : null;
}

export const getBenchmarkFor = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z.object({
      role_tier: z.string().optional(),
      fn_area: z.string().optional(),
      sector: z.string().optional(),
      axes: z.record(z.string(), z.string()).optional(),
      versionId: z.string().uuid().optional(),
    }).parse(input)
  )
  .handler(async ({ data }): Promise<{ benchmark: Benchmark | null }> => {
    const combined: AxesMap = {
      ...(data.role_tier ? { role_tier: data.role_tier } : {}),
      ...(data.fn_area ? { fn_area: data.fn_area } : {}),
      ...(data.sector ? { sector: data.sector } : {}),
      ...(data.axes ?? {}),
    };
    return { benchmark: await lookupBenchmark(combined, data.versionId) };
  });

/* ---------------- AI generation ---------------- */

const GenSchema = z.object({
  digital: z.object({
    score: z.number().min(1).max(4).describe("Ideal readiness 1.0–4.0 for digital fluency."),
    rationale: z.string().describe("1–2 sentences explaining why this score is typical."),
  }),
  behavioural: z.object({ score: z.number().min(1).max(4), rationale: z.string() }),
  functional: z.object({ score: z.number().min(1).max(4), rationale: z.string() }),
  creative: z.object({ score: z.number().min(1).max(4), rationale: z.string() }),
  summary: z.string().describe("3–4 sentences summarising the expected capability profile and any notable shape."),
});

async function buildPrompt(axes: AxesMap, axisDefs: Array<{ key: string; label: string }>) {
  const { loadPromptTemplate, renderTemplate } = await import("./prompts.functions");
  const tpl = await loadPromptTemplate("benchmark");
  const labels = await loadAllLabelMaps();
  const ctxLines = axisDefs.map((d) => {
    const v = axes[d.key];
    const lbl = labels[d.key]?.[v] ?? v;
    return `${d.label}: ${lbl}`;
  });
  // Provide both a generic {{axes_context}} variable and legacy {{role_label}}/{{fn_label}}/{{sector_label}}.
  return renderTemplate(tpl, {
    axes_context: ctxLines.join("\n"),
    role_label: axes.role_tier ? labels.role_tier?.[axes.role_tier] ?? axes.role_tier : "",
    fn_label: axes.fn_area ? labels.fn_area?.[axes.fn_area] ?? axes.fn_area : "",
    sector_label: axes.sector ? labels.sector?.[axes.sector] ?? axes.sector : "",
  });
}

async function generateOne(axes: AxesMap, axisDefs: Array<{ key: string; label: string }>) {
  const model = await getAiModel();
  const { experimental_output } = await generateText({
    model,
    experimental_output: Output.object({ schema: GenSchema }),
    prompt: await buildPrompt(axes, axisDefs),
  });
  return experimental_output as z.infer<typeof GenSchema>;
}

function buildPayloadAxes(axes: AxesMap) {
  return {
    axes_key: makeAxesKey(axes),
    axes: axes as any,
    // Mirror legacy columns when present so downstream code that reads them keeps working.
    role_tier: axes.role_tier ?? null,
    fn_area: axes.fn_area ?? null,
    sector: axes.sector ?? null,
  };
}

export const generateBenchmark = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({
      axes: z.record(z.string(), z.string()),
      versionId: z.string().uuid().optional(),
    }).parse(input)
  )
  .handler(async ({ data, context }): Promise<{ benchmark: Benchmark }> => {
    await assertSuperAdmin(context.userId);
    const versionId = data.versionId ?? (await getActiveVersionId());
    const axisDefs = await loadBenchmarkAxes();
    const out = await generateOne(data.axes, axisDefs);
    const rationale: BenchmarkRationale = {
      digital: out.digital.rationale,
      behavioural: out.behavioural.rationale,
      functional: out.functional.rationale,
      creative: out.creative.rationale,
      summary: out.summary,
    };
    const payload = {
      version_id: versionId,
      ...buildPayloadAxes(data.axes),
      digital_readiness: round2(out.digital.score),
      behavioural_readiness: round2(out.behavioural.score),
      functional_readiness: round2(out.functional.score),
      creative_readiness: round2(out.creative.score),
      rationale,
      source: "ai_generated" as const,
      generated_at: new Date().toISOString(),
    };
    const { data: row, error } = await supabaseAdmin
      .from("benchmarks")
      .upsert(payload, { onConflict: "version_id,axes_key" })
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return { benchmark: rowToBenchmark(row) };
  });

function cartesian(axisDefs: Array<{ key: string; options: Array<{ value: string }> }>): AxesMap[] {
  if (!axisDefs.length) return [];
  let acc: AxesMap[] = [{}];
  for (const def of axisDefs) {
    const next: AxesMap[] = [];
    for (const a of acc) for (const o of def.options) next.push({ ...a, [def.key]: o.value });
    acc = next;
  }
  return acc;
}

export const generateAllBenchmarks = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({
      versionId: z.string().uuid().optional(),
      overwriteEdited: z.boolean().default(false),
      onlyMissing: z.boolean().default(false),
      batchSize: z.number().int().min(1).max(50).default(8),
    }).parse(input ?? {})
  )
  .handler(async ({ data, context }): Promise<{
    generated: number;
    skipped: number;
    remaining: number;
    totalEligible: number;
    errors: Array<{ combo: string; error: string }>;
  }> => {
    await assertSuperAdmin(context.userId);
    const versionId = data.versionId ?? (await getActiveVersionId());

    const { data: existing } = await supabaseAdmin
      .from("benchmarks")
      .select("axes_key, source")
      .eq("version_id", versionId);
    const lookup = new Map<string, "ai_generated" | "admin_edited">();
    for (const r of existing ?? []) lookup.set(r.axes_key as string, r.source as any);

    const axisDefs = await loadBenchmarkAxes();
    if (!axisDefs.length) {
      return { generated: 0, skipped: 0, remaining: 0, totalEligible: 0, errors: [] };
    }

    const all = cartesian(axisDefs);
    const queue: Array<{ axes: AxesMap; key: string }> = [];
    let skipped = 0;
    for (const axes of all) {
      const key = makeAxesKey(axes);
      const existingSource = lookup.get(key);
      if (data.onlyMissing && existingSource) { skipped++; continue; }
      if (!data.overwriteEdited && existingSource === "admin_edited") { skipped++; continue; }
      queue.push({ axes, key });
    }

    const totalEligible = queue.length;
    const batch = queue.slice(0, data.batchSize);

    let generated = 0;
    const errors: Array<{ combo: string; error: string }> = [];

    const CONCURRENCY = 3;
    let cursor = 0;
    async function worker() {
      while (cursor < batch.length) {
        const c = batch[cursor++];
        try {
          const out = await generateOne(c.axes, axisDefs);
          const rationale: BenchmarkRationale = {
            digital: out.digital.rationale,
            behavioural: out.behavioural.rationale,
            functional: out.functional.rationale,
            creative: out.creative.rationale,
            summary: out.summary,
          };
          const { error } = await supabaseAdmin
            .from("benchmarks")
            .upsert({
              version_id: versionId,
              ...buildPayloadAxes(c.axes),
              digital_readiness: round2(out.digital.score),
              behavioural_readiness: round2(out.behavioural.score),
              functional_readiness: round2(out.functional.score),
              creative_readiness: round2(out.creative.score),
              rationale,
              source: "ai_generated",
              generated_at: new Date().toISOString(),
            }, { onConflict: "version_id,axes_key" });
          if (error) throw new Error(error.message);
          generated++;
        } catch (e: any) {
          errors.push({ combo: c.key, error: e?.message ?? "unknown error" });
        }
      }
    }
    await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
    return { generated, skipped, remaining: Math.max(0, totalEligible - generated), totalEligible, errors };
  });

/* ---------------- admin edit ---------------- */

export const upsertBenchmark = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({
      versionId: z.string().uuid().optional(),
      axes: z.record(z.string(), z.string()),
      digital_readiness: z.number().min(1).max(4).nullable(),
      behavioural_readiness: z.number().min(1).max(4).nullable(),
      functional_readiness: z.number().min(1).max(4).nullable(),
      creative_readiness: z.number().min(1).max(4).nullable(),
    }).parse(input)
  )
  .handler(async ({ data, context }): Promise<{ benchmark: Benchmark }> => {
    await assertSuperAdmin(context.userId);
    const versionId = data.versionId ?? (await getActiveVersionId());
    const { data: row, error } = await supabaseAdmin
      .from("benchmarks")
      .upsert({
        version_id: versionId,
        ...buildPayloadAxes(data.axes),
        digital_readiness: data.digital_readiness == null ? null : round2(data.digital_readiness),
        behavioural_readiness: data.behavioural_readiness == null ? null : round2(data.behavioural_readiness),
        functional_readiness: data.functional_readiness == null ? null : round2(data.functional_readiness),
        creative_readiness: data.creative_readiness == null ? null : round2(data.creative_readiness),
        source: "admin_edited",
        edited_at: new Date().toISOString(),
        edited_by: context.userId,
      }, { onConflict: "version_id,axes_key" })
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return { benchmark: rowToBenchmark(row) };
  });

/* ---------------- helpers ---------------- */

function round2(n: number) { return Math.round(n * 100) / 100; }

export const BENCHMARK_DIMENSION_KEY: Record<Dimension, keyof Benchmark> = {
  digital: "digital_readiness",
  behavioural: "behavioural_readiness",
  functional: "functional_readiness",
  creative: "creative_readiness",
};

export function benchmarkToMap(b: Benchmark | null | undefined): Record<Dimension, number | null> {
  const out: Record<Dimension, number | null> = { digital: null, behavioural: null, functional: null, creative: null };
  if (!b) return out;
  for (const d of DIMENSIONS) {
    const key = BENCHMARK_DIMENSION_KEY[d];
    const v = b[key];
    out[d] = typeof v === "number" ? v : null;
  }
  return out;
}

export { DIMENSION_LABEL };
