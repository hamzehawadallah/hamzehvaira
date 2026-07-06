import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { SiteHeader, SiteFooter } from "@/components/site-chrome";
import {
  listAllFacts,
  createFact,
  updateFact,
  deleteFact,
  type ReportFact,
} from "@/lib/facts.functions";

export const Route = createFileRoute("/_authenticated/admin/facts")({
  head: () => ({ meta: [{ title: "Facts · Admin — VCL AI Readiness Assessment" }] }),
  component: FactsAdminPage,
});

function FactsAdminPage() {
  const load = useServerFn(listAllFacts);
  const create = useServerFn(createFact);
  const update = useServerFn(updateFact);
  const remove = useServerFn(deleteFact);

  const [facts, setFacts] = useState<ReportFact[]>([]);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState<Record<string, Partial<ReportFact>>>({});
  const [neu, setNeu] = useState({ title: "", body: "", reference: "", duration_seconds: 5 });

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const r = await load();
      setFacts(r.facts);
      setDraft({});
    } catch (e: any) {
      toast.error(e?.message ?? "Load failed");
    } finally {
      setLoading(false);
    }
  }, [load]);

  useEffect(() => { reload(); }, [reload]);

  const setField = (id: string, patch: Partial<ReportFact>) =>
    setDraft((d) => ({ ...d, [id]: { ...d[id], ...patch } }));

  const onSave = async (f: ReportFact) => {
    const d = draft[f.id];
    if (!d) return;
    try {
      await update({ data: { id: f.id, ...d } });
      toast.success("Saved");
      await reload();
    } catch (e: any) {
      toast.error(e?.message ?? "Save failed");
    }
  };

  const onToggle = async (f: ReportFact) => {
    try {
      await update({ data: { id: f.id, is_active: !f.is_active } });
      await reload();
    } catch (e: any) {
      toast.error(e?.message ?? "Save failed");
    }
  };

  const onMove = async (f: ReportFact, dir: -1 | 1) => {
    const sorted = [...facts].sort((a, b) => a.position - b.position);
    const i = sorted.findIndex((x) => x.id === f.id);
    const j = i + dir;
    if (j < 0 || j >= sorted.length) return;
    const other = sorted[j];
    try {
      await Promise.all([
        update({ data: { id: f.id, position: other.position } }),
        update({ data: { id: other.id, position: f.position } }),
      ]);
      await reload();
    } catch (e: any) {
      toast.error(e?.message ?? "Reorder failed");
    }
  };

  const onDelete = async (f: ReportFact) => {
    if (!confirm(`Delete fact "${f.title}"?`)) return;
    try {
      await remove({ data: { id: f.id } });
      await reload();
      toast.success("Removed");
    } catch (e: any) {
      toast.error(e?.message ?? "Delete failed");
    }
  };

  const onCreate = async () => {
    if (!neu.title.trim() || !neu.body.trim()) {
      toast.error("Title and body are required");
      return;
    }
    try {
      await create({ data: {
        title: neu.title.trim(),
        body: neu.body.trim(),
        reference: neu.reference.trim() || null,
        duration_seconds: neu.duration_seconds,
      }});
      setNeu({ title: "", body: "", reference: "", duration_seconds: 5 });
      await reload();
      toast.success("Fact added");
    } catch (e: any) {
      toast.error(e?.message ?? "Create failed");
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground font-display flex flex-col">
      <SiteHeader />
      <main className="flex-1 max-w-5xl mx-auto w-full px-6 py-16">
        <p className="font-mono text-xs uppercase tracking-[0.3em] text-accent mb-4">
          Admin · Engagement
        </p>
        <h1 className="text-5xl font-extrabold tracking-tighter mb-3">Facts.</h1>
        <p className="text-muted-foreground max-w-2xl mb-10">
          These facts are shown to respondents while their report is being generated.
          Each fact auto-advances after its own display time; participants can also navigate manually.
        </p>

        {loading && <p className="font-mono text-xs text-muted-foreground">Loading…</p>}

        <div className="space-y-6">
          {facts.map((f) => {
            const d = draft[f.id] ?? {};
            const title = d.title ?? f.title;
            const body = d.body ?? f.body;
            const reference = d.reference ?? f.reference ?? "";
            const duration_seconds = d.duration_seconds ?? f.duration_seconds ?? 5;
            const dirty = draft[f.id] !== undefined;
            return (
              <section key={f.id} className="border border-foreground/10 p-6">
                <div className="flex items-start justify-between mb-4 gap-4 flex-wrap">
                  <div className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
                    Position {f.position} · {f.is_active ? "Active" : "Hidden"}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => onMove(f, -1)}
                      className="px-2 py-1 border border-foreground/20 font-mono text-[10px] uppercase tracking-widest hover:border-accent"
                    >↑</button>
                    <button
                      onClick={() => onMove(f, 1)}
                      className="px-2 py-1 border border-foreground/20 font-mono text-[10px] uppercase tracking-widest hover:border-accent"
                    >↓</button>
                    <button
                      onClick={() => onToggle(f)}
                      className="px-3 py-1.5 border border-foreground/20 font-mono text-[10px] uppercase tracking-widest hover:border-accent"
                    >
                      {f.is_active ? "Hide" : "Show"}
                    </button>
                    <button
                      onClick={() => onDelete(f)}
                      className="px-3 py-1.5 border border-foreground/20 font-mono text-[10px] uppercase tracking-widest text-muted-foreground hover:text-destructive hover:border-destructive"
                    >
                      Delete
                    </button>
                  </div>
                </div>

                <label className="block mb-4">
                  <span className="block font-mono text-[10px] uppercase tracking-widest text-muted-foreground mb-2">Title</span>
                  <input
                    value={title}
                    onChange={(e) => setField(f.id, { title: e.target.value })}
                    className="w-full bg-background border border-foreground/20 focus:border-accent outline-none px-3 py-2"
                  />
                </label>
                <label className="block mb-4">
                  <span className="block font-mono text-[10px] uppercase tracking-widest text-muted-foreground mb-2">Body</span>
                  <textarea
                    value={body}
                    onChange={(e) => setField(f.id, { body: e.target.value })}
                    rows={4}
                    className="w-full bg-background border border-foreground/20 focus:border-accent outline-none px-3 py-2 text-sm leading-relaxed"
                  />
                </label>
                <label className="block mb-4">
                  <span className="block font-mono text-[10px] uppercase tracking-widest text-muted-foreground mb-2">Reference (optional)</span>
                  <input
                    value={reference}
                    onChange={(e) => setField(f.id, { reference: e.target.value })}
                    placeholder="McKinsey · State of AI 2025"
                    className="w-full bg-background border border-foreground/20 focus:border-accent outline-none px-3 py-2 text-sm"
                  />
                </label>
                <label className="block mb-4">
                  <span className="block font-mono text-[10px] uppercase tracking-widest text-muted-foreground mb-2">Display time (seconds)</span>
                  <input
                    type="number"
                    min={1}
                    max={300}
                    value={duration_seconds}
                    onChange={(e) => {
                      const v = parseInt(e.target.value || "5", 10);
                      setField(f.id, { duration_seconds: Number.isNaN(v) ? 5 : v });
                    }}
                    className="w-32 bg-background border border-foreground/20 focus:border-accent outline-none px-3 py-2 text-sm"
                  />
                </label>

                {dirty && (
                  <button
                    onClick={() => onSave(f)}
                    className="px-3 py-2 bg-foreground text-background font-mono text-[10px] uppercase tracking-widest hover:opacity-90"
                  >
                    Save changes
                  </button>
                )}
              </section>
            );
          })}
        </div>

        <section className="mt-12 border border-dashed border-foreground/20 p-6">
          <h2 className="text-xl font-medium mb-1">Add a fact</h2>
          <p className="text-sm text-muted-foreground mb-5">
            Keep it short and punchy — set how long it stays on screen.
          </p>
          <label className="block mb-4">
            <span className="block font-mono text-[10px] uppercase tracking-widest text-muted-foreground mb-2">Title</span>
            <input
              value={neu.title}
              onChange={(e) => setNeu((p) => ({ ...p, title: e.target.value }))}
              placeholder="AI literacy outperforms tooling"
              className="w-full bg-background border border-foreground/20 focus:border-accent outline-none px-3 py-2"
            />
          </label>
          <label className="block mb-4">
            <span className="block font-mono text-[10px] uppercase tracking-widest text-muted-foreground mb-2">Body</span>
            <textarea
              value={neu.body}
              onChange={(e) => setNeu((p) => ({ ...p, body: e.target.value }))}
              rows={4}
              className="w-full bg-background border border-foreground/20 focus:border-accent outline-none px-3 py-2 text-sm leading-relaxed"
              placeholder="Teams that invest in fluency see 2.3× more value from the same generative tools."
            />
          </label>
          <label className="block mb-5">
            <span className="block font-mono text-[10px] uppercase tracking-widest text-muted-foreground mb-2">Reference (optional)</span>
            <input
              value={neu.reference}
              onChange={(e) => setNeu((p) => ({ ...p, reference: e.target.value }))}
              className="w-full bg-background border border-foreground/20 focus:border-accent outline-none px-3 py-2 text-sm"
            />
          </label>
          <label className="block mb-5">
            <span className="block font-mono text-[10px] uppercase tracking-widest text-muted-foreground mb-2">Display time (seconds)</span>
            <input
              type="number"
              min={1}
              max={300}
              value={neu.duration_seconds}
              onChange={(e) => {
                const v = parseInt(e.target.value || "5", 10);
                setNeu((p) => ({ ...p, duration_seconds: Number.isNaN(v) ? 5 : v }));
              }}
              className="w-32 bg-background border border-foreground/20 focus:border-accent outline-none px-3 py-2 text-sm"
            />
          </label>
          <button
            onClick={onCreate}
            className="px-3 py-2 bg-foreground text-background font-mono text-[10px] uppercase tracking-widest hover:opacity-90"
          >
            Add fact
          </button>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
