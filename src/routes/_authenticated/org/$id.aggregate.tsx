import { createFileRoute, Link } from "@tanstack/react-router";
import React, { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  getOrgAggregate,
  generateOrgAggregateNarrative,
  clearOrgAggregateNarrative,
  exportOrgAttemptsCsv,
  getOrgQuestionnaire,
  type OrgAggregate,
  type OrgAggregateFilters,
  type OrgNarrative,
  type OrgQuestionnaire,
} from "@/lib/org-aggregate.functions";

export const Route = createFileRoute("/_authenticated/org/$id/aggregate")({
  head: () => ({ meta: [{ title: "Cohort report — VCL" }] }),
  validateSearch: (search: Record<string, unknown>) => ({
    activityId: typeof search.activityId === "string" ? search.activityId : undefined,
  }),
  component: OrgAggregatePage,
});

const EMPTY: OrgAggregateFilters = {};

function OrgAggregatePage() {
  const { id } = Route.useParams();
  const { activityId } = Route.useSearch();
  const getAgg = useServerFn(getOrgAggregate);
  const genNarrative = useServerFn(generateOrgAggregateNarrative);
  const clearNarrative = useServerFn(clearOrgAggregateNarrative);
  const exportCsv = useServerFn(exportOrgAttemptsCsv);
  const getQuestionnaire = useServerFn(getOrgQuestionnaire);
  const [questionnaire, setQuestionnaire] = useState<OrgQuestionnaire | null>(null);
  const [qStatus, setQStatus] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [qError, setQError] = useState<string | null>(null);
  const [qOpen, setQOpen] = useState(false);

  const [filters, setFilters] = useState<OrgAggregateFilters>(
    activityId ? { activity_id: activityId } : EMPTY
  );
  const [agg, setAgg] = useState<OrgAggregate | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [narrative, setNarrative] = useState<OrgNarrative | null>(null);
  const [narrativeStatus, setNarrativeStatus] = useState<"idle" | "generating" | "ready" | "error">("idle");
  const [narrativeError, setNarrativeError] = useState<string | null>(null);

  // Keep activity_id sticky in filters when search param changes
  useEffect(() => {
    setFilters((f) => ({ ...f, activity_id: activityId ?? undefined }));
  }, [activityId]);

  const filterKey = useMemo(() => JSON.stringify(filters), [filters]);

  useEffect(() => {
    setError(null);
    setAgg(null);
    getAgg({ data: { id, filters } })
      .then((r) => setAgg(r))
      .catch((e: any) => setError(e?.message ?? "Failed to load aggregate"));
    setNarrative(null);
    setNarrativeStatus("idle");
    setNarrativeError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, filterKey]);

  const loadQuestionnaire = async () => {
    setQStatus("loading");
    setQError(null);
    try {
      const r = await getQuestionnaire({ data: { id, filters } });
      setQuestionnaire(r);
      setQStatus("ready");
    } catch (e: any) {
      setQError(e?.message ?? "Failed to load questionnaire");
      setQStatus("error");
    }
  };

  useEffect(() => {
    setQuestionnaire(null);
    setQStatus("idle");
    setQError(null);
    setQOpen(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, filterKey]);

  const runNarrative = async () => {
    setNarrativeStatus("generating");
    setNarrativeError(null);
    try {
      const r = await genNarrative({ data: { id, filters } });
      setNarrative(r.narrative);
      setNarrativeStatus("ready");
    } catch (e: any) {
      setNarrativeError(e?.message ?? "Failed to generate narrative");
      setNarrativeStatus("error");
    }
  };

  useEffect(() => {
    if (agg && agg.n > 0 && narrativeStatus === "idle") {
      runNarrative();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [agg, filterKey]);

  const regenerate = async () => {
    try { await clearNarrative({ data: { id } }); } catch {/* ignore */}
    setNarrative(null);
    setNarrativeStatus("idle");
    runNarrative();
  };

  const downloadCsv = async () => {
    try {
      const r = await exportCsv({ data: { id, activityId: activityId ?? null } });
      const blob = new Blob([r.csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = r.filename;
      a.click();
      URL.revokeObjectURL(url);
      toast.success("CSV downloaded");
    } catch (e: any) {
      toast.error(e?.message ?? "Export failed");
    }
  };

  return (
    <div className="vcl-report min-h-screen">
      {/* Masthead */}
      <section style={{ borderBottom: "var(--vcl-border)", paddingTop: 56, paddingBottom: 40 }}>
        <div className="vcl-container">
          <Link
            to="/org/$id"
            params={{ id }}
            className="vcl-mono-tag vcl-no-print"
            style={{ color: "var(--vcl-fg2)" }}
          >
            ← Back to organization
          </Link>
          <div className="flex flex-wrap items-end justify-between gap-6 mt-6">
            <div>
              <div className="vcl-eyebrow">VCL AI READINESS · {activityId ? "ACTIVITY COHORT" : "ORGANISATIONAL REPORT"}</div>
              <h1 className="vcl-h1 mt-4">
                <span className="vcl-emph-light">A read on </span>
                <span className="vcl-emph-bold">{agg?.org.name ?? "this cohort"}.</span>
              </h1>
              {agg && (
                <p className="vcl-lede mt-3">
                  {agg.org.sector ?? "Organisation"} · n = {agg.n} of {agg.nTotal} completed respondents
                </p>
              )}
            </div>
            <div className="flex gap-2 vcl-no-print">
              <button className="vcl-btn vcl-btn-ghost" onClick={downloadCsv}>Download CSV</button>
              <button className="vcl-btn vcl-btn-ghost" onClick={() => window.print()}>Print / PDF</button>
            </div>
          </div>
          {agg && agg.n > 0 && (
            <div className="flex flex-wrap gap-x-12 gap-y-4 mt-8">
              <Stat label="MEAN READINESS" value={agg.overall.readiness.mean.toFixed(2)} sub={`median ${agg.overall.readiness.median.toFixed(2)}`} />
              <Stat label="MEAN WILLINGNESS" value={agg.overall.willingness.mean.toFixed(2)} sub={`median ${agg.overall.willingness.median.toFixed(2)}`} />
              <Stat label="MEAN MATURITY" value={agg.overall.maturity.mean.toFixed(2)} sub={`median ${agg.overall.maturity.median.toFixed(2)}`} />
              <Stat label="N RESPONDENTS" value={String(agg.n)} sub={`of ${agg.nTotal} total`} />
            </div>
          )}
        </div>
      </section>

      {error && (
        <section className="vcl-section-tight">
          <div className="vcl-container">
            <p className="vcl-mono text-sm" style={{ color: "var(--vcl-red)" }}>{error}</p>
          </div>
        </section>
      )}

      {!agg && !error && (
        <section className="vcl-section-tight">
          <div className="vcl-container">
            <p className="vcl-eyebrow-muted">Loading…</p>
          </div>
        </section>
      )}

      {agg && (
        <section className="vcl-section-tight vcl-no-print">
          <div className="vcl-container">
            <FilterBar filters={filters} options={agg.filterOptions} onChange={setFilters} onReset={() => setFilters(activityId ? { activity_id: activityId } : EMPTY)} />
          </div>
        </section>
      )}

      {agg && agg.n === 0 && (
        <section className="vcl-section-tight">
          <div className="vcl-container">
            <div className="vcl-panel-paper" style={{ padding: 28 }}>
              <p className="vcl-lede vcl-muted">No respondents match the current filters.</p>
            </div>
          </div>
        </section>
      )}

      {agg && agg.n > 0 && (
        <>
          {/* Executive read */}
          <section className="vcl-section-tight">
            <div className="vcl-container">
              <div className="grid gap-12" style={{ gridTemplateColumns: "1.5fr 1fr" }}>
                <div>
                  <div className="vcl-eyebrow">§ 6.1 · EXECUTIVE READ</div>
                  {narrative ? (
                    <>
                      <p className="vcl-lede mt-4">{narrative.headline}</p>
                      <p className="mt-4" style={{ maxWidth: 760, color: "var(--vcl-fg2)" }}>
                        {narrative.intro.split(/\n\n+/)[0]}
                      </p>
                    </>
                  ) : (
                    <p className="vcl-lede vcl-muted mt-4 animate-pulse">
                      Composing the cohort narrative…
                    </p>
                  )}
                </div>
                <div className="vcl-panel-paper" style={{ padding: 28 }}>
                  <div className="vcl-eyebrow">DIAGNOSTIC HEADLINES</div>
                  <div className="vcl-kv mt-3"><span className="k">N</span><span className="v vcl-mono">{agg.n}</span></div>
                  <div className="vcl-kv"><span className="k">R · W (MEAN)</span><span className="v vcl-mono">{agg.overall.readiness.mean.toFixed(2)} / {agg.overall.willingness.mean.toFixed(2)}</span></div>
                  <div className="vcl-kv"><span className="k">MATURITY</span><span className="v vcl-mono">{agg.overall.maturity.mean.toFixed(2)}</span></div>
                  <div className="vcl-kv"><span className="k">SECTOR</span><span className="v">{agg.org.sector ?? "—"}</span></div>
                </div>
              </div>
            </div>
          </section>

          {/* L5 — Dimensional fit */}
          <section className="vcl-section-tight">
            <div className="vcl-container">
              <div className="vcl-section-head">
                <div>
                  <div className="vcl-eyebrow">LAYER 04 · DIMENSIONAL FIT</div>
                  <h2 className="vcl-h2 mt-3">
                    <span className="vcl-emph-light">Cohort profile </span>
                    <span className="vcl-emph-bold">across the four dimensions.</span>
                  </h2>
                </div>
                <div className="vcl-numplate">§ 6.2</div>
              </div>
              <div className="grid gap-12" style={{ gridTemplateColumns: "1fr 1fr" }}>
                <div className="vcl-panel-paper" style={{ padding: 32 }}>
                  <OrgRadar dims={agg.dimensions} />
                  <div className="flex flex-wrap gap-5 mt-5">
                    <LegendSwatch shape="fill" label="Cohort profile (composite)" />
                  </div>
                </div>
                <div>
                  <p className="vcl-lede vcl-muted mb-6">
                    Composite score per dimension for this cohort, on the 1–4 scale.
                  </p>
                  <div className="flex flex-col gap-3">
                    {agg.dimensions.map((d) => <OrgDimStrip key={d.dimension} d={d} />)}
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* L6 — Matrix distribution */}
          <section className="vcl-section-tight">
            <div className="vcl-container">
              <div className="vcl-section-head">
                <div>
                  <div className="vcl-eyebrow">LAYER 05 · MATRIX DISTRIBUTION</div>
                  <h2 className="vcl-h2 mt-3">
                    <span className="vcl-emph-light">Where the cohort lands </span>
                    <span className="vcl-emph-bold">on the 9-grid.</span>
                  </h2>
                </div>
                <div className="vcl-numplate">§ 6.3</div>
              </div>
              <MatrixHeatmap matrix={agg.matrix} total={agg.n} />
              <div className="mt-6">
                <MatrixScatter
                  participants={agg.participants}
                  avgReadiness={agg.overall.readiness.mean}
                  avgWillingness={agg.overall.willingness.mean}
                />
              </div>
            </div>
          </section>

          {/* Breakdowns */}
          {(agg.breakdowns.role_tier.length > 0 || agg.breakdowns.fn_area.length > 0) && (
            <section className="vcl-section-tight">
              <div className="vcl-container">
                <div className="vcl-section-head">
                  <div>
                    <div className="vcl-eyebrow">LAYER 06 · SEGMENTATION</div>
                    <h2 className="vcl-h2 mt-3">
                      <span className="vcl-emph-light">How the picture changes </span>
                      <span className="vcl-emph-bold">by role and function.</span>
                    </h2>
                  </div>
                  <div className="vcl-numplate">§ 6.4</div>
                </div>
                <div className="grid gap-6" style={{ gridTemplateColumns: agg.breakdowns.role_tier.length && agg.breakdowns.fn_area.length ? "1fr 1fr" : "1fr" }}>
                  {agg.breakdowns.role_tier.length > 0 && <BreakdownPanel title="By role tier" rows={agg.breakdowns.role_tier} />}
                  {agg.breakdowns.fn_area.length > 0 && <BreakdownPanel title="By function area" rows={agg.breakdowns.fn_area} />}
                </div>
              </div>
            </section>
          )}

          {/* Full questionnaire */}
          <QuestionnaireSection
            open={qOpen}
            onToggle={() => {
              const next = !qOpen;
              setQOpen(next);
              if (next && qStatus === "idle") loadQuestionnaire();
            }}
            status={qStatus}
            error={qError}
            data={questionnaire}
            onRetry={loadQuestionnaire}
          />

          {/* Narrative full */}
          <NarrativeSection
            narrative={narrative}
            status={narrativeStatus}
            error={narrativeError}
            onRegenerate={regenerate}
          />
        </>
      )}
    </div>
  );
}

/* ---------- atoms ---------- */

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div style={{ minWidth: 180 }}>
      <div className="vcl-mono-tag" style={{ marginBottom: 6 }}>{label}</div>
      <div className="vcl-midnum">{value}</div>
      {sub && <div className="vcl-mono-tag mt-1" style={{ color: "var(--vcl-fg3)" }}>{sub}</div>}
    </div>
  );
}

function FilterBar({
  filters, options, onChange, onReset,
}: {
  filters: OrgAggregateFilters;
  options: OrgAggregate["filterOptions"];
  onChange: (f: OrgAggregateFilters) => void;
  onReset: () => void;
}) {
  const fields: Array<{ key: keyof OrgAggregateFilters; label: string; opts: string[] }> = [
    { key: "role_tier", label: "Role tier", opts: options.role_tier },
    { key: "fn_area", label: "Function", opts: options.fn_area },
    { key: "ai_exposure", label: "AI exposure", opts: options.ai_exposure },
    { key: "sector", label: "Sector", opts: options.sector },
  ];
  const hasAny = Object.values(filters).some(Boolean);
  return (
    <div className="vcl-panel-paper" style={{ padding: 24 }}>
      <div className="flex items-baseline justify-between mb-4">
        <div className="vcl-eyebrow">FILTERS</div>
        {hasAny && (
          <button onClick={onReset} className="vcl-mono-tag" style={{ background: "transparent", border: 0, cursor: "pointer" }}>
            Reset
          </button>
        )}
      </div>
      <div className="grid sm:grid-cols-2 md:grid-cols-4 gap-4">
        {fields.map((f) => (
          <div key={f.key}>
            <label className="vcl-mono-tag block mb-2">{f.label}</label>
            <select
              value={(filters[f.key] as string) ?? ""}
              onChange={(e) => onChange({ ...filters, [f.key]: e.target.value || null })}
              disabled={f.opts.length === 0}
              style={{
                width: "100%",
                background: "var(--vcl-white)",
                border: "var(--vcl-border)",
                padding: "8px 10px",
                fontFamily: "var(--vcl-font-mono)",
                fontSize: 13,
                color: "var(--vcl-ink)",
                borderRadius: 2,
              }}
            >
              <option value="">All</option>
              {f.opts.map((o) => (
                <option key={o} value={o}>{o.replace(/_/g, " ")}</option>
              ))}
            </select>
          </div>
        ))}
      </div>
    </div>
  );
}

function OrgDimStrip({ d }: { d: OrgAggregate["dimensions"][number] }) {
  const pct = (v: number) => `${((v - 1) / 3) * 100}%`;
  return (
    <div className="vcl-panel" style={{ padding: 16 }}>
      <div className="flex items-baseline justify-between mb-2">
        <span style={{ fontWeight: 600 }}>{d.label}</span>
        <span className="vcl-mono" style={{ fontSize: 18, fontWeight: 700 }}>{d.fit.mean.toFixed(2)}</span>
      </div>
      <div style={{ width: "100%" }}>
        <div style={{ position: "relative", height: 6, background: "var(--vcl-fog)" }}>
          <div style={{ position: "absolute", left: 0, top: 0, height: 6, width: pct(d.fit.mean), background: "var(--vcl-red)" }} />
        </div>
        <div className="flex justify-between mt-1 vcl-mono-tag">
          <span>1</span><span>4</span>
        </div>
      </div>
      <div className="vcl-mono-tag mt-2" style={{ color: "var(--vcl-fg3)" }}>
        R {d.readiness.mean.toFixed(2)} · W {d.willingness.mean.toFixed(2)}
      </div>
    </div>
  );
}

function OrgRadar({ dims }: { dims: OrgAggregate["dimensions"] }) {
  const size = 420;
  const cx = size / 2;
  const cy = size / 2;
  const r = size / 2 - 60;
  const n = dims.length;
  const angle = (i: number) => -Math.PI / 2 + (i * 2 * Math.PI) / n;
  const point = (i: number, val: number) => {
    const a = angle(i);
    const rr = ((Math.max(1, val) - 1) / 3) * r;
    return [cx + Math.cos(a) * rr, cy + Math.sin(a) * rr] as const;
  };
  const poly = (vals: number[]) =>
    vals.map((v, i) => {
      const [x, y] = point(i, v);
      return `${x},${y}`;
    }).join(" ");

  const userVals = dims.map((d) => d.fit.mean);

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
      <polygon points={poly(userVals)} fill="var(--vcl-red)" fillOpacity={0.18} stroke="var(--vcl-red)" strokeWidth={2} />
      {[1, 2, 3, 4].map((step) => {
        const [, ry] = point(0, step);
        return (
          <text key={`ring-${step}`} x={cx + 4} y={ry - 2} fill="var(--vcl-fg2)" fontFamily="var(--vcl-font-mono)" fontSize="8">{step}</text>
        );
      })}
      {dims.map((d, i) => {
        const v = userVals[i];
        const [px, py] = point(i, v);
        const a = angle(i);
        const perpX = -Math.sin(a);
        const perpY = Math.cos(a);
        const lx = px + perpX * 14;
        const ly = py + perpY * 14;
        return (
          <g key={`pt-${d.dimension}`}>
            <circle cx={px} cy={py} r={3.5} fill="var(--vcl-red)" />
            <text x={lx} y={ly} textAnchor="middle" dominantBaseline="middle" fill="var(--vcl-red)" fontFamily="var(--vcl-font-mono)" fontSize="10" fontWeight={600}>{v.toFixed(2)}</text>
          </g>
        );
      })}
      {dims.map((d, i) => {
        const [x, y] = point(i, 4.75);
        return (
          <text
            key={d.dimension}
            x={x}
            y={y}
            textAnchor="middle"
            dominantBaseline="middle"
            fill="var(--vcl-fg2)"
            fontFamily="var(--vcl-font-mono)"
            fontSize="10"
            style={{ letterSpacing: "0.18em", textTransform: "uppercase" }}
          >
            {d.label}
          </text>
        );
      })}
    </svg>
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


function MatrixHeatmap({ matrix, total }: { matrix: OrgAggregate["matrix"]; total: number }) {
  const rows: Array<"High" | "Medium" | "Low"> = ["High", "Medium", "Low"];
  const cols: Array<"Low" | "Medium" | "High"> = ["Low", "Medium", "High"];
  const cellLookup: Record<string, { count: number; description: string }> = {};
  for (const c of matrix) cellLookup[c.cell] = { count: c.count, description: c.description };

  const cellAt = (row: typeof rows[number], col: typeof cols[number]) => {
    const map: Record<string, Record<string, string>> = {
      Low: { Low: "Unengaged", Medium: "Pragmatic User", High: "Instinctive Adopter" },
      Medium: { Low: "Hesitant Observer", Medium: "Developing Professional", High: "Confident Operator" },
      High: { Low: "Reluctant Expert", Medium: "Cautious Strategist", High: "Integrated Practitioner" },
    };
    const name = map[row][col];
    return { name, ...(cellLookup[name] ?? { count: 0, description: "" }) };
  };

  return (
    <div className="vcl-panel" style={{ padding: 32 }}>
      <div className="grid" style={{ gridTemplateColumns: "auto repeat(3, 1fr)", gap: 4 }}>
        <div />
        {cols.map((c) => (
          <div key={c} className="vcl-mono-tag text-center" style={{ paddingBottom: 6 }}>W · {c}</div>
        ))}
        {rows.map((r) => (
          <React.Fragment key={r}>
            <div className="vcl-mono-tag self-center text-right" style={{ paddingRight: 8 }}>R · {r}</div>
            {cols.map((c) => {
              const cell = cellAt(r, c);
              const intensity = total > 0 ? cell.count / total : 0;
              return (
                <div
                  key={`${r}-${c}`}
                  title={cell.description}
                  style={{
                    minHeight: 110,
                    padding: 14,
                    border: "1px solid var(--vcl-fog)",
                    background: `color-mix(in oklab, var(--vcl-red) ${Math.round(intensity * 75)}%, var(--vcl-bone))`,
                    color: intensity > 0.45 ? "var(--vcl-white)" : "var(--vcl-ink)",
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "space-between",
                  }}
                >
                  <div className="vcl-mono-tag" style={{ color: "inherit", opacity: 0.85 }}>{cell.name}</div>
                  <div style={{ fontFamily: "var(--vcl-font-display)", fontWeight: 800, fontSize: 32, lineHeight: 1, fontVariantNumeric: "tabular-nums" }}>
                    {cell.count}
                  </div>
                </div>
              );
            })}
          </React.Fragment>
        ))}
      </div>
    </div>
  );
}

const MATRIX_LABELS: Record<"Low" | "Medium" | "High", Record<"Low" | "Medium" | "High", string[]>> = {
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

function MatrixScatter({
  participants,
  avgReadiness,
  avgWillingness,
}: {
  participants: OrgAggregate["participants"];
  avgReadiness: number;
  avgWillingness: number;
}) {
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

  const bandsR: Array<"Low" | "Medium" | "High"> = ["High", "Medium", "Low"];
  const bandsW: Array<"Low" | "Medium" | "High"> = ["Low", "Medium", "High"];

  const xFor = (v: number) => padL + ((Math.max(1, Math.min(4, v)) - 1) / 3) * plotW;
  const yFor = (v: number) => padT + plotH - ((Math.max(1, Math.min(4, v)) - 1) / 3) * plotH;

  const dots = participants
    .filter((p) => p.readiness > 0 && p.willingness > 0)
    .map((p, i) => {
      const jx = ((i * 53) % 7 - 3) * 0.6;
      const jy = ((i * 31) % 7 - 3) * 0.6;
      return { ...p, cx: xFor(p.willingness) + jx, cy: yFor(p.readiness) + jy };
    });

  const avgX = xFor(avgWillingness);
  const avgY = yFor(avgReadiness);

  const [hover, setHover] = React.useState<{ x: number; y: number; dot: (typeof dots)[number] } | null>(null);

  return (
    <div className="vcl-panel" style={{ padding: 32, position: "relative" }}>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ maxWidth: 620, margin: "0 auto", display: "block" }}>
        <text x={20} y={padT + plotH / 2} transform={`rotate(-90 20 ${padT + plotH / 2})`} textAnchor="middle" fill="var(--vcl-fg2)" fontFamily="var(--vcl-font-mono)" fontSize={11} style={{ letterSpacing: "0.32em" }}>READINESS</text>
        <text x={padL + plotW / 2} y={H - 16} textAnchor="middle" fill="var(--vcl-fg2)" fontFamily="var(--vcl-font-mono)" fontSize={11} style={{ letterSpacing: "0.32em" }}>WILLINGNESS</text>

        <text x={padL - 12} y={padT + 4} textAnchor="end" fill="var(--vcl-fg2)" fontFamily="var(--vcl-font-mono)" fontSize={10} style={{ letterSpacing: "0.2em" }}>HIGH</text>
        <text x={padL - 12} y={padT + plotH} textAnchor="end" fill="var(--vcl-fg2)" fontFamily="var(--vcl-font-mono)" fontSize={10} style={{ letterSpacing: "0.2em" }}>LOW</text>
        <text x={padL} y={H - padB + 18} textAnchor="middle" fill="var(--vcl-fg2)" fontFamily="var(--vcl-font-mono)" fontSize={10} style={{ letterSpacing: "0.2em" }}>LOW</text>
        <text x={padL + plotW} y={H - padB + 18} textAnchor="middle" fill="var(--vcl-fg2)" fontFamily="var(--vcl-font-mono)" fontSize={10} style={{ letterSpacing: "0.2em" }}>HIGH</text>

        {[0, 1, 2, 3].map((i) => (
          <line key={`v${i}`} x1={padL + i * cellW} y1={padT} x2={padL + i * cellW} y2={padT + plotH} stroke="var(--vcl-fog)" strokeWidth={1} />
        ))}
        {[0, 1, 2, 3].map((i) => (
          <line key={`h${i}`} x1={padL} y1={padT + i * cellH} x2={padL + plotW} y2={padT + i * cellH} stroke="var(--vcl-fog)" strokeWidth={1} />
        ))}

        <line x1={padL} y1={padT + plotH} x2={padL + plotW} y2={padT} stroke="var(--vcl-fog)" strokeWidth={1} strokeDasharray="3 4" />

        {/* Cell labels */}
        {bandsR.map((rBand, ri) =>
          bandsW.map((wBand, wi) => {
            const x = padL + wi * cellW + cellW / 2;
            const yMid = padT + ri * cellH + cellH / 2;
            const lines = MATRIX_LABELS[rBand][wBand];
            const lh = 14;
            const startY = yMid - ((lines.length - 1) * lh) / 2;
            return (
              <g key={`${rBand}-${wBand}`} style={{ pointerEvents: "none" }}>
                {lines.map((line, li) => (
                  <text key={li} x={x} y={startY + li * lh} textAnchor="middle" dominantBaseline="middle" fill="var(--vcl-ink)" fontFamily="var(--vcl-font-mono)" fontSize={10.5} fillOpacity={0.35} style={{ letterSpacing: "0.14em" }}>
                    {line}
                  </text>
                ))}
              </g>
            );
          })
        )}

        {/* Participant dots — interactive */}
        {dots.map((d, i) => (
          <g key={d.id ?? i}>
            <circle cx={d.cx} cy={d.cy} r={4} fill="var(--vcl-ink)" fillOpacity={0.45} />
            <circle
              cx={d.cx}
              cy={d.cy}
              r={10}
              fill="transparent"
              style={{ cursor: "pointer" }}
              onMouseEnter={() => setHover({ x: d.cx, y: d.cy, dot: d })}
              onMouseLeave={() => setHover(null)}
            />
          </g>
        ))}

        {/* Organization average */}
        {participants.length > 0 && (
          <>
            <circle cx={avgX} cy={avgY} r={14} fill="var(--vcl-red)" fillOpacity={0.15} />
            <circle cx={avgX} cy={avgY} r={6.5} fill="var(--vcl-red)" stroke="var(--vcl-white)" strokeWidth={1.5} />
          </>
        )}
      </svg>

      {hover && (
        <div
          style={{
            position: "absolute",
            left: `${(hover.x / W) * 100}%`,
            top: `${(hover.y / H) * 100}%`,
            transform: "translate(-50%, calc(-100% - 12px))",
            pointerEvents: "none",
            background: "var(--vcl-ink)",
            color: "var(--vcl-white)",
            padding: "8px 12px",
            fontSize: 11,
            fontFamily: "var(--vcl-font-mono)",
            letterSpacing: "0.08em",
            whiteSpace: "nowrap",
            borderRadius: 2,
            boxShadow: "0 6px 18px rgba(0,0,0,0.18)",
            zIndex: 5,
          }}
        >
          <div style={{ fontWeight: 700 }}>{hover.dot.name || hover.dot.email || "ANONYMOUS"}</div>
          {hover.dot.name && hover.dot.email && (
            <div style={{ opacity: 0.7, marginTop: 2 }}>{hover.dot.email}</div>
          )}
          <div style={{ opacity: 0.7, marginTop: 4 }}>
            R {hover.dot.readiness.toFixed(2)} · W {hover.dot.willingness.toFixed(2)}
            {hover.dot.cell ? ` · ${hover.dot.cell.toUpperCase()}` : ""}
          </div>
        </div>
      )}

      <div className="vcl-mono mt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-1" style={{ fontSize: 11, color: "var(--vcl-fg2)", letterSpacing: "0.14em" }}>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
          <span style={{ display: "inline-block", width: 8, height: 8, borderRadius: 999, background: "var(--vcl-ink)", opacity: 0.45 }} />
          PARTICIPANT (n={participants.length})
        </span>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 6, color: "var(--vcl-red)" }}>
          <span style={{ display: "inline-block", width: 10, height: 10, borderRadius: 999, background: "var(--vcl-red)" }} />
          ORGANIZATION AVERAGE · READINESS {avgReadiness.toFixed(2)} · WILLINGNESS {avgWillingness.toFixed(2)}
        </span>
      </div>
    </div>
  );
}

function BreakdownPanel({ title, rows }: { title: string; rows: Array<{ key: string; count: number; readiness: number; willingness: number }> }) {
  return (
    <div className="vcl-panel" style={{ padding: 24 }}>
      <div className="vcl-eyebrow">{title.toUpperCase()}</div>
      <table style={{ width: "100%", marginTop: 12, borderCollapse: "collapse" }}>
        <thead>
          <tr style={{ borderBottom: "var(--vcl-border)" }}>
            <th className="vcl-mono-tag" style={{ textAlign: "left", padding: "8px 8px 8px 0" }}>Group</th>
            <th className="vcl-mono-tag" style={{ textAlign: "right", padding: "8px" }}>n</th>
            <th className="vcl-mono-tag" style={{ textAlign: "right", padding: "8px" }}>R</th>
            <th className="vcl-mono-tag" style={{ textAlign: "right", padding: "8px 0 8px 8px" }}>W</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key} style={{ borderBottom: "1px solid var(--vcl-fog)" }}>
              <td style={{ padding: "10px 8px 10px 0", fontSize: 14, textTransform: "capitalize" }}>{r.key.replace(/_/g, " ")}</td>
              <td className="vcl-mono" style={{ padding: "10px 8px", textAlign: "right", fontSize: 14 }}>{r.count}</td>
              <td className="vcl-mono" style={{ padding: "10px 8px", textAlign: "right", fontSize: 14 }}>{r.readiness.toFixed(2)}</td>
              <td className="vcl-mono" style={{ padding: "10px 0 10px 8px", textAlign: "right", fontSize: 14 }}>{r.willingness.toFixed(2)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function NarrativeSection({
  narrative, status, error, onRegenerate,
}: {
  narrative: OrgNarrative | null;
  status: "idle" | "generating" | "ready" | "error";
  error: string | null;
  onRegenerate: () => void;
}) {
  if (status === "error") {
    return (
      <section className="vcl-section-tight">
        <div className="vcl-container">
          <p className="vcl-mono text-sm" style={{ color: "var(--vcl-red)" }}>{error}</p>
          <button onClick={onRegenerate} className="vcl-btn mt-4">Retry</button>
        </div>
      </section>
    );
  }
  if (!narrative) return null;

  return (
    <>
      {/* Strengths & Gaps */}
      <section className="vcl-section" style={{ background: "var(--vcl-white)" }}>
        <div className="vcl-container">
          <div className="vcl-section-head">
            <div>
              <div className="vcl-eyebrow">§ 6.5 · STRENGTHS & GAPS</div>
              <h2 className="vcl-h2 mt-3">What the cohort does well, and where it doesn't.</h2>
            </div>
          </div>
          <div className="grid gap-6 md:grid-cols-2">
            <div className="vcl-panel-paper" style={{ padding: 28 }}>
              <div className="vcl-eyebrow">STRENGTHS</div>
              <ul style={{ listStyle: "none", padding: 0, margin: "16px 0 0 0" }}>
                {narrative.strengths.map((s, i) => (
                  <li key={i} style={{ paddingTop: 16, paddingBottom: 16, borderBottom: i < narrative.strengths.length - 1 ? "var(--vcl-border)" : 0 }}>
                    <div style={{ fontWeight: 700, fontSize: 16 }}>{s.title}</div>
                    <p className="mt-2 mb-0" style={{ fontSize: 14, lineHeight: 1.55, color: "var(--vcl-fg2)" }}>{s.body}</p>
                  </li>
                ))}
              </ul>
            </div>
            <div className="vcl-panel-ink" style={{ padding: 28 }}>
              <div className="vcl-eyebrow">GAPS</div>
              <ul style={{ listStyle: "none", padding: 0, margin: "16px 0 0 0" }}>
                {narrative.gaps.map((g, i) => (
                  <li key={i} style={{ paddingTop: 16, paddingBottom: 16, borderBottom: i < narrative.gaps.length - 1 ? "1px solid rgba(255,255,255,0.08)" : 0 }}>
                    <div style={{ fontWeight: 700, fontSize: 16, color: "var(--vcl-white)" }}>{g.title}</div>
                    <p className="mt-2 mb-0" style={{ fontSize: 14, lineHeight: 1.55, color: "var(--vcl-mist)" }}>{g.body}</p>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* Recommendations */}
      <section className="vcl-section">
        <div className="vcl-container">
          <div className="vcl-section-head">
            <div>
              <div className="vcl-eyebrow">§ 6.6 · RECOMMENDATIONS</div>
              <h2 className="vcl-h2 mt-3">
                <span className="vcl-emph-light">Programmatic moves. </span>
                <span className="vcl-emph-bold">Calibrated to the cohort, not the average.</span>
              </h2>
            </div>
            <button onClick={onRegenerate} className="vcl-btn vcl-btn-ghost vcl-no-print">Regenerate</button>
          </div>
          <div className="vcl-panel" style={{ padding: 32 }}>
            {narrative.recommendations.map((r, i) => (
              <div
                key={i}
                style={{
                  paddingTop: 20,
                  paddingBottom: 20,
                  borderBottom: i < narrative.recommendations.length - 1 ? "var(--vcl-border)" : 0,
                }}
              >
                <div className="flex gap-5">
                  <div style={{ fontFamily: "var(--vcl-font-display)", fontSize: 28, fontWeight: 700, color: "var(--vcl-red)" }}>
                    0{i + 1}
                  </div>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 700, fontSize: 17 }}>{r.title}</div>
                    <p className="mt-2 mb-0" style={{ fontSize: 14, lineHeight: 1.55, color: "var(--vcl-fg2)" }}>{r.body}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}

function QuestionnaireSection({
  open, onToggle, status, error, data, onRetry,
}: {
  open: boolean;
  onToggle: () => void;
  status: "idle" | "loading" | "ready" | "error";
  error: string | null;
  data: OrgQuestionnaire | null;
  onRetry: () => void;
}) {
  return (
    <section className="vcl-section-tight">
      <div className="vcl-container">
        <div className="vcl-section-head">
          <div>
            <div className="vcl-eyebrow">§ 6.7 · FULL QUESTIONNAIRE</div>
            <h2 className="vcl-h2 mt-3">
              <span className="vcl-emph-light">Every question, </span>
              <span className="vcl-emph-bold">every respondent's choice.</span>
            </h2>
          </div>
          <button onClick={onToggle} className="vcl-btn vcl-btn-ghost vcl-no-print">
            {open ? "Hide" : "Show questionnaire"}
          </button>
        </div>

        {open && status === "loading" && (
          <p className="vcl-eyebrow-muted">Loading questionnaire…</p>
        )}
        {open && status === "error" && (
          <div>
            <p className="vcl-mono text-sm" style={{ color: "var(--vcl-red)" }}>{error}</p>
            <button onClick={onRetry} className="vcl-btn mt-4">Retry</button>
          </div>
        )}
        {open && status === "ready" && data && (
          <div className="flex flex-col gap-10">
            {data.versions.length === 0 && (
              <p className="vcl-lede vcl-muted">No answered questions for this cohort.</p>
            )}
            {data.versions.map((v) => (
              <div key={v.versionId}>
                <div className="vcl-eyebrow mb-4">{v.versionTitle}</div>
                <div className="flex flex-col gap-6">
                  {v.questions.map((q) => (
                    <div key={q.id} className="vcl-panel-paper" style={{ padding: 24 }}>
                      <div className="flex items-baseline justify-between gap-4 mb-3">
                        <div>
                          <div className="vcl-mono-tag" style={{ color: "var(--vcl-fg3)" }}>
                            Q{q.position} · {q.tag}{q.dimension ? ` · ${q.dimension}` : ""}
                          </div>
                          <div style={{ fontWeight: 600, fontSize: 16, marginTop: 6 }}>{q.prompt}</div>
                        </div>
                      </div>
                      <div className="flex flex-col gap-3">
                        {q.options.map((o) => (
                          <div key={o.id} style={{ borderTop: "1px solid var(--vcl-fog)", paddingTop: 12 }}>
                            <div className="flex items-baseline justify-between gap-3">
                              <div style={{ fontSize: 14 }}>
                                <span className="vcl-mono" style={{ color: "var(--vcl-fg3)", marginRight: 8 }}>{o.label}</span>
                                {o.body}
                              </div>
                              <span className="vcl-mono-tag" style={{ color: "var(--vcl-fg2)", whiteSpace: "nowrap" }}>
                                score {o.score} · n = {o.participants.length}
                              </span>
                            </div>
                            {o.participants.length > 0 && (
                              <div className="flex flex-wrap gap-2 mt-2">
                                {o.participants.map((p) => (
                                  <span
                                    key={p.attemptId}
                                    title={p.email ?? ""}
                                    style={{
                                      fontSize: 12,
                                      padding: "3px 8px",
                                      background: "var(--vcl-bone)",
                                      border: "1px solid var(--vcl-fog)",
                                      borderRadius: 2,
                                      fontFamily: "var(--vcl-font-mono)",
                                    }}
                                  >
                                    {p.name ?? p.email ?? "anonymous"}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        ))}
                        {q.unanswered.length > 0 && (
                          <div style={{ borderTop: "1px dashed var(--vcl-fog)", paddingTop: 12 }}>
                            <span className="vcl-mono-tag" style={{ color: "var(--vcl-fg3)" }}>
                              Did not answer · n = {q.unanswered.length}
                            </span>
                            <div className="flex flex-wrap gap-2 mt-2">
                              {q.unanswered.map((p) => (
                                <span
                                  key={p.attemptId}
                                  title={p.email ?? ""}
                                  style={{
                                    fontSize: 12,
                                    padding: "3px 8px",
                                    background: "transparent",
                                    border: "1px dashed var(--vcl-fog)",
                                    borderRadius: 2,
                                    fontFamily: "var(--vcl-font-mono)",
                                    color: "var(--vcl-fg3)",
                                  }}
                                >
                                  {p.name ?? p.email ?? "anonymous"}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
