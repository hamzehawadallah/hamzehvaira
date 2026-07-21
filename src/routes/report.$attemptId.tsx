import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { getReportByToken } from "@/lib/assessment.functions";
import {
  DIMENSIONS,
  DIMENSION_LABEL,
  MATRIX_CELLS,
  MATRIX_CELL_DESCRIPTION,
  type Band,
  type ComputedScores,
} from "@/lib/scoring";
import { generateNarrative, type Narrative } from "@/lib/narrative.functions";
import { getBenchmarkAxes, getBenchmarkFor, benchmarkToMap, type Benchmark } from "@/lib/benchmarks.functions";
import vairaLogoWhite from "@/assets/vaira-logo-white.png";
import vairaLogo from "@/assets/vaira-logo.png";
import { FactsCarousel } from "@/components/facts-carousel";

const NAV_SECTIONS: { id: string; label: string }[] = [
  { id: "summary", label: "Summary" },
  { id: "maturity", label: "Maturity" },
  { id: "posture", label: "Posture" },
  { id: "fit", label: "Fit" },
  { id: "commentary", label: "Commentary" },
  { id: "actions", label: "Actions" },
  { id: "next-steps", label: "Next Steps" },
];

function ReportHeader() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <>
      <header className="vcl-report-header vcl-no-print">
        <div className="vcl-container vcl-report-header-inner">
          <Link to="/" className="vcl-report-brand" aria-label="VAIRA home" onClick={() => setOpen(false)}>
            <img src={vairaLogo} alt="VAIRA" />
          </Link>
          <nav className="vcl-report-nav vcl-report-nav-desktop" aria-label="Report sections">
            {NAV_SECTIONS.map((s) => (
              <a key={s.id} href={`#${s.id}`} className="vcl-report-nav-link">{s.label}</a>
            ))}
          </nav>
          <button
            type="button"
            className="vcl-hamburger"
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
            aria-controls="vcl-mobile-drawer"
            onClick={() => setOpen((v) => !v)}
          >
            <span className={`vcl-hamburger-bar ${open ? "is-open-1" : ""}`} />
            <span className={`vcl-hamburger-bar ${open ? "is-open-2" : ""}`} />
            <span className={`vcl-hamburger-bar ${open ? "is-open-3" : ""}`} />
          </button>
        </div>
      </header>

      {/* Mobile drawer — rendered outside <header> so position:fixed escapes the
          header's backdrop-filter containing block */}
      <div
        className={`vcl-drawer-overlay ${open ? "is-open" : ""}`}
        onClick={() => setOpen(false)}
        aria-hidden="true"
      />
      <aside
        id="vcl-mobile-drawer"
        className={`vcl-drawer ${open ? "is-open" : ""}`}
        aria-hidden={!open}
      >
        <div className="vcl-drawer-head">
          <img src={vairaLogo} alt="VAIRA" />
          <button
            type="button"
            className="vcl-drawer-close"
            aria-label="Close menu"
            onClick={() => setOpen(false)}
          >
            ×
          </button>
        </div>
        <nav className="vcl-drawer-nav" aria-label="Report sections (mobile)">
          {NAV_SECTIONS.map((s, i) => (
            <a
              key={s.id}
              href={`#${s.id}`}
              className="vcl-drawer-link"
              onClick={() => setOpen(false)}
            >
              <span className="vcl-drawer-num">{String(i + 1).padStart(2, "0")}</span>
              <span className="vcl-drawer-label">{s.label}</span>
              <span className="vcl-drawer-arrow" aria-hidden="true">→</span>
            </a>
          ))}
        </nav>
        <div className="vcl-drawer-foot">
          <span className="vcl-mono-tag">VCL · AI READINESS</span>
        </div>
      </aside>
    </>
  );
}

export const Route = createFileRoute("/report/$attemptId")({
  validateSearch: (s: Record<string, unknown>) => ({ t: (s.t as string) || "" }),
  head: () => ({ meta: [{ title: "Individual readiness report — VCL" }] }),
  component: ReportPage,
});

type Attempt = {
  id: string;
  status: string;
  completed_at: string | null;
  scores: ComputedScores | null;
  matrix_cell: string | null;
  maturity_level: number | null;
  role_tier: string | null;
  fn_area: string | null;
  ai_exposure: string | null;
  sector: string | null;
  context_answers: Record<string, string> | null;
  narrative: Narrative | null;
  respondent_name: string | null;
  respondent_email: string | null;
};

function ReportPage() {
  const { attemptId } = Route.useParams();
  const { t: token } = Route.useSearch();
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [narrative, setNarrative] = useState<Narrative | null>(null);
  const [narrativeStatus, setNarrativeStatus] = useState<"idle" | "generating" | "ready" | "error">("idle");
  const [narrativeError, setNarrativeError] = useState<string | null>(null);
  const [benchmark, setBenchmark] = useState<Benchmark | null>(null);
  const [axes, setAxes] = useState<Array<{ key: string; label: string }> | null>(null);
  const [revealed, setRevealed] = useState(false);
  const genNarrative = useServerFn(generateNarrative);
  const fetchBenchmark = useServerFn(getBenchmarkFor);
  const fetchAxes = useServerFn(getBenchmarkAxes);
  const fetchReport = useServerFn(getReportByToken);

  useEffect(() => {
    if (!token) {
      setError("Report not found or link expired");
      return;
    }
    (async () => {
      try {
        const r = await fetchReport({ data: { attemptId, reportToken: token } });
        const data = r.attempt;
        setAttempt(data as Attempt);
        if (data.narrative) {
          setNarrative(data.narrative as Narrative);
          setNarrativeStatus("ready");
          setRevealed(true);
        }
      } catch (e: any) {
        setError(e?.message ?? "Report not found or link expired");
      }
    })();
  }, [attemptId, token]);

  useEffect(() => {
    if (!attempt || !attempt.scores || narrative || narrativeStatus !== "idle" || !token) return;
    setNarrativeStatus("generating");
    genNarrative({ data: { attemptId, reportToken: token } })
      .then((r) => {
        setNarrative(r.narrative);
        setNarrativeStatus("ready");
      })
      .catch((e) => {
        setNarrativeError(e?.message ?? "Failed to generate narrative");
        setNarrativeStatus("error");
      });
  }, [attempt, attemptId, token, narrative, narrativeStatus, genNarrative]);

  // Load AI-generated benchmark for this combo
  useEffect(() => {
    if (!attempt) return;
    fetchBenchmark({ data: {
      ...(attempt.role_tier ? { role_tier: attempt.role_tier } : {}),
      ...(attempt.fn_area ? { fn_area: attempt.fn_area } : {}),
      ...(attempt.sector ? { sector: attempt.sector } : {}),
      axes: attempt.context_answers ?? {},
    }})
      .then((r) => setBenchmark(r.benchmark))
      .catch(() => {/* benchmark optional */});
  }, [attempt, fetchBenchmark]);

  // Which context variables are flagged as benchmark axes — drives the masthead chips
  useEffect(() => {
    fetchAxes()
      .then((r) => setAxes(r.axes.map((a) => ({ key: a.key, label: a.label }))))
      .catch(() => {/* fall back to the default facets */});
  }, [fetchAxes]);

  if (error) {
    return (
      <div className="vcl-report min-h-screen">
        <main className="vcl-container vcl-section">
          <p className="vcl-mono text-sm" style={{ color: "var(--vcl-red)" }}>{error}</p>
          <Link to="/" className="vcl-btn-ghost vcl-btn mt-6">← Back to home</Link>
        </main>
      </div>
    );
  }
  if (narrativeStatus === "error") {
    return (
      <div className="vcl-report min-h-screen">
        <main className="vcl-container vcl-section">
          <p className="vcl-mono text-sm" style={{ color: "var(--vcl-red)" }}>
            {narrativeError ?? "Failed to generate narrative"}
          </p>
          <Link to="/" className="vcl-btn-ghost vcl-btn mt-6">← Back to home</Link>
        </main>
      </div>
    );
  }
  if (!attempt || !attempt.scores || !narrative || narrativeStatus !== "ready" || !revealed) {
    const isReady = narrativeStatus === "ready" && !!narrative && !!attempt?.scores;
    const msg = isReady
      ? "Your results are ready."
      : narrativeStatus === "generating"
        ? "Generating your report… This usually takes a few seconds while we calibrate your diagnostic against the benchmark for your role, function and sector."
        : "Compiling your diagnostic… This usually takes a few seconds while we calibrate your diagnostic against the benchmark for your role, function and sector.";
    return (
      <div className="vcl-report min-h-screen flex items-center justify-center">
        <main className="vcl-container text-center flex flex-col items-center" style={{ padding: "48px 24px" }}>
          {isReady ? (
            <div className="vcl-eyebrow" style={{ color: "var(--vcl-accent, #16a34a)" }}>READY</div>
          ) : (
            <div className="vcl-spinner" aria-hidden="true" />
          )}
          {!isReady && <div className="vcl-eyebrow mt-8">PLEASE WAIT</div>}
          <h2 className="vcl-h2 mt-3" style={{ maxWidth: 560 }}>
            {isReady ? (
              <>
                <span className="vcl-emph-light">Your results are </span>
                <span className="vcl-emph-bold">ready.</span>
              </>
            ) : (
              <>
                <span className="vcl-emph-light">We are generating </span>
                <span className="vcl-emph-bold">your report.</span>
              </>
            )}
          </h2>
          {!isReady && (
            <p className="vcl-lede vcl-muted mt-4" style={{ maxWidth: 520 }}>
              {msg}
            </p>
          )}

          <FactsCarousel />
          {isReady && (
            <button
              type="button"
              className="vcl-btn vcl-btn-primary mt-8"
              onClick={() => setRevealed(true)}
            >
              Show results →
            </button>
          )}
        </main>
      </div>
    );
  }

  const s = attempt.scores;
  const completedDate = attempt.completed_at
    ? new Date(attempt.completed_at).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" })
    : "—";
  const subjectName = attempt.respondent_name || attempt.respondent_email || "you";

  const level =
    s.maturity < 1.5 ? { key: "beginner", label: "Beginner" }
    : s.maturity < 2.5 ? { key: "explorer", label: "Explorer" }
    : s.maturity < 3.5 ? { key: "practitioner", label: "Practitioner" }
    : { key: "leader", label: "Leader" };

  // Fallback ideal per role tier when no benchmark exists for this combo
  const ROLE_IDEAL_FALLBACK: Record<string, Record<string, number>> = {
    executive:             { digital: 3.0, behavioural: 3.1, functional: 3.4, creative: 3.0 },
    senior_leader:         { digital: 2.9, behavioural: 3.0, functional: 3.2, creative: 2.9 },
    individual_contributor:{ digital: 2.6, behavioural: 2.6, functional: 2.6, creative: 2.6 },
  };
  const fallback = ROLE_IDEAL_FALLBACK[attempt.role_tier ?? ""] ?? { digital: 2.5, behavioural: 2.5, functional: 2.5, creative: 2.5 };
  const benchmarkMap = benchmarkToMap(benchmark);
  const ideal: Record<string, number> = {
    digital: benchmarkMap.digital ?? fallback.digital,
    behavioural: benchmarkMap.behavioural ?? fallback.behavioural,
    functional: benchmarkMap.functional ?? fallback.functional,
    creative: benchmarkMap.creative ?? fallback.creative,
  };
  // Overall benchmark = average of the 4 benchmark readiness scores (when a real benchmark exists).
  const benchVals = [benchmarkMap.digital, benchmarkMap.behavioural, benchmarkMap.functional, benchmarkMap.creative]
    .filter((v): v is number => typeof v === "number");
  const benchmarkOverall: number | null = benchVals.length
    ? benchVals.reduce((a, b) => a + b, 0) / benchVals.length
    : null;


  const dims = s.dimensions.map((d) => ({
    ...d,
    idealVal: ideal[d.dimension] ?? 2.5,
    delta: d.fit - (ideal[d.dimension] ?? 2.5),
  }));


  return (
    <div className="vcl-report min-h-screen">
      {/* Sticky report header */}
      <ReportHeader />


      {/* Masthead */}
      <section id="top" className="vcl-masthead">
        {/* Decorative grid backdrop */}
        <div className="vcl-masthead-bg" aria-hidden="true" />
        <div className="vcl-container vcl-masthead-inner">
          <div className="vcl-masthead-top">
            <div className="vcl-eyebrow vcl-masthead-eyebrow">
              <span className="vcl-masthead-bullet" aria-hidden="true" />
              VCL AI READINESS · INDIVIDUAL DIAGNOSTIC
            </div>
            <Link to="/" className="vcl-btn vcl-btn-ghost vcl-no-print">← Home</Link>
          </div>

          <div className="vcl-masthead-grid">
            <div className="vcl-masthead-headline">
              <h1 className="vcl-h1 mt-4">
                <span className="vcl-emph-light">Prepared for </span>
                <span className="vcl-emph-bold">{subjectName}.</span>
              </h1>
              <div className="vcl-rule-red" aria-hidden="true" />
              <p className="vcl-lede mt-4" style={{ maxWidth: 640 }}>
                Issued {completedDate}. Confidential to the named recipient.
              </p>
            </div>

            {/* Score medallion */}
            <div className="vcl-masthead-medallion" aria-hidden="true">
              <div className="vcl-medallion-frame">
                <div className="vcl-medallion-eyebrow">MATURITY · 1.00–4.00</div>
                <div className="vcl-medallion-score vcl-tnum">{s.maturity.toFixed(2)}</div>
                <div className="vcl-medallion-divider" />
                <div className="vcl-medallion-label">{level.label}</div>
                <div className="vcl-medallion-cell">{s.matrixCell}</div>
              </div>
            </div>
          </div>

          {/* KV facets as bordered chips — one per context variable flagged as a benchmark axis */}
          <div className="vcl-masthead-facets">
            {(axes ?? DEFAULT_FACET_AXES)
              .map((a) => ({ key: a.key, value: axisValue(attempt, a.key) }))
              .filter((a) => !!a.value)
              .map((a) => (
                <Facet key={a.key} k={facetLabel(a.key)} v={a.value!.replace(/_/g, " ")} />
              ))}
          </div>
        </div>
      </section>


      {/* Executive summary */}
      <section id="summary" className="vcl-section-tight">

        <div className="vcl-container">
          <div className="grid gap-12" style={{ gridTemplateColumns: "1.4fr 1fr" }}>
            <div>
              <div className="vcl-eyebrow">EXECUTIVE SUMMARY</div>
              <p className="vcl-lede mt-4">
                <span className="vcl-emph-light">The diagnostic positions this profile as </span>
                <span className="vcl-emph-bold">{s.matrixCell}</span>
                <span className="vcl-emph-light">— a {level.label.toLowerCase()}-tier posture in which measured Readiness and observed Willingness jointly describe how the respondent currently engages with AI in the flow of work.</span>
              </p>
              {narrative?.intro && (
                <p className="mt-5" style={{ maxWidth: 720, color: "var(--vcl-fg2)" }}>
                  {narrative.intro.split(/\n\n+/)[0]}
                </p>
              )}
            </div>
            <div className="vcl-panel-paper" style={{ padding: 28 }}>
              <div className="vcl-eyebrow">HEADLINE INDICATORS</div>
              <div className="vcl-kv mt-3"><span className="k">MATURITY</span><span className="v vcl-mono">{level.label} · {s.maturity.toFixed(2)}</span></div>
              <div className="vcl-kv"><span className="k">POSITION</span><span className="v vcl-mono">{s.matrixCell}</span></div>
              <div className="vcl-kv"><span className="k">READINESS BAND</span><span className="v vcl-mono">{s.band.readiness}</span></div>
              <div className="vcl-kv"><span className="k">WILLINGNESS BAND</span><span className="v vcl-mono">{s.band.willingness}</span></div>
              <div className="vcl-kv"><span className="k">LEADING STRENGTH</span><span className="v">{[...dims].sort((a, b) => b.fit - a.fit)[0].dimension.replace(/_/g, " ")}</span></div>
              <div className="vcl-kv"><span className="k">PRIORITY GAP</span><span className="v">{[...dims].sort((a, b) => a.fit - b.fit)[0].dimension.replace(/_/g, " ")}</span></div>
            </div>
          </div>
        </div>
      </section>

      {/* LAYER 01 — Headline level */}
      <section id="maturity" className="vcl-section-tight">

        <div className="vcl-container">
          <div className="vcl-section-head">
            <div>
              <div className="vcl-eyebrow">LAYER 01 · OVERALL MATURITY</div>
              <h2 className="vcl-h2 mt-3">
                <span className="vcl-emph-light">Headline level of AI maturity </span>
                <span className="vcl-emph-bold">and the direction of travel.</span>
              </h2>
            </div>
            
          </div>
          <LevelBadge level={level.label} score={s.maturity} benchmark={benchmarkOverall} />
        </div>
      </section>

      {/* LAYER 02 — Matrix */}
      <section id="posture" className="vcl-section-tight">

        <div className="vcl-container">
          <div className="vcl-section-head">
            <div>
              <div className="vcl-eyebrow">LAYER 02 · POSTURE TYPOLOGY</div>
              <h2 className="vcl-h2 mt-3">
                <span className="vcl-emph-light">The character of this profile’s </span>
                <span className="vcl-emph-bold">working relationship with AI.</span>
              </h2>
              <p className="vcl-lede mt-3" style={{ maxWidth: 720 }}>
                Position on the 9-cell typology, defined by Readiness (cognitive alignment with AI) on the vertical axis and Willingness (behavioural engagement) on the horizontal.
              </p>
            </div>
            
          </div>

          <div className="grid gap-12" style={{ gridTemplateColumns: "1fr 1fr" }}>
            <div className="vcl-panel" style={{ padding: 32 }}>
              <RWMatrix scores={s} />
            </div>
            <div>
              <div className="vcl-mono-tag is-accent">CELL · READINESS {s.band.readiness.toUpperCase()} × WILLINGNESS {s.band.willingness.toUpperCase()}</div>
              <h2 className="mt-3" style={{ fontFamily: "var(--vcl-font-display)", fontSize: 56, fontWeight: 800, letterSpacing: "-0.035em", lineHeight: 1 }}>
                {s.matrixCell}
              </h2>
              <p className="vcl-lede mt-4 vcl-muted">
                {MATRIX_CELL_DESCRIPTION[s.matrixCell] ?? ""}
              </p>
              {narrative?.matrix_interpretation && (
                <div className="vcl-panel-paper mt-6" style={{ padding: 24 }}>
                  <div className="vcl-eyebrow">INTERPRETATION OF POSITION</div>
                  <p className="mt-3 mb-0" style={{ fontSize: 16, lineHeight: 1.55 }}>
                    {narrative.matrix_interpretation}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* LAYER 03 — Dimensional fit */}
      <section id="fit" className="vcl-section-tight">
        <div className="vcl-container">
          <div className="vcl-section-head">
            <div>
              <div className="vcl-eyebrow">LAYER 03 · DIMENSIONAL FIT</div>
              <h2 className="vcl-h2 mt-3">
                <span className="vcl-emph-light">Capability profile measured against </span>
                <span className="vcl-emph-bold">the benchmark for this role, function and sector.</span>
              </h2>
            </div>
            
          </div>

          <div className="grid gap-12" style={{ gridTemplateColumns: "1fr 1fr" }}>
            <div className="vcl-panel-paper" style={{ padding: 32 }}>
              <Radar scores={s} idealMap={ideal} />
              <div className="flex flex-wrap gap-5 mt-5">
                <LegendSwatch shape="fill" label="Measured profile (composite)" />
                <LegendSwatch shape="dash" label={`Calibrated benchmark (${(attempt.role_tier ?? "—").replace(/_/g, " ")})`} />
              </div>
            </div>
            <div>
              <p className="vcl-lede vcl-muted mb-6">
                Composite score per dimension, set against the calibrated benchmark for a comparable role, function and sector profile.
              </p>
              <div className="flex flex-col gap-3">
                {dims.map((d) => <DimStrip key={d.dimension} d={d} />)}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Dimension narratives */}
      {narrative?.dimensions && narrative.dimensions.length > 0 && (
        <section id="commentary" className="vcl-section" style={{ background: "var(--vcl-white)" }}>
          <div className="vcl-container">
            <div className="vcl-section-head">
              <div>
                <div className="vcl-eyebrow">DIMENSION COMMENTARY</div>
                <h2 className="vcl-h2 mt-3">Reading behind the numbers.</h2>
              </div>
            </div>
            <div className="grid gap-6 md:grid-cols-2">
              {narrative.dimensions.map((nd) => {
                const d = dims.find((x) => x.dimension === nd.dimension);
                const delta = d?.delta ?? 0;
                const tag = delta > 0.3 ? { txt: "STRENGTH TO LEVERAGE", color: "#1F8A5B" }
                          : delta < -0.3 ? { txt: "PRIORITY GAP", color: "var(--vcl-red)" }
                          : { txt: "ON BENCHMARK", color: "var(--vcl-fg2)" };
                return (
                  <div key={nd.dimension} className="vcl-panel-paper" style={{ padding: 28 }}>
                    <div className="flex items-start justify-between gap-6">
                      <div>
                        <div className="vcl-eyebrow">{DIMENSION_LABEL[nd.dimension].toUpperCase()} · DIMENSION</div>
                        <div className="vcl-midnum mt-3">{d?.fit.toFixed(2) ?? "—"}</div>
                        <div className="vcl-mono-tag mt-2" style={{ color: tag.color }}>
                          {tag.txt} · Δ {delta >= 0 ? "+" : ""}{delta.toFixed(2)}
                        </div>
                      </div>
                      <ScoreBar value={d?.fit ?? 0} ideal={d?.idealVal ?? 2.5} />
                    </div>
                    <div className="flex gap-6 mt-4 pt-4" style={{ borderTop: "var(--vcl-border)" }}>
                      <div>
                        <div className="vcl-mono-tag" style={{ color: "var(--vcl-fg2)" }}>READINESS</div>
                        <div className="vcl-mono mt-1" style={{ fontSize: 18 }}>{d?.readiness.toFixed(2) ?? "—"}</div>
                      </div>
                      <div>
                        <div className="vcl-mono-tag" style={{ color: "var(--vcl-fg2)" }}>WILLINGNESS</div>
                        <div className="vcl-mono mt-1" style={{ fontSize: 18 }}>{d?.willingness.toFixed(2) ?? "—"}</div>
                      </div>
                    </div>
                    <p className="mt-4" style={{ fontSize: 15, lineHeight: 1.55 }}>{nd.commentary}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* Recommendations */}
      {narrative?.recommendations && narrative.recommendations.length > 0 && (
        <section id="actions" className="vcl-section">
          <div className="vcl-container">
            <div className="vcl-section-head">
              <div>
                <div className="vcl-eyebrow">RECOMMENDED ACTIONS</div>
                <h2 className="vcl-h2 mt-3">
                  <span className="vcl-emph-light">Sequenced moves, </span>
                  <span className="vcl-emph-bold">calibrated to position rather than level.</span>
                </h2>
              </div>
            </div>
            <div className="grid gap-6 md:grid-cols-2">
              <div className="vcl-panel" style={{ padding: 32 }}>
                <div className="flex items-baseline justify-between">
                  <div className="vcl-eyebrow">IMMEDIATE PRIORITIES</div>
                  <div className="vcl-mono-tag">{narrative.recommendations.slice(0, 3).length} ACTIONS · LOW-FRICTION</div>
                </div>
                {narrative.recommendations.slice(0, 3).map((r, i) => (
                  <Action key={i} i={i} title={r.title} body={r.body} />
                ))}
              </div>
              <div className="vcl-panel" style={{ padding: 32 }}>
                <div className="flex items-baseline justify-between">
                  <div className="vcl-eyebrow">STRUCTURAL MOVES</div>
                  <div className="vcl-mono-tag">{narrative.recommendations.slice(3).length || 0} ACTIONS · OPERATING MODEL</div>
                </div>
                {narrative.recommendations.slice(3).length === 0 ? (
                  <p className="mt-6" style={{ color: "var(--vcl-fg2)", fontSize: 14, lineHeight: 1.6 }}>
                    Establish the immediate priorities first. Structural recommendations are surfaced once a baseline of practice has been put in place.
                  </p>
                ) : (
                  narrative.recommendations.slice(3).map((r, i) => (
                    <Action key={i} i={i} title={r.title} body={r.body} />
                  ))
                )}
              </div>
            </div>
          </div>
        </section>
      )}


      {/* Footer engage */}
      <section id="next-steps" style={{ background: "var(--vcl-bone)", borderTop: "var(--vcl-border)" }}>
        <div className="vcl-container" style={{ paddingTop: 56, paddingBottom: 56 }}>
          <div className="grid gap-10 items-start md:grid-cols-2">
            <div>
              <div className="vcl-eyebrow">NEXT STEP WITH VCL</div>
              <h2 className="vcl-h2 mt-3">
                <span className="vcl-emph-light">Extend this diagnostic. </span>
                <span className="vcl-emph-bold">Bring the wider team into the same frame.</span>
              </h2>
              <p className="vcl-lede vcl-muted mt-4" style={{ maxWidth: "52ch" }}>
                Individual diagnostics carry the greatest weight when read alongside the organisational view. The cohort report sets out population texture, dimensional fit and segmentation across the team.
              </p>
              <div className="flex flex-wrap gap-3 mt-6 vcl-no-print">
                <a href="https://outlook.office.com/book/VCLDigitalIntroMeeting@ttmassociates.com/?ismsaljsauthenabled" target="_blank" rel="noopener noreferrer" className="vcl-btn vcl-btn-primary">Book A Consultation</a>
                <a href="https://vcl.solutions" target="_blank" rel="noopener noreferrer" className="vcl-btn vcl-btn-ghost">Visit VCL</a>
              </div>
            </div>
            <div className="vcl-panel" style={{ padding: 28 }}>
              <div className="vcl-eyebrow">ORGANISATIONAL REPORT · UNIQUE LENS</div>
              <h3 className="vcl-h3 mt-3" style={{ maxWidth: "32ch" }}>
                The Five-Layer Organisational Diagnostic Architecture
              </h3>
              <p className="vcl-muted mt-3" style={{ fontSize: 14, lineHeight: 1.6 }}>
                The organisational report extends the individual three-layer architecture to five. Each layer answers a question the others cannot, progressing from broad to specific.
              </p>
              <div className="mt-5 flex flex-col gap-3">
                {[
                  { k: "Headline", v: "Overall AI maturity level — aggregate badge with weighted score." },
                  { k: "Population texture", v: "Where the population concentrates and whether it is polarised — 9-grid scatter with centroid." },
                  { k: "Dimensional fit", v: "Which dimensions sit below what the role mix requires — radar vs role-weighted ideal with IQR band." },
                  { k: "Internal segmentation", v: "Where strengths and gaps live by tier and by function — heatmaps." },
                  { k: "External benchmark", v: "How the organisation compares to peers and sector leaders — sector radar." },
                ].map((row) => (
                  <div key={row.k} className="vcl-kv" style={{ alignItems: "flex-start" }}>
                    <span className="k" style={{ minWidth: 140 }}>{row.k}</span>
                    <span className="v" style={{ fontSize: 13, lineHeight: 1.55 }}>{row.v}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Page footer */}
      <footer
        style={{ background: "var(--vcl-ink, #0f0f0f)", color: "var(--vcl-mist, #d9d4cc)" }}
      >
        <div
          className="vcl-container flex flex-wrap items-center justify-between gap-4"
          style={{ paddingTop: 24, paddingBottom: 24, fontSize: 13 }}
        >
          <div className="flex items-center gap-3">
            <img
              src={vairaLogoWhite}
              alt="VAIRA"
              style={{ height: 28, width: "auto", display: "block" }}
            />
            <span style={{ fontFamily: "var(--vcl-font-display)", letterSpacing: "0.04em", opacity: 0.85 }}>
              VCL AI Readiness Assessment
            </span>
          </div>
          <div style={{ opacity: 0.7 }}>
            © {new Date().getFullYear()} VCL · Confidential diagnostic report
          </div>
        </div>
      </footer>
    </div>
  );
}

/* ---------- context-axis facets ---------- */

/** Used until the flagged axes load, and if that fetch fails. */
const DEFAULT_FACET_AXES = [{ key: "role_tier" }, { key: "fn_area" }];

/** Short chip labels — the stored prompt is a full question, too long for a facet. */
const FACET_LABEL: Record<string, string> = {
  role_tier: "Role",
  fn_area: "Function",
  sector: "Sector",
  ai_exposure: "AI exposure",
};

function facetLabel(key: string): string {
  const l = FACET_LABEL[key] ?? key.replace(/_/g, " ");
  return l.charAt(0).toUpperCase() + l.slice(1);
}

/** Axis values live on dedicated columns for the seeded keys, in context_answers otherwise. */
function axisValue(attempt: Attempt, key: string): string | null {
  return (attempt as unknown as Record<string, string | null>)[key] ?? attempt.context_answers?.[key] ?? null;
}

/* ---------- atoms ---------- */

function Facet({ k, v }: { k: string; v?: string | null }) {
  return (
    <div className="vcl-facet">
      <div className="vcl-facet-k">{k}</div>
      <div className="vcl-facet-v">{v || "—"}</div>
    </div>
  );
}

function KV({ k, v }: { k: string; v?: string | null }) {
  return (
    <div style={{ minWidth: 160 }}>
      <div className="vcl-mono-tag" style={{ marginBottom: 4 }}>{k}</div>
      <div style={{ fontSize: 15, fontWeight: 500, color: "var(--vcl-fg1)", textTransform: "capitalize" }}>
        {v || "—"}
      </div>
    </div>
  );
}

function Action({ i, title, body, dark }: { i: number; title: string; body: string; dark?: boolean }) {
  return (
    <div
      style={{
        paddingTop: 20,
        paddingBottom: 20,
        borderBottom: dark ? "1px solid rgba(255,255,255,0.08)" : "var(--vcl-border)",
      }}
    >
      <div className="flex gap-5">
        <div style={{ fontFamily: "var(--vcl-font-display)", fontSize: 28, fontWeight: 700, color: "var(--vcl-red)" }}>
          0{i + 1}
        </div>
        <div style={{ flex: 1 }}>
          <div style={{ fontWeight: 700, fontSize: 17, color: dark ? "var(--vcl-white)" : "var(--vcl-fg1)" }}>{title}</div>
          <p
            className="mt-2 mb-0"
            style={{ fontSize: 14, lineHeight: 1.55, color: dark ? "var(--vcl-mist)" : "var(--vcl-fg2)" }}
          >
            {body}
          </p>
        </div>
      </div>
    </div>
  );
}

function LegendSwatch({ shape, label }: { shape: "fill" | "dash"; label: string }) {
  return (
    <div className="flex items-center gap-2">
      <svg width="32" height="12">
        {shape === "fill" ? (
          <line x1="0" y1="6" x2="32" y2="6" stroke="var(--vcl-red)" strokeWidth="3" />
        ) : (
          <line x1="0" y1="6" x2="32" y2="6" stroke="var(--vcl-ink)" strokeWidth="1.5" strokeDasharray="4 3" />
        )}
      </svg>
      <span className="vcl-mono-tag">{label}</span>
    </div>
  );
}

function LevelBadge({ level, score, benchmark }: { level: string; score: number; benchmark: number | null }) {
  const stages = ["Beginner", "Explorer", "Practitioner", "Leader"];
  const pct = Math.max(0, Math.min(1, (score - 1) / 3));
  const benchPct = benchmark != null ? Math.max(0, Math.min(1, (benchmark - 1) / 3)) : null;
  const delta = benchmark != null ? score - benchmark : null;
  return (
    <div className="vcl-panel" style={{ padding: 32 }}>
      <div className="flex items-end justify-between flex-wrap gap-6">
        <div>
          <div className="vcl-eyebrow">OVERALL MATURITY · 1.00 – 4.00</div>
          <div className="vcl-bignum mt-2">{score.toFixed(2)}</div>
          <div className="vcl-mono-tag is-accent mt-2">{level.toUpperCase()}</div>
          {benchmark != null && (
            <div className="vcl-mono-tag mt-2" style={{ color: "var(--vcl-fg3)" }}>
              PEER BENCHMARK · {benchmark.toFixed(2)}
              {delta != null && (
                <span style={{ marginLeft: 8, color: delta >= 0 ? "var(--vcl-ink)" : "var(--vcl-red)" }}>
                  ({delta >= 0 ? "+" : ""}{delta.toFixed(2)})
                </span>
              )}
            </div>
          )}
        </div>
        <div style={{ flex: 1, minWidth: 280 }}>
          <div style={{ position: "relative", height: 6, background: "var(--vcl-fog)" }}>
            <div style={{ position: "absolute", left: 0, top: 0, height: 6, width: `${pct * 100}%`, background: "var(--vcl-red)" }} />
            <div
              style={{
                position: "absolute",
                left: `${pct * 100}%`,
                top: -5,
                width: 2,
                height: 16,
                background: "var(--vcl-ink)",
                transform: "translateX(-1px)",
              }}
            />
            {benchPct != null && (
              <div
                title={`Peer benchmark ${benchmark!.toFixed(2)}`}
                style={{
                  position: "absolute",
                  left: `${benchPct * 100}%`,
                  top: -3,
                  width: 2,
                  height: 12,
                  background: "var(--vcl-fg3)",
                  transform: "translateX(-1px)",
                }}
              />
            )}
          </div>
          <div className="flex justify-between mt-3">
            {stages.map((s, i) => (
              <div key={s} className="vcl-mono-tag" style={{ color: level.toLowerCase() === s.toLowerCase() ? "var(--vcl-ink)" : "var(--vcl-fg3)" }}>
                {i + 1} · {s}
              </div>
            ))}
          </div>
          {benchmark != null && (
            <div className="vcl-mono-tag mt-2" style={{ color: "var(--vcl-fg3)", fontSize: 10 }}>
              ▍ peer benchmark for your role · function · sector
            </div>
          )}
        </div>
      </div>
    </div>
  );
}


function ScoreBar({ value, ideal }: { value: number; ideal: number }) {
  const pct = (v: number) => `${((v - 1) / 3) * 100}%`;
  return (
    <div style={{ width: "100%", maxWidth: 200, minWidth: 120 }}>
      <div style={{ position: "relative", height: 6, background: "var(--vcl-fog)" }}>
        <div style={{ position: "absolute", left: 0, top: 0, height: 6, width: pct(value), background: "var(--vcl-red)" }} />
        <div
          style={{
            position: "absolute",
            left: pct(ideal),
            top: -3,
            width: 2,
            height: 12,
            background: "var(--vcl-ink)",
            transform: "translateX(-1px)",
          }}
        />
      </div>
      <div className="flex justify-between mt-1 vcl-mono-tag">
        <span>1</span><span>4</span>
      </div>
    </div>
  );
}

function DimStrip({ d }: { d: { dimension: keyof typeof DIMENSION_LABEL; fit: number; idealVal: number; delta: number } }) {
  return (
    <div className="vcl-panel" style={{ padding: 16 }}>
      <div className="flex items-baseline justify-between mb-2">
        <span style={{ fontWeight: 600 }}>{DIMENSION_LABEL[d.dimension]}</span>
        <span className="vcl-mono" style={{ fontSize: 18, fontWeight: 700 }}>{d.fit.toFixed(2)}</span>
      </div>
      <ScoreBar value={d.fit} ideal={d.idealVal} />
      <div className="vcl-mono-tag mt-2" style={{ color: d.delta > 0.3 ? "#1F8A5B" : d.delta < -0.3 ? "var(--vcl-red)" : "var(--vcl-fg3)" }}>
        Benchmark {d.idealVal.toFixed(2)} · Δ {d.delta >= 0 ? "+" : ""}{d.delta.toFixed(2)}
      </div>
    </div>
  );
}

const MATRIX_LABELS: Record<Band, Record<Band, string[]>> = {
  High: {
    Low: ["RELUCTANT", "EXPERT"],
    Medium: ["CAUTIOUS", "STRATEGIST"],
    High: ["INTEGRATED", "PRACTITIONER"],
  },
  Medium: {
    Low: ["HESITANT", "OBSERVER"],
    Medium: ["DEVELOPING", "PROFESSIONAL"],
    High: ["CONFIDENT", "OPERATOR"],
  },
  Low: {
    Low: ["UNENGAGED"],
    Medium: ["PRAGMATIC", "USER"],
    High: ["INSTINCTIVE", "ADOPTER"],
  },
};

function RWMatrix({ scores }: { scores: ComputedScores }) {
  // SVG dims
  const W = 560;
  const H = 520;
  const padL = 70;
  const padR = 30;
  const padT = 40;
  const padB = 70;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const cellW = plotW / 3;
  const cellH = plotH / 3;

  const bandsR: Band[] = ["High", "Medium", "Low"]; // top→bottom
  const bandsW: Band[] = ["Low", "Medium", "High"]; // left→right
  const curR = scores.band.readiness;
  const curW = scores.band.willingness;

  // Position dot — map 1..4 to plot range
  const xFor = (v: number) => padL + ((Math.max(1, Math.min(4, v)) - 1) / 3) * plotW;
  const yFor = (v: number) => padT + plotH - ((Math.max(1, Math.min(4, v)) - 1) / 3) * plotH;
  const dotX = xFor(scores.willingness);
  const dotY = yFor(scores.readiness);

  // Target (next cell toward strategic)
  const bumpUp = (b: Band): Band => (b === "Low" ? "Medium" : b === "Medium" ? "High" : "High");
  const tgtR: Band = bumpUp(curR);
  const tgtW: Band = bumpUp(curW);
  const sameTarget = tgtR === curR && tgtW === curW;

  const cellRect = (rBand: Band, wBand: Band) => {
    const ri = bandsR.indexOf(rBand);
    const wi = bandsW.indexOf(wBand);
    return { x: padL + wi * cellW, y: padT + ri * cellH, w: cellW, h: cellH };
  };

  const curRect = cellRect(curR, curW);
  const tgtRect = cellRect(tgtR, tgtW);

  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ maxWidth: 620 }}>
        {/* Axis labels */}
        <text
          x={20} y={padT + plotH / 2}
          transform={`rotate(-90 20 ${padT + plotH / 2})`}
          textAnchor="middle" fill="var(--vcl-fg2)"
          fontFamily="var(--vcl-font-mono)" fontSize={11}
          style={{ letterSpacing: "0.32em" }}
        >READINESS</text>
        <text
          x={padL + plotW / 2} y={H - 16}
          textAnchor="middle" fill="var(--vcl-fg2)"
          fontFamily="var(--vcl-font-mono)" fontSize={11}
          style={{ letterSpacing: "0.32em" }}
        >WILLINGNESS</text>

        {/* Axis end labels */}
        <text x={padL - 12} y={padT + 4} textAnchor="end" fill="var(--vcl-fg2)" fontFamily="var(--vcl-font-mono)" fontSize={10} style={{ letterSpacing: "0.2em" }}>HIGH</text>
        <text x={padL - 12} y={padT + plotH} textAnchor="end" fill="var(--vcl-fg2)" fontFamily="var(--vcl-font-mono)" fontSize={10} style={{ letterSpacing: "0.2em" }}>LOW</text>
        <text x={padL} y={H - padB + 18} textAnchor="middle" fill="var(--vcl-fg2)" fontFamily="var(--vcl-font-mono)" fontSize={10} style={{ letterSpacing: "0.2em" }}>LOW</text>
        <text x={padL + plotW} y={H - padB + 18} textAnchor="middle" fill="var(--vcl-fg2)" fontFamily="var(--vcl-font-mono)" fontSize={10} style={{ letterSpacing: "0.2em" }}>HIGH</text>

        {/* Highlight current cell */}
        <rect x={curRect.x} y={curRect.y} width={curRect.w} height={curRect.h}
          fill="var(--vcl-red)" fillOpacity={0.10} />

        {/* Grid lines */}
        {[0, 1, 2, 3].map((i) => (
          <line key={`v${i}`} x1={padL + i * cellW} y1={padT} x2={padL + i * cellW} y2={padT + plotH}
            stroke="var(--vcl-fog)" strokeWidth={1} />
        ))}
        {[0, 1, 2, 3].map((i) => (
          <line key={`h${i}`} x1={padL} y1={padT + i * cellH} x2={padL + plotW} y2={padT + i * cellH}
            stroke="var(--vcl-fog)" strokeWidth={1} />
        ))}

        {/* Diagonal */}
        <line x1={padL} y1={padT + plotH} x2={padL + plotW} y2={padT}
          stroke="var(--vcl-fog)" strokeWidth={1} strokeDasharray="3 4" />

        {/* Target cell dashed outline */}
        {!sameTarget && (
          <rect x={tgtRect.x + 2} y={tgtRect.y + 2} width={tgtRect.w - 4} height={tgtRect.h - 4}
            fill="none" stroke="var(--vcl-ink)" strokeWidth={1} strokeDasharray="4 4" />
        )}

        {/* Cell labels */}
        {bandsR.map((rBand) =>
          bandsW.map((wBand) => {
            const rect = cellRect(rBand, wBand);
            const isHit = rBand === curR && wBand === curW;
            const lines = MATRIX_LABELS[rBand][wBand];
            const lh = 14;
            const startY = rect.y + rect.h / 2 - ((lines.length - 1) * lh) / 2;
            return (
              <g key={`${rBand}-${wBand}`}>
                {lines.map((line, li) => (
                  <text key={li}
                    x={rect.x + rect.w / 2} y={startY + li * lh}
                    textAnchor="middle" dominantBaseline="middle"
                    fill={isHit ? "var(--vcl-red)" : "var(--vcl-ink)"}
                    fontFamily="var(--vcl-font-mono)" fontSize={10.5}
                    style={{ letterSpacing: "0.14em" }}
                  >
                    {line}
                  </text>
                ))}
              </g>
            );
          })
        )}

        {/* Arrow from current center toward target center */}
        {!sameTarget && (() => {
          const x1 = curRect.x + curRect.w / 2;
          const y1 = curRect.y + curRect.h / 2;
          const x2 = tgtRect.x + tgtRect.w / 2;
          const y2 = tgtRect.y + tgtRect.h / 2;
          const dx = x2 - x1, dy = y2 - y1;
          const len = Math.sqrt(dx * dx + dy * dy);
          const ux = dx / len, uy = dy / len;
          // Trim ends so arrow doesn't sit on the dot/target
          const ax1 = x1 + ux * 26;
          const ay1 = y1 + uy * 26;
          const ax2 = x2 - ux * 28;
          const ay2 = y2 - uy * 28;
          // arrowhead
          const ah = 8;
          const aw = 5;
          const px = -uy, py = ux;
          const hx1 = ax2 - ux * ah + px * aw;
          const hy1 = ay2 - uy * ah + py * aw;
          const hx2 = ax2 - ux * ah - px * aw;
          const hy2 = ay2 - uy * ah - py * aw;
          return (
            <g>
              <line x1={ax1} y1={ay1} x2={ax2} y2={ay2}
                stroke="var(--vcl-red)" strokeWidth={1.2} strokeDasharray="4 3" />
              <polyline points={`${hx1},${hy1} ${ax2},${ay2} ${hx2},${hy2}`}
                fill="none" stroke="var(--vcl-red)" strokeWidth={1.2} />
            </g>
          );
        })()}

        {/* Position dot */}
        <circle cx={dotX} cy={dotY} r={14} fill="var(--vcl-red)" fillOpacity={0.12} />
        <circle cx={dotX} cy={dotY} r={5.5} fill="var(--vcl-red)" />
      </svg>
      <div className="vcl-mono mt-3 flex flex-wrap items-center gap-x-4 gap-y-1" style={{ fontSize: 11, color: "var(--vcl-fg2)", letterSpacing: "0.14em" }}>
        <span style={{ color: "var(--vcl-red)" }}>
          ● READINESS {scores.readiness.toFixed(2)} · WILLINGNESS {scores.willingness.toFixed(2)}
        </span>
        <span>CELL · {scores.matrixCell.toUpperCase()}</span>
      </div>
      {!sameTarget && (
        <p className="vcl-mono mt-2" style={{ fontSize: 12, color: "var(--vcl-fg2)", lineHeight: 1.5 }}>
          The dashed vector indicates the development trajectory the framework recommends from this position — toward {MATRIX_LABELS[tgtR][tgtW].join(" ").toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase())}.
        </p>
      )}

    </div>
  );
}

function Radar({ scores, idealMap }: { scores: ComputedScores; idealMap: Record<string, number> }) {
  const size = 420;
  const cx = size / 2;
  const cy = size / 2;
  const r = size / 2 - 60;
  const dims = DIMENSIONS;
  const angle = (i: number) => -Math.PI / 2 + (i * 2 * Math.PI) / dims.length;
  const point = (i: number, val: number) => {
    const a = angle(i);
    // 1..4 mapped to 0..r
    const rr = ((Math.max(1, val) - 1) / 3) * r;
    return [cx + Math.cos(a) * rr, cy + Math.sin(a) * rr] as const;
  };
  const poly = (vals: number[]) =>
    vals.map((v, i) => {
      const [x, y] = point(i, v);
      return `${x},${y}`;
    }).join(" ");

  const userVals = dims.map((d) => scores.dimensions.find((x) => x.dimension === d)!.fit);
  const idealVals = dims.map((d) => idealMap[d] ?? 2.5);

  return (
    <svg viewBox={`0 0 ${size} ${size}`} className="w-full" style={{ maxWidth: 480 }}>
      {[1, 2, 3, 4].map((step) => (
        <polygon
          key={step}
          points={dims.map((_, i) => point(i, step).join(",")).join(" ")}
          fill="none"
          stroke="var(--vcl-fog)"
          strokeWidth={0.8}
        />
      ))}
      {dims.map((_, i) => {
        const [x, y] = point(i, 4);
        return <line key={i} x1={cx} y1={cy} x2={x} y2={y} stroke="var(--vcl-fog)" strokeWidth={0.8} />;
      })}
      <polygon points={poly(idealVals)} fill="none" stroke="var(--vcl-ink)" strokeWidth={1.5} strokeDasharray="4 3" />
      <polygon points={poly(userVals)} fill="var(--vcl-red)" fillOpacity={0.18} stroke="var(--vcl-red)" strokeWidth={2} />
      {[1, 2, 3, 4].map((step) => {
        const [, ry] = point(0, step);
        return (
          <text key={`ring-${step}`} x={cx + 4} y={ry - 2} fill="var(--vcl-fg2)" fontFamily="var(--vcl-font-mono)" fontSize="8">{step}</text>
        );
      })}
      {dims.map((d, i) => {
        const [px, py] = point(i, idealVals[i]);
        return <circle key={`ideal-${d}`} cx={px} cy={py} r={2.5} fill="var(--vcl-ink)" />;
      })}
      {dims.map((d, i) => {
        const v = userVals[i];
        const [px, py] = point(i, v);
        const a = angle(i);
        // Offset score label perpendicular to the axis to avoid overlap with dimension label
        const perpX = -Math.sin(a);
        const perpY = Math.cos(a);
        const lx = px + perpX * 14;
        const ly = py + perpY * 14;
        return (
          <g key={`pt-${d}`}>
            <circle cx={px} cy={py} r={3.5} fill="var(--vcl-red)" />
            <text x={lx} y={ly} textAnchor="middle" dominantBaseline="middle" fill="var(--vcl-red)" fontFamily="var(--vcl-font-mono)" fontSize="10" fontWeight={600}>{v.toFixed(2)}</text>
          </g>
        );
      })}
      {dims.map((d, i) => {
        const [x, y] = point(i, 4.75);
        return (
          <text
            key={d}
            x={x}
            y={y}
            textAnchor="middle"
            dominantBaseline="middle"
            fill="var(--vcl-fg2)"
            fontFamily="var(--vcl-font-mono)"
            fontSize="10"
            style={{ letterSpacing: "0.18em", textTransform: "uppercase" }}
          >
            {DIMENSION_LABEL[d]}
          </text>
        );
      })}

    </svg>
  );
}
