// Pure scoring helpers — usable on both client (preview) and server (canonical).
export type Dimension = "digital" | "behavioural" | "functional" | "creative";
export type Tag = "preamble" | "readiness" | "willingness";

export const DIMENSIONS: Dimension[] = ["digital", "behavioural", "functional", "creative"];

export const DIMENSION_LABEL: Record<Dimension, string> = {
  digital: "Digital",
  behavioural: "Behavioural",
  functional: "Functional",
  creative: "Creative",
};

export type AnswerInput = {
  dimension: Dimension | null;
  tag: Tag;
  score: number | null;
};

export type DimensionScore = {
  dimension: Dimension;
  readiness: number; // 1..4
  willingness: number; // 1..4
  fit: number; // average
};

export type ComputedScores = {
  dimensions: DimensionScore[];
  readiness: number; // overall avg of all readiness Qs (1..4)
  willingness: number; // overall avg of all willingness Qs
  maturity: number; // overall composite (1..4)
  matrixCell: string; // e.g. "Integrated Practitioner" — see MATRIX_CELLS
  band: { readiness: Band; willingness: Band };
};

export type Band = "Low" | "Medium" | "High";

export const bandFor = (v: number): Band => (v < 2.0 ? "Low" : v < 3.0 ? "Medium" : "High");

// 3x3 named matrix per the VAIRA framework.
// Rows = Readiness (capability), Cols = Willingness (intent).
export const MATRIX_CELLS: Record<Band, Record<Band, string>> = {
  Low:    { Low: "Unengaged",         Medium: "Pragmatic User",         High: "Instinctive Adopter"    },
  Medium: { Low: "Hesitant Observer", Medium: "Developing Professional", High: "Confident Operator"    },
  High:   { Low: "Reluctant Expert",  Medium: "Cautious Strategist",    High: "Integrated Practitioner" },
};

export const MATRIX_CELL_DESCRIPTION: Record<string, string> = {
  "Unengaged": "Limited on both fronts — the starting point. Focus on awareness, foundational literacy, and one small first practice.",
  "Pragmatic User": "Uses AI in practice without deeper framework — functional but vulnerable. Add the cognitive layer beneath existing behaviour.",
  "Instinctive Adopter": "High activity without conceptual grounding — most exposed to AI mistakes. Urgent: build framework before scaling activity further.",
  "Hesitant Observer": "Some understanding, minimal engagement — watching others move first. Focus on low-risk first steps to build behavioural confidence.",
  "Developing Professional": "Average across both — steady but undifferentiated. Identify which dimension to deepen first.",
  "Confident Operator": "Active without full framework — risk of advancing without rigour. Build evaluative habits: verification, disclosure, structured judgment.",
  "Reluctant Expert": "Understands AI deeply but does not act on it — barriers are cultural, structural, or risk-related. Remove barriers, not build capability.",
  "Cautious Strategist": "Has the framework, applies it selectively — ready to scale but holding back. Expand the contexts in which AI is used openly.",
  "Integrated Practitioner": "Aligned on insight and practice — equipped to lead others through AI transition. Shift from personal development to organisational influence.",
};

export function computeScores(answers: AnswerInput[]): ComputedScores {
  const dims: DimensionScore[] = DIMENSIONS.map((dim) => {
    const dimAnswers = answers.filter((a) => a.dimension === dim && a.score != null);
    const r = dimAnswers.filter((a) => a.tag === "readiness").map((a) => a.score!);
    const w = dimAnswers.filter((a) => a.tag === "willingness").map((a) => a.score!);
    const readiness = r.length ? r.reduce((s, n) => s + n, 0) / r.length : 0;
    const willingness = w.length ? w.reduce((s, n) => s + n, 0) / w.length : 0;
    return {
      dimension: dim,
      readiness: round2(readiness),
      willingness: round2(willingness),
      fit: round2((readiness + willingness) / 2),
    };
  });

  const allR = answers.filter((a) => a.tag === "readiness" && a.score != null).map((a) => a.score!);
  const allW = answers.filter((a) => a.tag === "willingness" && a.score != null).map((a) => a.score!);
  const readiness = allR.length ? allR.reduce((s, n) => s + n, 0) / allR.length : 0;
  const willingness = allW.length ? allW.reduce((s, n) => s + n, 0) / allW.length : 0;
  const maturity = (readiness + willingness) / 2;
  const rB = bandFor(readiness);
  const wB = bandFor(willingness);

  return {
    dimensions: dims,
    readiness: round2(readiness),
    willingness: round2(willingness),
    maturity: round2(maturity),
    matrixCell: MATRIX_CELLS[rB][wB],
    band: { readiness: rB, willingness: wB },
  };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
