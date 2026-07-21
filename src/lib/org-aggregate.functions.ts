import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { generateText, Output } from "ai";
import { getAiModel } from "./ai-model.server";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  DIMENSIONS,
  DIMENSION_LABEL,
  MATRIX_CELLS,
  MATRIX_CELL_DESCRIPTION,
  type ComputedScores,
  type Dimension,
} from "./scoring";

const FilterSchema = z.object({
  role_tier: z.string().nullable().optional(),
  fn_area: z.string().nullable().optional(),
  ai_exposure: z.string().nullable().optional(),
  sector: z.string().nullable().optional(),
  activity_id: z.string().uuid().nullable().optional(),
});

export type OrgAggregateFilters = z.infer<typeof FilterSchema>;

async function assertOrgAccess(userId: string, orgId: string) {
  const [{ data: membership }, { data: superRole }] = await Promise.all([
    supabaseAdmin
      .from("organization_members")
      .select("role")
      .eq("organization_id", orgId)
      .eq("user_id", userId)
      .eq("role", "client_admin")
      .maybeSingle(),
    supabaseAdmin
      .from("user_roles")
      .select("role")
      .eq("user_id", userId)
      .eq("role", "super_admin")
      .maybeSingle(),
  ]);
  if (!membership && !superRole) throw new Error("Forbidden");
}

const ALL_CELLS = ["Unengaged", "Pragmatic User", "Instinctive Adopter", "Hesitant Observer", "Developing Professional", "Confident Operator", "Reluctant Expert", "Cautious Strategist", "Integrated Practitioner"];

function mean(xs: number[]) {
  if (!xs.length) return 0;
  return xs.reduce((a, b) => a + b, 0) / xs.length;
}
function median(xs: number[]) {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
function r2(n: number) {
  return Math.round(n * 100) / 100;
}

export type OrgAggregate = {
  org: { id: string; name: string; slug: string; sector: string | null };
  filters: OrgAggregateFilters;
  filterOptions: {
    role_tier: string[];
    fn_area: string[];
    ai_exposure: string[];
    sector: string[];
  };
  n: number;
  nTotal: number;
  overall: {
    readiness: { mean: number; median: number };
    willingness: { mean: number; median: number };
    maturity: { mean: number; median: number };
  };
  dimensions: Array<{
    dimension: Dimension;
    label: string;
    readiness: { mean: number; median: number };
    willingness: { mean: number; median: number };
    fit: { mean: number; median: number };
  }>;
  matrix: Array<{ cell: string; count: number; description: string }>;
  participants: Array<{ id: string; name: string | null; email: string | null; readiness: number; willingness: number; cell: string | null }>;
  breakdowns: {
    role_tier: Array<{ key: string; count: number; readiness: number; willingness: number }>;
    fn_area: Array<{ key: string; count: number; readiness: number; willingness: number }>;
  };
};

async function computeOrgAggregate(orgId: string, filters: OrgAggregateFilters): Promise<OrgAggregate> {
  const { data: org } = await supabaseAdmin
    .from("organizations")
    .select("id, name, slug, sector")
    .eq("id", orgId)
    .single();
  if (!org) throw new Error("Organization not found");

  const { data: rowsAll } = await supabaseAdmin
    .from("assessment_attempts")
    .select("id, respondent_name, respondent_email, scores, matrix_cell, role_tier, fn_area, ai_exposure, sector, status, activity_id")
    .eq("organization_id", orgId)
    .eq("status", "completed");

  const all = (rowsAll ?? []).filter((r) =>
    filters.activity_id ? r.activity_id === filters.activity_id : true
  );
  const filtered = all.filter((r) => {
    if (filters.role_tier && r.role_tier !== filters.role_tier) return false;
    if (filters.fn_area && r.fn_area !== filters.fn_area) return false;
    if (filters.ai_exposure && r.ai_exposure !== filters.ai_exposure) return false;
    if (filters.sector && r.sector !== filters.sector) return false;
    return true;
  });

  const uniq = (k: "role_tier" | "fn_area" | "ai_exposure" | "sector") =>
    Array.from(new Set(all.map((r) => r[k]).filter((v): v is string => !!v))).sort();

  const filterOptions = {
    role_tier: uniq("role_tier"),
    fn_area: uniq("fn_area"),
    ai_exposure: uniq("ai_exposure"),
    sector: uniq("sector"),
  };

  const withScores = filtered
    .map((r) => ({ row: r, s: r.scores as ComputedScores | null }))
    .filter((x): x is { row: typeof x.row; s: ComputedScores } => !!x.s);
  const scored = withScores.map((x) => x.s);

  const allR = scored.map((s) => s.readiness);
  const allW = scored.map((s) => s.willingness);
  const allM = scored.map((s) => s.maturity);

  const dimensions = DIMENSIONS.map((dim) => {
    const dr = scored.map((s) => s.dimensions.find((d) => d.dimension === dim)?.readiness ?? 0);
    const dw = scored.map((s) => s.dimensions.find((d) => d.dimension === dim)?.willingness ?? 0);
    const df = scored.map((s) => s.dimensions.find((d) => d.dimension === dim)?.fit ?? 0);
    return {
      dimension: dim,
      label: DIMENSION_LABEL[dim],
      readiness: { mean: r2(mean(dr)), median: r2(median(dr)) },
      willingness: { mean: r2(mean(dw)), median: r2(median(dw)) },
      fit: { mean: r2(mean(df)), median: r2(median(df)) },
    };
  });

  const cellCounts: Record<string, number> = {};
  for (const r of filtered) {
    const c = r.matrix_cell;
    if (!c) continue;
    cellCounts[c] = (cellCounts[c] ?? 0) + 1;
  }
  const matrix = ALL_CELLS.map((cell) => ({
    cell,
    count: cellCounts[cell] ?? 0,
    description: MATRIX_CELL_DESCRIPTION[cell] ?? "",
  }));

  const breakdown = (key: "role_tier" | "fn_area") => {
    const groups: Record<string, ComputedScores[]> = {};
    for (const r of filtered) {
      const k = r[key];
      if (!k || !r.scores) continue;
      (groups[k] ??= []).push(r.scores as ComputedScores);
    }
    return Object.entries(groups)
      .map(([k, arr]) => ({
        key: k,
        count: arr.length,
        readiness: r2(mean(arr.map((s) => s.readiness))),
        willingness: r2(mean(arr.map((s) => s.willingness))),
      }))
      .sort((a, b) => b.count - a.count);
  };

  return {
    org,
    filters,
    filterOptions,
    n: filtered.length,
    nTotal: all.length,
    overall: {
      readiness: { mean: r2(mean(allR)), median: r2(median(allR)) },
      willingness: { mean: r2(mean(allW)), median: r2(median(allW)) },
      maturity: { mean: r2(mean(allM)), median: r2(median(allM)) },
    },
    dimensions,
    matrix,
    participants: withScores.map(({ row, s }) => ({
      id: row.id,
      name: row.respondent_name,
      email: row.respondent_email,
      readiness: s.readiness,
      willingness: s.willingness,
      cell: row.matrix_cell,
    })),
    breakdowns: {
      role_tier: breakdown("role_tier"),
      fn_area: breakdown("fn_area"),
    },
  };
}

export const getOrgAggregate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({
      id: z.string().uuid(),
      filters: FilterSchema.optional(),
    }).parse(input)
  )
  .handler(async ({ data, context }): Promise<OrgAggregate> => {
    await assertOrgAccess(context.userId, data.id);
    return computeOrgAggregate(data.id, data.filters ?? {});
  });

const OrgNarrativeSchema = z.object({
  headline: z.string().describe("One plain sentence (max 16 words) summing up where this group stands. Everyday words only."),
  intro: z.string().describe("Two short paragraphs (3-4 sentences each) explaining in plain English what the results say about this organisation. Short sentences, no jargon, no filler."),
  strengths: z.array(z.object({
    title: z.string().describe("A short, plain label, max 8 words."),
    body: z.string().describe("1-2 plain sentences quoting the relevant numbers and saying why they matter."),
  })).min(2).max(4),
  gaps: z.array(z.object({
    title: z.string().describe("A short, plain label, max 8 words."),
    body: z.string().describe("1-2 plain sentences quoting the relevant numbers and saying why they matter."),
  })).min(2).max(4),
  recommendations: z.array(z.object({
    title: z.string().describe("A short instruction starting with a verb, max 8 words. Plain words."),
    body: z.string().describe("1-2 plain sentences: what the organisation should do, and what it should change."),
  })).min(3).max(5),
});

export type OrgNarrative = z.infer<typeof OrgNarrativeSchema>;

export const generateOrgAggregateNarrative = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({
      id: z.string().uuid(),
      filters: FilterSchema.optional(),
    }).parse(input)
  )
  .handler(async ({ data, context }): Promise<{ narrative: OrgNarrative; cached: boolean }> => {
    await assertOrgAccess(context.userId, data.id);

    const hasFilters = Object.values(data.filters ?? {}).some((v) => !!v);

    if (!hasFilters) {
      const { data: orgRow } = await supabaseAdmin
        .from("organizations")
        .select("narrative")
        .eq("id", data.id)
        .single();
      if (orgRow?.narrative) {
        return { narrative: orgRow.narrative as OrgNarrative, cached: true };
      }
    }

    // Compute aggregate inline (reuse logic)
    const agg = await computeOrgAggregate(data.id, data.filters ?? {});
    if (agg.n < 1) throw new Error("No completed assessments to summarise.");

    const model = await getAiModel();


    const matrixLines = (agg.matrix as OrgAggregate["matrix"])
      .filter((c) => c.count > 0)
      .map((c) => `- ${c.cell}: ${c.count}`)
      .join("\n");
    const dimLines = (agg.dimensions as OrgAggregate["dimensions"])
      .map((d) => `- ${d.label}: readiness mean ${d.readiness.mean}, willingness mean ${d.willingness.mean}, fit mean ${d.fit.mean}`)
      .join("\n");
    const roleLines = (agg.breakdowns.role_tier as OrgAggregate["breakdowns"]["role_tier"])
      .slice(0, 6)
      .map((b) => `- ${b.key} (n=${b.count}): readiness ${b.readiness}, willingness ${b.willingness}`)
      .join("\n");
    const fnLines = (agg.breakdowns.fn_area as OrgAggregate["breakdowns"]["fn_area"])
      .slice(0, 6)
      .map((b) => `- ${b.key} (n=${b.count}): readiness ${b.readiness}, willingness ${b.willingness}`)
      .join("\n");

    const filterDesc = hasFilters
      ? `Filters applied: ${Object.entries(data.filters ?? {})
          .filter(([, v]) => v)
          .map(([k, v]) => `${k}=${v}`)
          .join(", ")}.`
      : "No filters applied — full cohort.";

    const { loadPromptTemplate, renderTemplate } = await import("./prompts.functions");
    const tpl = await loadPromptTemplate("org_narrative");
    const prompt = renderTemplate(tpl, {
      org_name: agg.org.name,
      org_sector: agg.org.sector ? ` — ${agg.org.sector}` : "",
      n: agg.n,
      n_total: agg.nTotal,
      filter_desc: filterDesc,
      readiness_mean: agg.overall.readiness.mean,
      readiness_median: agg.overall.readiness.median,
      willingness_mean: agg.overall.willingness.mean,
      willingness_median: agg.overall.willingness.median,
      maturity_mean: agg.overall.maturity.mean,
      maturity_median: agg.overall.maturity.median,
      dim_lines: dimLines,
      matrix_lines: matrixLines || "(no cells populated)",
      role_lines: roleLines || "(none)",
      fn_lines: fnLines || "(none)",
    });

    const { experimental_output } = await generateText({
      model,
      experimental_output: Output.object({ schema: OrgNarrativeSchema }),
      prompt,
    });

    const narrative = experimental_output as OrgNarrative;

    if (!hasFilters) {
      await supabaseAdmin
        .from("organizations")
        .update({ narrative: narrative as any })
        .eq("id", data.id);
    }

    return { narrative, cached: false };
  });

export const clearOrgAggregateNarrative = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    await assertOrgAccess(context.userId, data.id);
    await supabaseAdmin.from("organizations").update({ narrative: null }).eq("id", data.id);
    return { ok: true };
  });

function csvEscape(v: unknown): string {
  if (v === null || v === undefined) return "";
  const s = String(v);
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export const exportOrgAttemptsCsv = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ id: z.string().uuid(), activityId: z.string().uuid().nullable().optional() }).parse(input)
  )
  .handler(async ({ data, context }) => {
    await assertOrgAccess(context.userId, data.id);
    let q = supabaseAdmin
      .from("assessment_attempts")
      .select("id, status, started_at, completed_at, respondent_name, respondent_email, role_tier, fn_area, ai_exposure, sector, matrix_cell, maturity_level, scores, activity_id")
      .eq("organization_id", data.id)
      .order("started_at", { ascending: false });
    if (data.activityId) q = q.eq("activity_id", data.activityId);
    const { data: rows } = await q;

    const header = [
      "id",
      "status",
      "started_at",
      "completed_at",
      "respondent_name",
      "respondent_email",
      "role_tier",
      "fn_area",
      "ai_exposure",
      "sector",
      "matrix_cell",
      "maturity_level",
      "readiness_overall",
      "willingness_overall",
      ...DIMENSIONS.flatMap((d) => [`${d}_readiness`, `${d}_willingness`, `${d}_fit`]),
    ];

    const lines = [header.join(",")];
    for (const r of rows ?? []) {
      const s = r.scores as ComputedScores | null;
      const dimVals: (number | string)[] = DIMENSIONS.flatMap((d) => {
        const row = s?.dimensions.find((x) => x.dimension === d);
        return [row?.readiness ?? "", row?.willingness ?? "", row?.fit ?? ""];
      });
      lines.push(
        [
          r.id,
          r.status,
          r.started_at,
          r.completed_at ?? "",
          r.respondent_name ?? "",
          r.respondent_email ?? "",
          r.role_tier ?? "",
          r.fn_area ?? "",
          r.ai_exposure ?? "",
          r.sector ?? "",
          r.matrix_cell ?? "",
          r.maturity_level ?? "",
          s?.readiness ?? "",
          s?.willingness ?? "",
          ...dimVals,
        ].map(csvEscape).join(",")
      );
    }

    return {
      filename: `aira-${data.id}-${new Date().toISOString().slice(0, 10)}.csv`,
      csv: lines.join("\n"),
    };
  });

// ---- Full questionnaire with per-participant answers ----

export type OrgQuestionnaire = {
  org: { id: string; name: string };
  filters: OrgAggregateFilters;
  versions: Array<{
    versionId: string;
    versionTitle: string;
    questions: Array<{
      id: string;
      position: number;
      prompt: string;
      dimension: string | null;
      tag: string;
      options: Array<{
        id: string;
        position: number;
        label: string;
        body: string;
        score: number;
        participants: Array<{ attemptId: string; name: string | null; email: string | null }>;
      }>;
      unanswered: Array<{ attemptId: string; name: string | null; email: string | null }>;
    }>;
  }>;
  totalParticipants: number;
};

export const getOrgQuestionnaire = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({
      id: z.string().uuid(),
      filters: FilterSchema.optional(),
    }).parse(input)
  )
  .handler(async ({ data, context }): Promise<OrgQuestionnaire> => {
    await assertOrgAccess(context.userId, data.id);
    const filters = data.filters ?? {};

    const { data: org } = await supabaseAdmin
      .from("organizations")
      .select("id, name")
      .eq("id", data.id)
      .single();
    if (!org) throw new Error("Organization not found");

    let attemptsQ = supabaseAdmin
      .from("assessment_attempts")
      .select("id, respondent_name, respondent_email, version_id, role_tier, fn_area, ai_exposure, sector")
      .eq("organization_id", data.id)
      .eq("status", "completed");
    if (filters.role_tier) attemptsQ = attemptsQ.eq("role_tier", filters.role_tier);
    if (filters.fn_area) attemptsQ = attemptsQ.eq("fn_area", filters.fn_area);
    if (filters.ai_exposure) attemptsQ = attemptsQ.eq("ai_exposure", filters.ai_exposure);
    if (filters.sector) attemptsQ = attemptsQ.eq("sector", filters.sector);
    if (filters.activity_id) attemptsQ = attemptsQ.eq("activity_id", filters.activity_id);

    const { data: attempts, error: aErr } = await attemptsQ;
    if (aErr) throw aErr;

    const versionIds = Array.from(new Set((attempts ?? []).map((a) => a.version_id).filter(Boolean))) as string[];
    if (versionIds.length === 0) {
      return { org: { id: org.id, name: org.name }, filters, versions: [], totalParticipants: 0 };
    }

    const [{ data: versions }, { data: questions }, { data: options }, { data: answers }] = await Promise.all([
      supabaseAdmin.from("assessment_versions").select("id, title, version").in("id", versionIds),
      supabaseAdmin.from("questions").select("id, version_id, position, prompt, dimension, tag, preamble_key").in("version_id", versionIds).order("position", { ascending: true }),
      supabaseAdmin.from("question_options").select("id, question_id, position, label, body, score").order("position", { ascending: true }),
      supabaseAdmin.from("attempt_answers").select("attempt_id, question_id, option_id").in("attempt_id", (attempts ?? []).map((a) => a.id)),
    ]);

    const attemptById = new Map((attempts ?? []).map((a) => [a.id, a]));
    const optsByQ = new Map<string, Array<{ id: string; position: number; label: string; body: string; score: number }>>();
    for (const o of options ?? []) {
      const arr = optsByQ.get(o.question_id) ?? [];
      arr.push({ id: o.id, position: o.position, label: o.label, body: o.body, score: Number(o.score ?? 0) });
      optsByQ.set(o.question_id, arr);
    }
    // answers indexed by question_id -> option_id -> [attemptIds]
    const answerIndex = new Map<string, Map<string, string[]>>();
    const answeredByQ = new Map<string, Set<string>>();
    for (const a of answers ?? []) {
      let q = answerIndex.get(a.question_id);
      if (!q) { q = new Map(); answerIndex.set(a.question_id, q); }
      const arr = q.get(a.option_id) ?? [];
      arr.push(a.attempt_id);
      q.set(a.option_id, arr);
      let s = answeredByQ.get(a.question_id);
      if (!s) { s = new Set(); answeredByQ.set(a.question_id, s); }
      s.add(a.attempt_id);
    }

    const participantFor = (attemptId: string) => {
      const a = attemptById.get(attemptId);
      return { attemptId, name: a?.respondent_name ?? null, email: a?.respondent_email ?? null };
    };

    const attemptsByVersion = new Map<string, string[]>();
    for (const a of attempts ?? []) {
      const arr = attemptsByVersion.get(a.version_id) ?? [];
      arr.push(a.id);
      attemptsByVersion.set(a.version_id, arr);
    }

    const versionsOut = (versions ?? [])
      .map((v) => {
        const vQuestions = (questions ?? [])
          .filter((q) => q.version_id === v.id && !q.preamble_key)
          .sort((a, b) => a.position - b.position)
          .map((q) => {
            const opts = (optsByQ.get(q.id) ?? []).sort((a, b) => a.position - b.position).map((o) => {
              const attemptIds = answerIndex.get(q.id)?.get(o.id) ?? [];
              return {
                ...o,
                participants: attemptIds.map(participantFor).sort((x, y) => (x.name ?? x.email ?? "").localeCompare(y.name ?? y.email ?? "")),
              };
            });
            const answered = answeredByQ.get(q.id) ?? new Set<string>();
            const versionAttempts = attemptsByVersion.get(v.id) ?? [];
            const unanswered = versionAttempts.filter((id) => !answered.has(id)).map(participantFor);
            return {
              id: q.id,
              position: q.position,
              prompt: q.prompt,
              dimension: q.dimension,
              tag: q.tag,
              options: opts,
              unanswered,
            };
          });
        return { versionId: v.id, versionTitle: v.title, questions: vQuestions };
      })
      .filter((v) => v.questions.length > 0);

    return {
      org: { id: org.id, name: org.name },
      filters,
      versions: versionsOut,
      totalParticipants: (attempts ?? []).length,
    };
  });
