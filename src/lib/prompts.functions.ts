import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { DIMENSIONS, DIMENSION_LABEL, DIMENSION_DESCRIPTION } from "./scoring";

export type PromptKey = "benchmark" | "narrative" | "org_narrative";

/**
 * The canonical definition of the 4 domains, injected verbatim into every
 * prompt so the model analyses each domain against what it actually measures.
 */
const DOMAIN_BLOCK = [
  `THE 4 DOMAINS — what each one measures`,
  `Analyse every domain strictly against the definition below. Never widen a domain beyond it, and never comment on a domain using another domain's meaning.`,
  ...DIMENSIONS.map((d) => `- ${DIMENSION_LABEL[d]} — ${DIMENSION_DESCRIPTION[d]}.`),
].join("\n");

export type PromptMeta = {
  key: PromptKey;
  title: string;
  description: string;
  variables: { name: string; description: string }[];
  default: string;
};

export const PROMPT_DEFS: Record<PromptKey, PromptMeta> = {
  benchmark: {
    key: "benchmark",
    title: "Benchmark matrix cell",
    description:
      "Generates the expected readiness scores per dimension for one role × function × sector cell.",
    variables: [
      { name: "role_label", description: "Human label of the role tier" },
      { name: "fn_label", description: "Human label of the function area" },
      { name: "sector_label", description: "Human label of the sector" },
    ],
    default: [
      `You are VCL AI Readiness Assessment, an AI-readiness benchmarking analyst. Estimate the EXPECTED capability today of a typical person at this intersection, calibrated to a global cross-organisation baseline.`,
      ``,
      `INTERSECTION`,
      `- Role tier: {{role_label}}`,
      `- Function area: {{fn_label}}`,
      `- Sector: {{sector_label}}`,
      ``,
      DOMAIN_BLOCK,
      `Rate each domain on the 1.00–4.00 readiness scale.`,
      ``,
      `SCALE BANDS`,
      `- 1.00–1.99 Low — limited capability, mostly unaware or unpractised.`,
      `- 2.00–2.99 Medium — some exposure, inconsistent application.`,
      `- 3.00–4.00 High — fluent, repeatable, integrated into the work.`,
      ``,
      `RULES`,
      `- Reflect today's REAL average, not aspiration. Most cells should land 2.0–3.2.`,
      `- Differentiate dimensions: a typical Finance executive in financial services is usually stronger Functional than Creative.`,
      `- Be specific in rationale. Reference sector dynamics, regulatory context, or function-specific AI adoption when relevant.`,
      `- No marketing language. No emojis. Decimal scores OK (e.g. 2.7).`,
    ].join("\n"),
  },
  narrative: {
    key: "narrative",
    title: "Individual report narrative",
    description: "Generates the per-respondent diagnostic report.",
    variables: [
      { name: "role_tier", description: "Respondent role tier (or 'unspecified')" },
      { name: "fn_area", description: "Respondent function area" },
      { name: "sector", description: "Respondent sector" },
      { name: "ai_exposure", description: "Respondent AI exposure level" },
      { name: "maturity", description: "Overall maturity score" },
      { name: "readiness", description: "Overall readiness score" },
      { name: "readiness_band", description: "Readiness band (Low/Medium/High)" },
      { name: "willingness", description: "Overall willingness score" },
      { name: "willingness_band", description: "Willingness band" },
      { name: "matrix_cell", description: "Matrix cell name (one of the 9 VAIRA profiles)" },
      { name: "matrix_description", description: "Matrix cell diagnostic + recommended direction" },
      { name: "dim_lines", description: "Per-dimension readiness/willingness/composite lines" },
      { name: "benchmark_overall", description: "Average of benchmark readiness scores across the 4 dimensions for this role × function × sector" },
      { name: "benchmark_lines", description: "Per-dimension benchmark readiness scores for this role × function × sector" },
      { name: "benchmark_delta", description: "Respondent's overall maturity minus benchmark overall (positive = above benchmark)" },
    ],
    default: [
      `You are VAIRA (VCL AI Readiness Assessment), an AI readiness diagnostic. Generate a calibrated individual report.`,
      `Tone: professional, calm and specific — like a trusted advisor explaining results in a meeting.`,
      ``,
      `HOW TO WRITE`,
      `- Use plain English. A busy reader with no AI background should understand every sentence on first read.`,
      `- Keep sentences short — around 15-20 words. One idea per sentence.`,
      `- Choose the simpler word: "use" not "utilise", "help" not "facilitate", "start" not "commence", "show" not "demonstrate", "about" not "regarding".`,
      `- Avoid consulting filler: leverage, synergy, holistic, paradigm, robust, unlock, at scale, going forward, best-in-class.`,
      `- Write in the active voice. Say who does what.`,
      `- Explain a term the first time you use it, in a few plain words.`,
      `- Be direct and factual. No marketing language, no hype, no emojis, no filler bullets.`,
      ``,
      DOMAIN_BLOCK,
      ``,
      `VAIRA FRAMEWORK — 9-CELL TYPOLOGY (Readiness × Willingness)`,
      `Use ONLY these profile names — never invent or substitute others:`,
      `- Unengaged (Low R × Low W) — little knowledge and little use so far. Start with the basics and one small, safe experiment.`,
      `- Pragmatic User (Low R × Mid W) — uses AI, but without much understanding of how it works. Build the understanding behind the habit.`,
      `- Instinctive Adopter (Low R × High W) — uses AI a lot, with little grounding. Most likely to be caught out by AI errors. Build understanding before doing more.`,
      `- Hesitant Observer (Mid R × Low W) — understands some of it, but rarely uses it. Needs low-risk first steps to build confidence.`,
      `- Developing Professional (Mid R × Mid W) — steady across the board, with no clear strength yet. Pick one area to go deeper in.`,
      `- Confident Operator (Mid R × High W) — very active, still filling gaps in understanding. Build habits of checking work, being open about AI use, and judging output carefully.`,
      `- Reluctant Expert (High R × Low W) — knows AI well but rarely uses it. Something is getting in the way: culture, process, or risk. Remove the blockers rather than add training.`,
      `- Cautious Strategist (High R × Mid W) — understands AI and uses it selectively. Ready to do more, but holding back. Widen where AI is used openly.`,
      `- Integrated Practitioner (High R × High W) — understanding and practice line up. Ready to lead. Shift from personal skill to helping others.`,
      ``,
      `RESPONDENT CONTEXT`,
      `- Role tier: {{role_tier}}`,
      `- Function: {{fn_area}}`,
      `- Sector: {{sector}}`,
      `- AI exposure to date: {{ai_exposure}}`,
      ``,
      `SCORES (1.00–4.00 scale)`,
      `- Overall maturity: {{maturity}}`,
      `- Overall readiness: {{readiness}} ({{readiness_band}})`,
      `- Overall willingness: {{willingness}} ({{willingness_band}})`,
      `- Matrix cell: {{matrix_cell}} — {{matrix_description}}`,
      ``,
      `BENCHMARK (expected average for {{role_tier}} · {{fn_area}} · {{sector}})`,
      `- Benchmark overall maturity: {{benchmark_overall}}`,
      `- Respondent vs benchmark delta: {{benchmark_delta}} (positive = above benchmark)`,
      `{{benchmark_lines}}`,
      ``,
      `PER-DIMENSION (respondent)`,
      `{{dim_lines}}`,
      ``,
      `Write the report to the respondent, using "you" and "your". Always name their profile exactly as listed above. In the intro, say plainly whether their overall score sits above or below the {{benchmark_overall}} benchmark for people in similar roles. Quote the actual numbers rather than speaking in general terms.`,
      `For each domain, write the commentary about what that domain measures — not about AI use in general. Digital is about how well they read and challenge AI output. Behavioural is about owning the result, saying when AI was used, and the norms around them at work. Functional is about how their role, workflows and the value they explain are changing. Creative is about judgement, working without a clear answer, and thinking above the tool. Tie the recommendations back to the domains that are weakest.`,
    ].join("\n"),
  },
  org_narrative: {
    key: "org_narrative",
    title: "Organisation cohort narrative",
    description: "Generates the cohort-level report for an organisation.",
    variables: [
      { name: "org_name", description: "Organisation name" },
      { name: "org_sector", description: "Sector suffix (e.g. ' — Healthcare') or empty" },
      { name: "n", description: "Respondents in current cohort" },
      { name: "n_total", description: "Total completed respondents" },
      { name: "filter_desc", description: "Description of any filters applied" },
      { name: "readiness_mean", description: "Mean readiness" },
      { name: "readiness_median", description: "Median readiness" },
      { name: "willingness_mean", description: "Mean willingness" },
      { name: "willingness_median", description: "Median willingness" },
      { name: "maturity_mean", description: "Mean maturity" },
      { name: "maturity_median", description: "Median maturity" },
      { name: "dim_lines", description: "Per-dimension cohort lines" },
      { name: "matrix_lines", description: "Matrix cell distribution lines" },
      { name: "role_lines", description: "Role-tier breakdown lines" },
      { name: "fn_lines", description: "Function-area breakdown lines" },
    ],
    default: [
      `You are VCL AI Readiness Assessment, an organisational AI readiness diagnostic. Produce a calibrated cohort report for an organisation.`,
      `Tone: professional, calm and specific — like a trusted advisor briefing a leadership team.`,
      ``,
      `HOW TO WRITE`,
      `- Use plain English. A busy executive with no AI background should understand every sentence on first read.`,
      `- Keep sentences short — around 15-20 words. One idea per sentence.`,
      `- Choose the simpler word: "use" not "utilise", "help" not "facilitate", "start" not "commence", "show" not "demonstrate".`,
      `- Avoid consulting filler: leverage, synergy, holistic, paradigm, robust, unlock, at scale, going forward, best-in-class.`,
      `- Write in the active voice. Say who does what.`,
      `- Explain a term the first time you use it, in a few plain words.`,
      `- Be direct and factual. No marketing language, no hype, no emojis.`,
      ``,
      DOMAIN_BLOCK,
      ``,
      `ORGANISATION: {{org_name}}{{org_sector}}`,
      `Respondents in cohort: {{n}} of {{n_total}} total completed.`,
      `{{filter_desc}}`,
      ``,
      `OVERALL (0-4 scale)`,
      `- Readiness mean {{readiness_mean}} (median {{readiness_median}})`,
      `- Willingness mean {{willingness_mean}} (median {{willingness_median}})`,
      `- Maturity mean {{maturity_mean}} (median {{maturity_median}})`,
      ``,
      `PER DIMENSION`,
      `{{dim_lines}}`,
      ``,
      `MATRIX DISTRIBUTION (count per cell)`,
      `{{matrix_lines}}`,
      ``,
      `ROLE TIER BREAKDOWN`,
      `{{role_lines}}`,
      ``,
      `FUNCTION AREA BREAKDOWN`,
      `{{fn_lines}}`,
      ``,
      `Write for the organisation's leadership. Quote the actual numbers and say what they mean in practice. Do not invent respondent names.`,
      `When you discuss a domain, interpret it strictly as defined above: Digital = AI literacy and critical evaluation of output; Behavioural = accountability, disclosure and AI culture; Functional = role evolution, workflow redesign and value articulation; Creative = judgement, ambiguity tolerance and higher-order reasoning. A low score in a domain means a gap in those specific things, and the actions you propose should address them.`,
    ].join("\n"),
  },
};

export function renderTemplate(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, k) => {
    const v = vars[k];
    return v === undefined || v === null ? "" : String(v);
  });
}

/** Internal — used by generators. Loads custom template from DB or falls back to default. */
export async function loadPromptTemplate(key: PromptKey): Promise<string> {
  const { data } = await supabaseAdmin
    .from("ai_prompts")
    .select("template")
    .eq("key", key)
    .maybeSingle();
  return (data?.template as string | undefined) ?? PROMPT_DEFS[key].default;
}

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

const PromptKeySchema = z.enum(["benchmark", "narrative", "org_narrative"]);

export const listPrompts = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertSuperAdmin(context.userId);
    const { data, error } = await supabaseAdmin
      .from("ai_prompts")
      .select("key, template, updated_at");
    if (error) throw new Error(error.message);
    const overrides = new Map((data ?? []).map((r) => [r.key, r]));
    const prompts = (Object.keys(PROMPT_DEFS) as PromptKey[]).map((k) => {
      const def = PROMPT_DEFS[k];
      const o = overrides.get(k);
      return {
        key: def.key,
        title: def.title,
        description: def.description,
        variables: def.variables,
        defaultTemplate: def.default,
        template: (o?.template as string | undefined) ?? def.default,
        isCustom: Boolean(o),
        updated_at: (o?.updated_at as string | undefined) ?? null,
      };
    });
    return { prompts };
  });

export const upsertPrompt = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({
      key: PromptKeySchema,
      template: z.string().min(10).max(20000),
    }).parse(input)
  )
  .handler(async ({ data, context }) => {
    await assertSuperAdmin(context.userId);
    const { error } = await supabaseAdmin
      .from("ai_prompts")
      .upsert({
        key: data.key,
        template: data.template,
        updated_at: new Date().toISOString(),
        updated_by: context.userId,
      });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const resetPrompt = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ key: PromptKeySchema }).parse(input))
  .handler(async ({ data, context }) => {
    await assertSuperAdmin(context.userId);
    const { error } = await supabaseAdmin.from("ai_prompts").delete().eq("key", data.key);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
