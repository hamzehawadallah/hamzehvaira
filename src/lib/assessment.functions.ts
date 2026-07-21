import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { computeScores, type AnswerInput, type Dimension, type Tag } from "./scoring";
import { renderAndSendTemplate } from "./email-send.server";

// ---- Anonymous (token-based) assessment flow ----
// All anon access to assessment_attempts/attempt_answers is mediated here so RLS
// can stay strict (auth-only). Every call verifies the report_token.

export const beginAttempt = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z.object({
      versionId: z.string().uuid(),
      name: z.string().min(1).max(200),
      email: z.string().email().max(320),
      organizationId: z.string().uuid().nullable().optional(),
    }).parse(input)
  )
  .handler(async ({ data }) => {
    const { data: ins, error } = await supabaseAdmin
      .from("assessment_attempts")
      .insert({
        version_id: data.versionId,
        status: "in_progress",
        respondent_name: data.name.trim(),
        respondent_email: data.email.trim().toLowerCase(),
        organization_id: data.organizationId ?? null,
      })
      .select("id, report_token")
      .single();
    if (error || !ins) throw new Error(error?.message ?? "Could not start attempt");
    return { attemptId: ins.id, reportToken: ins.report_token! };
  });

async function verifyAttemptToken(attemptId: string, reportToken: string) {
  const { data: attempt, error } = await supabaseAdmin
    .from("assessment_attempts")
    .select("id, report_token, status")
    .eq("id", attemptId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!attempt) throw new Error("Attempt not found");
  if (attempt.report_token !== reportToken) throw new Error("Invalid token");
  return attempt;
}

export const loadAttemptByToken = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z.object({
      attemptId: z.string().uuid(),
      reportToken: z.string().min(8).max(200),
    }).parse(input)
  )
  .handler(async ({ data }) => {
    const attempt = await verifyAttemptToken(data.attemptId, data.reportToken);
    const { data: full } = await supabaseAdmin
      .from("assessment_attempts")
      .select("role_tier, fn_area, sector, ai_exposure, version_id, activity_id")
      .eq("id", data.attemptId)
      .maybeSingle();
    const { data: rows } = await supabaseAdmin
      .from("attempt_answers")
      .select("question_id, option_id")
      .eq("attempt_id", data.attemptId);
    const answers: Record<string, string> = {};
    for (const r of rows ?? []) answers[r.question_id] = r.option_id;
    return {
      status: attempt.status,
      answers,
      versionId: full?.version_id ?? null,
      activityId: full?.activity_id ?? null,
      preamble: {
        role_tier: full?.role_tier ?? null,
        fn_area: full?.fn_area ?? null,
        sector: full?.sector ?? null,
        ai_exposure: full?.ai_exposure ?? null,
      },
    };
  });

export const saveAnswer = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z.object({
      attemptId: z.string().uuid(),
      reportToken: z.string().min(8).max(200),
      questionId: z.string().uuid(),
      optionId: z.string().uuid(),
      score: z.number().nullable().optional(),
    }).parse(input)
  )
  .handler(async ({ data }) => {
    await verifyAttemptToken(data.attemptId, data.reportToken);
    await supabaseAdmin
      .from("attempt_answers")
      .delete()
      .eq("attempt_id", data.attemptId)
      .eq("question_id", data.questionId);
    const { error } = await supabaseAdmin.from("attempt_answers").insert({
      attempt_id: data.attemptId,
      question_id: data.questionId,
      option_id: data.optionId,
      score: data.score ?? null,
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const getReportByToken = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z.object({
      attemptId: z.string().uuid(),
      reportToken: z.string().min(8).max(200),
    }).parse(input)
  )
  .handler(async ({ data }) => {
    const { data: attempt, error } = await supabaseAdmin
      .from("assessment_attempts")
      .select("id, status, completed_at, scores, matrix_cell, maturity_level, role_tier, fn_area, ai_exposure, sector, context_answers, narrative, report_token, respondent_name, respondent_email")
      .eq("id", data.attemptId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!attempt) throw new Error("Report not found");
    if (attempt.report_token !== data.reportToken) throw new Error("Invalid token");
    return { attempt };
  });


export const finalizeAttempt = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z.object({
      attemptId: z.string().uuid(),
      reportToken: z.string().min(8),
      reportBaseUrl: z.string().url().max(500).optional(),
    }).parse(input)
  )
  .handler(async ({ data }) => {
    // Verify attempt + token match (this IS the auth for anonymous flow)
    const { data: attempt, error: aErr } = await supabaseAdmin
      .from("assessment_attempts")
      .select("id, report_token, status, respondent_email, respondent_name, organization_id, role_tier, fn_area, sector, ai_exposure")
      .eq("id", data.attemptId)
      .single();
    if (aErr || !attempt) throw new Error("Attempt not found");
    if (attempt.report_token !== data.reportToken) throw new Error("Invalid token");

    const { data: rows, error: rErr } = await supabaseAdmin
      .from("attempt_answers")
      .select("score, question_id, option_id, questions:question_id(tag, dimension, preamble_key), question_options:option_id(preamble_value)")
      .eq("attempt_id", data.attemptId);
    if (rErr) throw rErr;

    const answers: AnswerInput[] = (rows ?? []).map((r: any) => ({
      tag: r.questions?.tag as Tag,
      dimension: (r.questions?.dimension ?? null) as Dimension | null,
      score: r.score == null ? null : Number(r.score),
    }));

    // Preamble is now stored directly on the attempt row by savePreambleAnswer.
    // Keep a legacy fallback for any attempt whose preamble was answered via the
    // old per-version preamble questions in attempt_answers.
    const preamble: Record<string, string | null> = {
      role_tier: attempt.role_tier ?? null,
      fn_area: attempt.fn_area ?? null,
      sector: attempt.sector ?? null,
      ai_exposure: attempt.ai_exposure ?? null,
    };
    for (const r of rows ?? []) {
      const key = (r as any).questions?.preamble_key;
      const val = (r as any).question_options?.preamble_value;
      if (key && val && !preamble[key]) preamble[key] = val;
    }

    const scores = computeScores(answers);

    const { error: uErr } = await supabaseAdmin
      .from("assessment_attempts")
      .update({
        status: "completed",
        completed_at: new Date().toISOString(),
        scores: scores as any,
        maturity_level: scores.maturity,
        matrix_cell: scores.matrixCell,
        role_tier: (preamble.role_tier as any) ?? null,
        fn_area: preamble.fn_area ?? null,
        ai_exposure: preamble.ai_exposure ?? null,
        sector: preamble.sector ?? null,
      })
      .eq("id", data.attemptId);
    if (uErr) throw uErr;

    // The report link is only worth sending once the AI narrative exists, so
    // generate it here and wait for it before the email goes out. If it fails
    // the report page will retry lazily — but we still hold the email back.
    let narrativeError: string | null = null;
    try {
      const { ensureNarrative } = await import("./narrative.functions");
      await ensureNarrative(data.attemptId, data.reportToken);
    } catch (e: any) {
      narrativeError = e?.message ?? "Narrative generation failed";
      console.error("[finalizeAttempt] narrative generation failed:", narrativeError);
    }

    // Send the participant their individual result email (best-effort)
    let emailSent = false;
    let emailError: string | null = null;
    if (narrativeError) {
      emailError = `Report not ready: ${narrativeError}`;
    } else if (attempt.respondent_email && data.reportBaseUrl) {
      try {
        let orgName = "VCL AI Readiness Assessment";
        if (attempt.organization_id) {
          const { data: org } = await supabaseAdmin
            .from("organizations")
            .select("name")
            .eq("id", attempt.organization_id)
            .maybeSingle();
          if (org?.name) orgName = org.name;
        }
        const base = data.reportBaseUrl.replace(/\/+$/, "");
        const link = `${base}/report/${attempt.id}?t=${encodeURIComponent(attempt.report_token!)}`;
        const r = await renderAndSendTemplate("assessment_result", attempt.respondent_email, {
          respondent_name: attempt.respondent_name ?? "there",
          organization_name: orgName,
          matrix_cell: scores.matrixCell ?? "",
          maturity_level: scores.maturity == null ? "" : String(scores.maturity),
          report_link: link,
        });
        emailSent = r.sent;
        if (!r.sent) emailError = r.reason ?? "Not sent";
      } catch (e: any) {
        emailError = e?.message ?? "Email send failed";
        console.error("[finalizeAttempt] result email failed:", emailError);
      }
    }

    return { ok: true, attemptId: data.attemptId, reportToken: data.reportToken, emailSent, emailError, narrativeError };
  });
