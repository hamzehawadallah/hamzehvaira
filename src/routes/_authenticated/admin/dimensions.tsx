import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { SiteHeader, SiteFooter } from "@/components/site-chrome";
import {
  listDimensionIntros,
  upsertDimensionIntro,
  DIMENSIONS,
} from "@/lib/dimension-intros.functions";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/admin/dimensions")({
  head: () => ({ meta: [{ title: "Dimension intros · Admin — VCL AI Readiness Assessment" }] }),
  component: DimensionIntrosPage,
});

type Intro = {
  id: string;
  dimension: (typeof DIMENSIONS)[number];
  eyebrow: string | null;
  title: string;
  body: string | null;
  enabled: boolean;
};

function DimensionIntrosPage() {
  const list = useServerFn(listDimensionIntros);
  const save = useServerFn(upsertDimensionIntro);
  const [intros, setIntros] = useState<Record<string, Intro>>({});
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    try {
      const r = await list();
      const map: Record<string, Intro> = {};
      for (const d of DIMENSIONS) {
        const existing = (r.intros as Intro[]).find((i) => i.dimension === d);
        map[d] = existing ?? { id: "", dimension: d, eyebrow: "", title: "", body: "", enabled: true };
      }
      setIntros(map);
    } catch (e: any) {
      setError(e?.message ?? "Failed");
    }
  };
  useEffect(() => { load(); /* eslint-disable-next-line */ }, []);

  const update = (d: string, patch: Partial<Intro>) =>
    setIntros((m) => ({ ...m, [d]: { ...m[d], ...patch } }));

  const saveOne = async (d: string) => {
    const i = intros[d];
    try {
      await save({ data: {
        dimension: d as any,
        eyebrow: i.eyebrow || null,
        title: i.title,
        body: i.body || null,
        enabled: i.enabled,
      }});
      toast.success(`Saved ${d}`);
      await load();
    } catch (e: any) {
      toast.error(e?.message ?? "Save failed");
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground font-display flex flex-col">
      <SiteHeader />
      <main className="flex-1 max-w-4xl mx-auto w-full px-6 py-20">
        <Link to="/admin/assessment"
          className="font-mono text-[11px] uppercase tracking-widest text-muted-foreground hover:text-foreground">
          ← Assessment
        </Link>
        <p className="font-mono text-xs uppercase tracking-[0.3em] text-accent mt-6 mb-4">
          Admin · Configuration
        </p>
        <h1 className="text-5xl font-extrabold tracking-tighter mb-2">Dimension intros.</h1>
        <p className="font-mono text-xs text-muted-foreground mb-10">
          Each enabled intro is shown as a separator screen before the first question of its dimension during the assessment.
        </p>

        {error && (
          <div className="border border-destructive text-destructive p-4 mb-6 font-mono text-xs">{error}</div>
        )}

        <div className="space-y-6">
          {DIMENSIONS.map((d) => {
            const i = intros[d];
            if (!i) return null;
            return (
              <div key={d} className="border border-border p-6">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-2xl font-bold tracking-tight capitalize">{d}</h2>
                  <label className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-widest">
                    <input type="checkbox" checked={i.enabled}
                      onChange={(e) => update(d, { enabled: e.target.checked })} />
                    Enabled
                  </label>
                </div>
                <label className="font-mono text-[10px] uppercase tracking-[0.3em] text-muted-foreground block mb-1">Eyebrow</label>
                <input value={i.eyebrow ?? ""} onChange={(e) => update(d, { eyebrow: e.target.value })}
                  placeholder="Dimension 01"
                  className="w-full bg-transparent border-b border-border py-1 mb-3 focus:outline-none focus:border-foreground" />
                <label className="font-mono text-[10px] uppercase tracking-[0.3em] text-muted-foreground block mb-1">Title</label>
                <input value={i.title} onChange={(e) => update(d, { title: e.target.value })}
                  placeholder="Digital"
                  className="w-full bg-transparent border-b border-border py-1 mb-3 focus:outline-none focus:border-foreground" />
                <label className="font-mono text-[10px] uppercase tracking-[0.3em] text-muted-foreground block mb-1">Body</label>
                <textarea value={i.body ?? ""} onChange={(e) => update(d, { body: e.target.value })} rows={4}
                  placeholder="What this dimension is about…"
                  className="w-full bg-transparent border border-border p-2 mb-4 focus:outline-none focus:border-foreground" />
                <button onClick={() => saveOne(d)}
                  className="px-4 py-2 bg-foreground text-background text-xs font-mono uppercase tracking-widest">
                  Save
                </button>
              </div>
            );
          })}
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
