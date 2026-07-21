import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { generateText, Output } from "ai";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { getAiModel } from "./ai-model.server";
import { DIMENSION_LABEL, MATRIX_CELL_DESCRIPTION, type ComputedScores } from "./scoring";
import { lookupBenchmark } from "./benchmarks.functions";


const NarrativeSchema = z.object({
  headline: z.string().describe("One plain sentence (max 14 words) summing up where this person stands. Everyday words only."),
  intro: z.string().describe("Two short paragraphs (3-4 sentences each) explaining the overall result in plain English. Name the profile and say what it means. Short sentences, no jargon, no filler."),
  dimensions: z.array(z.object({
    dimension: z.enum(["digital", "behavioural", "functional", "creative"]),
    commentary: z.string().describe("2-3 short, plain-English sentences on what this person's readiness and willingness scores mean for this area."),
  })).length(4),
  matrix_interpretation: z.string().describe("3-4 short, plain-English sentences on what this profile means day to day for someone in this role, function and sector."),
  recommendations: z.array(z.object({
    title: z.string().describe("A short instruction starting with a verb, max 8 words. Plain words."),
    body: z.string().describe("1-2 plain sentences: what to do, and what it should change."),
  })).min(3).max(5).describe("3-5 clear next steps in the order they should be taken. Specific and practical, not generic advice."),
});

export type Narrative = z.infer<typeof NarrativeSchema>;

/**
 * Generate (or return the cached) narrative for an attempt.
 * Callable directly on the server — finalizeAttempt awaits this before it
 * emails the participant their report link, so the link never lands on an
 * empty report.
 */
export async function ensureNarrative(attemptId: string, reportToken: string): Promise<Narrative> {
    const { data: attempt, error } = await supabaseAdmin
      .from("assessment_attempts")
      .select("id, report_token, scores, matrix_cell, maturity_level, role_tier, fn_area, ai_exposure, sector, context_answers, narrative")
      .eq("id", attemptId)
      .single();
    if (error || !attempt) throw new Error("Attempt not found");
    if (attempt.report_token !== reportToken) throw new Error("Invalid token");

    // Return cached narrative if already generated
    if (attempt.narrative) return attempt.narrative as Narrative;
    if (!attempt.scores) throw new Error("Scores not computed yet");
    const model = await getAiModel();


    const scores = attempt.scores as ComputedScores;
    const dimLines = scores.dimensions
      .map((d) => `- ${DIMENSION_LABEL[d.dimension]}: readiness ${d.readiness.toFixed(2)}, willingness ${d.willingness.toFixed(2)}, composite ${d.fit.toFixed(2)}`)
      .join("\n");

    // Fetch matching benchmark via the configured benchmark axes (version-scoped axes_key lookup)
    // and compute its overall = avg of 4 dim readiness scores.
    let benchmarkOverall = "unavailable";
    let benchmarkLines = "- Benchmark not available for this combination.";
    let benchmarkDelta = "n/a";
    const attemptAxes: Record<string, string> = {
      ...((attempt.context_answers ?? {}) as Record<string, string>),
      ...(attempt.role_tier ? { role_tier: attempt.role_tier as string } : {}),
      ...(attempt.fn_area ? { fn_area: attempt.fn_area as string } : {}),
      ...(attempt.sector ? { sector: attempt.sector as string } : {}),
    };
    const bench = await lookupBenchmark(attemptAxes);
    if (bench) {
      const vals = [bench.digital_readiness, bench.behavioural_readiness, bench.functional_readiness, bench.creative_readiness]
        .filter((v): v is number => typeof v === "number");
      if (vals.length) {
        const avg = vals.reduce((s, n) => s + n, 0) / vals.length;
        benchmarkOverall = avg.toFixed(2);
        benchmarkDelta = (scores.maturity - avg).toFixed(2);
        benchmarkLines = [
          `- Digital benchmark: ${bench.digital_readiness?.toFixed(2) ?? "—"}`,
          `- Behavioural benchmark: ${bench.behavioural_readiness?.toFixed(2) ?? "—"}`,
          `- Functional benchmark: ${bench.functional_readiness?.toFixed(2) ?? "—"}`,
          `- Creative benchmark: ${bench.creative_readiness?.toFixed(2) ?? "—"}`,
        ].join("\n");
      }
    }

    const { loadPromptTemplate, renderTemplate } = await import("./prompts.functions");
    const tpl = await loadPromptTemplate("narrative");
    const prompt = renderTemplate(tpl, {
      role_tier: attempt.role_tier ?? "unspecified",
      fn_area: attempt.fn_area ?? "unspecified",
      sector: attempt.sector ?? "unspecified",
      ai_exposure: attempt.ai_exposure ?? "unspecified",
      maturity: scores.maturity.toFixed(2),
      readiness: scores.readiness.toFixed(2),
      readiness_band: scores.band.readiness,
      willingness: scores.willingness.toFixed(2),
      willingness_band: scores.band.willingness,
      matrix_cell: scores.matrixCell,
      matrix_description: MATRIX_CELL_DESCRIPTION[scores.matrixCell] ?? "",
      dim_lines: dimLines,
      benchmark_overall: benchmarkOverall,
      benchmark_lines: benchmarkLines,
      benchmark_delta: benchmarkDelta,
    });

    const { experimental_output } = await generateText({
      model,
      experimental_output: Output.object({ schema: NarrativeSchema }),
      prompt,
    });

    const narrative = experimental_output as Narrative;

    await supabaseAdmin
      .from("assessment_attempts")
      .update({ narrative: narrative as any })
      .eq("id", attemptId);

    return narrative;
}

export const generateNarrative = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z.object({
      attemptId: z.string().uuid(),
      reportToken: z.string().min(8),
    }).parse(input)
  )
  .handler(async ({ data }): Promise<{ narrative: Narrative }> => {
    return { narrative: await ensureNarrative(data.attemptId, data.reportToken) };
  });
