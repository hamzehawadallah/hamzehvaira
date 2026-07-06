import { createFileRoute } from "@tanstack/react-router";
import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { SiteHeader, SiteFooter } from "@/components/site-chrome";
import {
  listBenchmarks,
  generateBenchmark,
  generateAllBenchmarks,
  upsertBenchmark,
  getBenchmarkAxes,
  type Benchmark,
} from "@/lib/benchmarks.functions";
import { DIMENSIONS, DIMENSION_LABEL, type Dimension } from "@/lib/scoring";

export const Route = createFileRoute("/_authenticated/admin/benchmarks")({
  head: () => ({ meta: [{ title: "Benchmark matrix · Admin — VCL AI Readiness Assessment" }] }),
  component: BenchmarksPage,
});

const DIM_COL: Record<Dimension, keyof Benchmark> = {
  digital: "digital_readiness",
  behavioural: "behavioural_readiness",
  functional: "functional_readiness",
  creative: "creative_readiness",
};

type Axis = { key: string; label: string; options: Array<{ value: string; label: string }> };
type AxesMap = Record<string, string>;

function makeAxesKey(axes: AxesMap): string {
  const keys = Object.keys(axes).filter((k) => axes[k]);
  keys.sort();
  return keys.map((k) => `${k}=${axes[k]}`).join("|");
}

function BenchmarksPage() {
  const list = useServerFn(listBenchmarks);
  const genOne = useServerFn(generateBenchmark);
  const genAll = useServerFn(generateAllBenchmarks);
  const save = useServerFn(upsertBenchmark);
  const loadAxes = useServerFn(getBenchmarkAxes);

  const [versionId, setVersionId] = useState<string | null>(null);
  const [rows, setRows] = useState<Benchmark[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [filterAxisKey, setFilterAxisKey] = useState<string | null>(null);
  const [filterAxisValue, setFilterAxisValue] = useState<string>("all");
  const [draftEdits, setDraftEdits] = useState<Record<string, Partial<Benchmark>>>({});
  const [expanded, setExpanded] = useState<string | null>(null);
  const [axes, setAxes] = useState<Axis[]>([]);

  const reload = useCallback(async () => {
    const [r, a] = await Promise.all([list({ data: {} }), loadAxes()]);
    setVersionId(r.versionId);
    setRows(r.benchmarks);
    setAxes(a.axes);
    setFilterAxisKey((prev) => prev ?? a.axes[0]?.key ?? null);
  }, [list, loadAxes]);

  useEffect(() => { reload().catch((e: any) => toast.error(e?.message ?? "Load failed")); }, [reload]);

  const byKey = useMemo(() => {
    const m = new Map<string, Benchmark>();
    for (const r of rows) m.set(r.axes_key, r);
    return m;
  }, [rows]);

  const combos = useMemo<AxesMap[]>(() => {
    if (!axes.length) return [];
    let acc: AxesMap[] = [{}];
    for (const ax of axes) {
      const next: AxesMap[] = [];
      for (const a of acc) for (const o of ax.options) next.push({ ...a, [ax.key]: o.value });
      acc = next;
    }
    if (filterAxisKey && filterAxisValue !== "all") {
      acc = acc.filter((a) => a[filterAxisKey] === filterAxisValue);
    }
    return acc;
  }, [axes, filterAxisKey, filterAxisValue]);

  const totalCells = useMemo(() => axes.reduce((acc, a) => acc * a.options.length, axes.length ? 1 : 0), [axes]);
  const validKeys = useMemo(() => {
    if (!axes.length) return new Set<string>();
    let acc: AxesMap[] = [{}];
    for (const ax of axes) {
      const next: AxesMap[] = [];
      for (const a of acc) for (const o of ax.options) next.push({ ...a, [ax.key]: o.value });
      acc = next;
    }
    return new Set(acc.map(makeAxesKey));
  }, [axes]);
  const validRows = useMemo(() => rows.filter((r) => validKeys.has(r.axes_key)), [rows, validKeys]);
  const filled = validRows.length;
  const aiCount = validRows.filter((r) => r.source === "ai_generated").length;
  const editedCount = validRows.filter((r) => r.source === "admin_edited").length;

  const regenerateOne = async (axesMap: AxesMap) => {
    const k = makeAxesKey(axesMap);
    setBusy(k);
    try {
      await genOne({ data: { axes: axesMap } });
      await reload();
      toast.success(`Regenerated ${k.replace(/\|/g, " · ")}`);
    } catch (e: any) {
      toast.error(e?.message ?? "Generation failed");
    } finally {
      setBusy(null);
    }
  };

  const runBulk = async (opts: { onlyMissing: boolean; overwriteEdited: boolean }) => {
    setBulkBusy(true);
    const BATCH_SIZE = 6;
    const MAX_ITERATIONS = 200;
    let totalGenerated = 0;
    let totalErrors = 0;
    const toastId = toast.loading("Starting benchmark generation…");
    try {
      for (let i = 0; i < MAX_ITERATIONS; i++) {
        const r = await genAll({ data: { ...opts, batchSize: BATCH_SIZE } });
        totalGenerated += r.generated;
        totalErrors += r.errors.length;
        await reload();
        const done = totalGenerated;
        const left = Math.max(0, r.remaining);
        toast.loading(
          `Generated ${done} · ${left} remaining${totalErrors ? ` · ${totalErrors} errors` : ""}`,
          { id: toastId }
        );
        if (r.generated === 0 || left === 0) break;
      }
      toast.success(
        `Done · ${totalGenerated} generated${totalErrors ? ` · ${totalErrors} errors` : ""}`,
        { id: toastId }
      );
    } catch (e: any) {
      toast.error(e?.message ?? "Bulk generation failed", { id: toastId });
    } finally {
      setBulkBusy(false);
    }
  };

  const setDraft = (k: string, dim: Dimension, val: string) => {
    setDraftEdits((prev) => ({
      ...prev,
      [k]: { ...(prev[k] ?? {}), [DIM_COL[dim]]: val === "" ? null : Number(val) } as any,
    }));
  };

  const saveCell = async (axesMap: AxesMap) => {
    const k = makeAxesKey(axesMap);
    const existing = byKey.get(k);
    const draft = draftEdits[k] ?? {};
    const merged = {
      axes: axesMap,
      digital_readiness: (draft.digital_readiness ?? existing?.digital_readiness ?? null) as number | null,
      behavioural_readiness: (draft.behavioural_readiness ?? existing?.behavioural_readiness ?? null) as number | null,
      functional_readiness: (draft.functional_readiness ?? existing?.functional_readiness ?? null) as number | null,
      creative_readiness: (draft.creative_readiness ?? existing?.creative_readiness ?? null) as number | null,
    };
    setBusy(k);
    try {
      await save({ data: merged });
      await reload();
      setDraftEdits((prev) => { const n = { ...prev }; delete n[k]; return n; });
      toast.success("Saved");
    } catch (e: any) {
      toast.error(e?.message ?? "Save failed");
    } finally {
      setBusy(null);
    }
  };

  const exportCsv = () => {
    const header = [...axes.map((a) => a.key), "digital", "behavioural", "functional", "creative", "source"];
    const lines = [header.join(",")];
    for (const c of combos) {
      const b = byKey.get(makeAxesKey(c));
      lines.push([
        ...axes.map((a) => c[a.key] ?? ""),
        b?.digital_readiness ?? "",
        b?.behavioural_readiness ?? "",
        b?.functional_readiness ?? "",
        b?.creative_readiness ?? "",
        b?.source ?? "",
      ].join(","));
    }
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `aira-benchmarks-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const activeFilterAxis = axes.find((a) => a.key === filterAxisKey);

  return (
    <div className="min-h-screen bg-background text-foreground font-display flex flex-col">
      <SiteHeader />
      <main className="flex-1 max-w-[1400px] mx-auto w-full px-6 py-16">
        <p className="font-mono text-xs uppercase tracking-[0.3em] text-accent mb-4">
          Admin · Calibration
        </p>
        <div className="flex items-end justify-between flex-wrap gap-4 mb-10">
          <div>
            <h1 className="text-5xl font-extrabold tracking-tighter">Benchmark matrix.</h1>
            <p className="mt-3 text-muted-foreground max-w-2xl">
              AI-generated ideal readiness scores per dimension for every combination of the context questions you flagged as benchmark axes. Configure axes in <a href="/admin/preamble" className="underline">Context questions</a>.
            </p>
          </div>
          <div className="flex flex-col gap-2 items-end">
            <div className="font-mono text-[11px] uppercase tracking-widest text-muted-foreground">
              {filled} / {totalCells} cells · {aiCount} AI · {editedCount} edited
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => runBulk({ onlyMissing: true, overwriteEdited: false })}
                disabled={bulkBusy || !axes.length}
                className="px-3 py-2 bg-foreground text-background font-mono text-[10px] uppercase tracking-widest hover:opacity-90 disabled:opacity-50"
              >
                {bulkBusy ? "Generating…" : "Generate missing"}
              </button>
              <button
                onClick={() => {
                  if (!confirm("Regenerate ALL benchmarks (preserving admin edits)? This may take a while.")) return;
                  runBulk({ onlyMissing: false, overwriteEdited: false });
                }}
                disabled={bulkBusy || !axes.length}
                className="px-3 py-2 border border-foreground/20 font-mono text-[10px] uppercase tracking-widest hover:bg-foreground/5 disabled:opacity-50"
              >
                Regenerate AI cells
              </button>
              <button
                onClick={exportCsv}
                disabled={!axes.length}
                className="px-3 py-2 border border-foreground/20 font-mono text-[10px] uppercase tracking-widest hover:bg-foreground/5 disabled:opacity-50"
              >
                Export CSV
              </button>
            </div>
          </div>
        </div>

        {!axes.length && (
          <div className="border border-foreground/10 p-6 mb-6 text-sm text-muted-foreground">
            No context questions are flagged as benchmark axes yet. Open{" "}
            <a href="/admin/preamble" className="underline">Context questions</a> and toggle “Use as benchmark axis” on the questions you want to drive the matrix.
          </div>
        )}

        {axes.length > 0 && (
          <div className="flex items-center gap-3 mb-6 flex-wrap">
            <span className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">Filter by</span>
            <select
              value={filterAxisKey ?? ""}
              onChange={(e) => { setFilterAxisKey(e.target.value || null); setFilterAxisValue("all"); }}
              className="px-2 py-1.5 bg-background border border-foreground/20 font-mono text-xs"
            >
              {axes.map((a) => (
                <option key={a.key} value={a.key}>{a.label}</option>
              ))}
            </select>
            {activeFilterAxis && (
              <div className="flex gap-1 border-b border-foreground/10">
                {(["all", ...activeFilterAxis.options.map((o) => o.value)] as string[]).map((v) => (
                  <button
                    key={v}
                    onClick={() => setFilterAxisValue(v)}
                    className={`px-3 py-2 font-mono text-[11px] uppercase tracking-widest border-b-2 -mb-px transition-colors ${
                      filterAxisValue === v
                        ? "border-accent text-foreground"
                        : "border-transparent text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {v === "all"
                      ? "All"
                      : (activeFilterAxis.options.find((o) => o.value === v)?.label ?? v).replace(/_/g, " ")}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {axes.length > 0 && (
          <div className="overflow-x-auto border border-foreground/10">
            <table className="w-full text-sm">
              <thead className="bg-foreground/5">
                <tr className="text-left font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
                  <th className="px-3 py-3 sticky left-0 bg-foreground/5">Combo</th>
                  {DIMENSIONS.map((d) => (
                    <th key={d} className="px-3 py-3">{DIMENSION_LABEL[d]}</th>
                  ))}
                  <th className="px-3 py-3">Source</th>
                  <th className="px-3 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {combos.map((c) => {
                  const k = makeAxesKey(c);
                  const b = byKey.get(k);
                  const draft = draftEdits[k];
                  const hasDraft = !!draft;
                  const isBusy = busy === k;
                  const isExpanded = expanded === k;
                  return (
                    <Fragment key={k}>
                      <tr className="border-t border-foreground/10 hover:bg-foreground/5">
                        <td className="px-3 py-3 sticky left-0 bg-background">
                          {axes.map((ax) => {
                            const v = c[ax.key];
                            const lbl = ax.options.find((o) => o.value === v)?.label ?? v;
                            return (
                              <div key={ax.key} className="text-xs">
                                <span className="font-mono text-[9px] uppercase tracking-widest text-muted-foreground mr-2">{ax.label}</span>
                                <span className="text-foreground">{lbl.replace(/_/g, " ")}</span>
                              </div>
                            );
                          })}
                        </td>
                        {DIMENSIONS.map((d) => {
                          const col = DIM_COL[d];
                          const val = (draft?.[col] ?? b?.[col]) as number | null | undefined;
                          return (
                            <td key={d} className="px-3 py-3">
                              <input
                                type="number"
                                min={1}
                                max={4}
                                step={0.1}
                                value={val ?? ""}
                                onChange={(e) => setDraft(k, d, e.target.value)}
                                placeholder="—"
                                className="w-20 px-2 py-1.5 bg-background border border-foreground/20 font-mono text-sm tabular-nums focus:border-accent outline-none"
                              />
                            </td>
                          );
                        })}
                        <td className="px-3 py-3">
                          <span
                            className={`font-mono text-[10px] uppercase tracking-widest px-2 py-1 ${
                              b?.source === "admin_edited"
                                ? "bg-accent text-accent-foreground"
                                : b?.source === "ai_generated"
                                ? "bg-foreground/10 text-foreground"
                                : "text-muted-foreground"
                            }`}
                          >
                            {b?.source?.replace("_", " ") ?? "empty"}
                          </span>
                        </td>
                        <td className="px-3 py-3 text-right whitespace-nowrap">
                          {hasDraft && (
                            <button
                              onClick={() => saveCell(c)}
                              disabled={isBusy}
                              className="mr-2 px-3 py-1.5 bg-accent text-accent-foreground font-mono text-[10px] uppercase tracking-widest hover:opacity-90 disabled:opacity-50"
                            >
                              Save
                            </button>
                          )}
                          <button
                            onClick={() => regenerateOne(c)}
                            disabled={isBusy || bulkBusy}
                            className="mr-2 px-3 py-1.5 border border-foreground/20 font-mono text-[10px] uppercase tracking-widest hover:bg-foreground/5 disabled:opacity-50"
                          >
                            {isBusy ? "…" : b ? "Regen" : "Generate"}
                          </button>
                          {b?.rationale && (
                            <button
                              onClick={() => setExpanded(isExpanded ? null : k)}
                              className="px-3 py-1.5 font-mono text-[10px] uppercase tracking-widest text-muted-foreground hover:text-foreground"
                            >
                              {isExpanded ? "Hide" : "Why"}
                            </button>
                          )}
                        </td>
                      </tr>
                      {isExpanded && b?.rationale && (
                        <tr className="bg-foreground/[0.02]">
                          <td colSpan={3 + DIMENSIONS.length} className="px-6 py-5">
                            <div className="grid md:grid-cols-2 gap-5 text-sm">
                              <div className="md:col-span-2">
                                <div className="font-mono text-[10px] uppercase tracking-widest text-accent mb-1">Summary</div>
                                <p className="text-foreground/80">{b.rationale.summary}</p>
                              </div>
                              {DIMENSIONS.map((d) => (
                                <div key={d}>
                                  <div className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground mb-1">
                                    {DIMENSION_LABEL[d]}
                                  </div>
                                  <p className="text-foreground/80">{(b.rationale as any)[d]}</p>
                                </div>
                              ))}
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <p className="mt-6 font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
          Version: {versionId ?? "—"} · Scale 1.00 – 4.00 · readiness only
        </p>
      </main>
      <SiteFooter />
    </div>
  );
}
