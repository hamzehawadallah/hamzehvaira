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

/** Canonical meaning of each of the 4 VAIRA domains. Drives report analysis. */
export const DIMENSION_DESCRIPTION: Record<Dimension, string> = {
  digital: "AI literacy and critical evaluation of AI outputs",
  behavioural: "Accountability, disclosure, and workplace AI culture",
  functional: "Role evolution, workflow redesign, and value articulation",
  creative: "Judgment, ambiguity tolerance, and higher-order reasoning with AI",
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
  "Unengaged": "Little knowledge and little use so far — this is the starting point. Learn the basics, then try one small, safe experiment.",
  "Pragmatic User": "Uses AI, but without much understanding of how it works. Build the understanding behind the habit.",
  "Instinctive Adopter": "Uses AI a lot, with little grounding — most likely to be caught out by AI errors. Build understanding before doing more.",
  "Hesitant Observer": "Understands some of it, but rarely uses it — waiting for others to move first. Start with low-risk steps to build confidence.",
  "Developing Professional": "Steady across the board, with no clear strength yet. Pick one area to go deeper in.",
  "Confident Operator": "Very active, still filling gaps in understanding. Build habits of checking the output, being open about AI use, and judging results carefully.",
  "Reluctant Expert": "Knows AI well but rarely uses it — something is getting in the way: culture, process, or risk. Remove the blockers rather than add training.",
  "Cautious Strategist": "Understands AI and uses it selectively — ready to do more, but holding back. Widen where AI is used openly.",
  "Integrated Practitioner": "Understanding and practice line up — ready to lead. Shift from personal skill to helping others.",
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
