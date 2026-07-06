import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { SiteHeader, SiteFooter } from "@/components/site-chrome";
import {
  listVersions,
  createVersion,
  setVersionActive,
} from "@/lib/assessment-config.functions";

export const Route = createFileRoute("/_authenticated/admin/assessment/")({
  head: () => ({ meta: [{ title: "Assessment configuration · Admin — VCL AI Readiness Assessment" }] }),
  component: AssessmentVersionsPage,
});

type V = {
  id: string;
  version: string;
  title: string;
  is_active: boolean;
  created_at: string;
  questions: number;
};

function AssessmentVersionsPage() {
  const list = useServerFn(listVersions);
  const create = useServerFn(createVersion);
  const setActive = useServerFn(setVersionActive);
  const [versions, setVersions] = useState<V[] | null>(null);
  const [version, setVersion] = useState("");
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    try {
      const r = await list({ data: {} as never });
      setVersions(r.versions as V[]);
    } catch (e: any) {
      setError(e?.message ?? "Failed to load");
    }
  };
  useEffect(() => { load(); /* eslint-disable-next-line */ }, []);

  const onCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      await create({ data: { version, title } });
      setVersion(""); setTitle("");
      await load();
    } catch (e: any) {
      setError(e?.message ?? "Failed");
    } finally { setBusy(false); }
  };

  const onActivate = async (id: string, is_active: boolean) => {
    try {
      await setActive({ data: { id, is_active } });
      await load();
    } catch (e: any) {
      setError(e?.message ?? "Failed");
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground font-display flex flex-col">
      <SiteHeader />
      <main className="flex-1 max-w-6xl mx-auto w-full px-6 py-20">
        <p className="font-mono text-xs uppercase tracking-[0.3em] text-accent mb-4">
          Admin · Configuration
        </p>
        <div className="flex items-baseline justify-between flex-wrap gap-4 mb-12">
          <h1 className="text-5xl font-extrabold tracking-tighter">Assessment versions.</h1>
          <div className="flex items-baseline gap-6">
            <Link to="/admin/dimensions"
              className="font-mono text-[11px] uppercase tracking-widest text-muted-foreground hover:text-foreground">
              Dimension intros →
            </Link>
            <Link to="/admin/organizations"
              className="font-mono text-[11px] uppercase tracking-widest text-muted-foreground hover:text-foreground">
              Organizations →
            </Link>
          </div>
        </div>

        <form onSubmit={onCreate}
          className="border border-foreground p-6 mb-12 grid md:grid-cols-[160px_1fr_auto] gap-4 items-end">
          <div>
            <label className="font-mono text-[10px] uppercase tracking-[0.3em] text-muted-foreground block mb-2">
              Version code
            </label>
            <input required value={version} onChange={(e) => setVersion(e.target.value)}
              placeholder="2.3"
              className="w-full bg-transparent border-b border-foreground py-2 text-lg focus:outline-none" />
          </div>
          <div>
            <label className="font-mono text-[10px] uppercase tracking-[0.3em] text-muted-foreground block mb-2">
              Title
            </label>
            <input required value={title} onChange={(e) => setTitle(e.target.value)}
              placeholder="AI Readiness Assessment v2.3"
              className="w-full bg-transparent border-b border-foreground py-2 text-lg focus:outline-none" />
          </div>
          <button disabled={busy}
            className="px-6 py-3 bg-foreground text-background font-mono text-xs uppercase tracking-widest disabled:opacity-50">
            {busy ? "Creating…" : "Create version"}
          </button>
        </form>

        {error && (
          <div className="border border-destructive text-destructive p-4 mb-6 font-mono text-xs">
            {error}
          </div>
        )}

        {!versions ? (
          <p className="font-mono text-xs text-muted-foreground">Loading…</p>
        ) : versions.length === 0 ? (
          <p className="font-mono text-xs text-muted-foreground">No versions yet.</p>
        ) : (
          <div className="divide-y divide-border border border-border">
            {versions.map((v) => (
              <div key={v.id} className="p-6 flex items-center justify-between flex-wrap gap-4">
                <div>
                  <div className="flex items-baseline gap-3">
                    <span className="font-mono text-xs uppercase tracking-widest text-muted-foreground">
                      v{v.version}
                    </span>
                    {v.is_active && (
                      <span className="font-mono text-[10px] uppercase tracking-widest px-2 py-0.5 bg-accent text-accent-foreground">
                        active
                      </span>
                    )}
                  </div>
                  <h2 className="text-2xl font-bold tracking-tight mt-1">{v.title}</h2>
                  <p className="font-mono text-[11px] text-muted-foreground mt-1">
                    {v.questions} questions · created {new Date(v.created_at).toLocaleDateString()}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => onActivate(v.id, !v.is_active)}
                    className="px-4 py-2 border border-border text-xs font-mono uppercase tracking-widest hover:border-foreground">
                    {v.is_active ? "Deactivate" : "Make active"}
                  </button>
                  <Link to="/admin/assessment/$versionId" params={{ versionId: v.id }}
                    className="px-4 py-2 bg-foreground text-background text-xs font-mono uppercase tracking-widest">
                    Edit →
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
