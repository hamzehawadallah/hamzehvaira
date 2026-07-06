import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { SiteHeader, SiteFooter } from "@/components/site-chrome";
import { listActivities } from "@/lib/activities.functions";

export const Route = createFileRoute("/_authenticated/admin/activities/")({
  head: () => ({ meta: [{ title: "Activities · Admin — VAIRA" }] }),
  component: ActivitiesPage,
});

type Activity = Awaited<ReturnType<typeof listActivities>>["activities"][number];

function ActivitiesPage() {
  const list = useServerFn(listActivities);
  const [acts, setActs] = useState<Activity[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<"all" | "public" | string>("all");

  const load = async () => {
    try {
      const r = await list({ data: { organizationId: filter as any } });
      setActs(r.activities);
    } catch (e: any) { setError(e?.message ?? "Failed to load"); }
  };
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [filter]);

  return (
    <div className="min-h-screen bg-background text-foreground font-display flex flex-col">
      <SiteHeader />
      <main className="flex-1 max-w-6xl mx-auto w-full px-6 py-20">
        <p className="font-mono text-xs uppercase tracking-[0.3em] text-accent mb-4">Admin · Assessment activities</p>
        <div className="flex items-baseline justify-between flex-wrap gap-4 mb-10">
          <h1 className="text-5xl font-extrabold tracking-tighter">Activities.</h1>
          <Link
            to="/admin/activities/new"
            className="px-5 py-3 bg-foreground text-background font-mono text-xs uppercase tracking-widest hover:bg-accent transition-colors"
          >
            + New activity
          </Link>
        </div>

        <p className="font-serif italic text-muted-foreground mb-8 max-w-2xl">
          Every assessment is sent out as an activity. An activity ties a name, an organization (or Public),
          an assessment version, and a list of participants together. Each activity has its own report.
        </p>

        <div className="flex gap-2 mb-6 font-mono text-[10px] uppercase tracking-widest">
          {[
            { v: "all", label: "All" },
            { v: "public", label: "Public" },
          ].map((f) => (
            <button
              key={f.v}
              onClick={() => setFilter(f.v)}
              className={`px-3 py-1.5 border ${filter === f.v ? "border-foreground bg-foreground text-background" : "border-border text-muted-foreground hover:text-foreground"}`}
            >
              {f.label}
            </button>
          ))}
        </div>

        {error && <p className="font-mono text-xs text-destructive mb-4">{error}</p>}

        {acts === null ? (
          <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">Loading…</p>
        ) : acts.length === 0 ? (
          <p className="font-serif italic text-muted-foreground">No activities yet.</p>
        ) : (
          <ul className="divide-y divide-border">
            {acts.map((a) => (
              <li key={a.id} className="py-5 flex flex-wrap items-center justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-muted-foreground">
                    {new Date(a.created_at).toLocaleDateString()} ·{" "}
                    {a.organization ? a.organization.name : "Public"} ·{" "}
                    {a.version ? `${a.version.title} (${a.version.version})` : "—"}
                  </p>
                  <p className="text-lg mt-1 font-medium truncate">{a.name}</p>
                  <p className="text-sm text-muted-foreground mt-1">
                    {a.participants_count} invited · {a.completed_count} completed · {a.in_progress_count} in progress ·{" "}
                    <span className={a.status === "active" ? "text-accent" : "text-muted-foreground"}>{a.status}</span>
                  </p>
                </div>
                <Link
                  to="/admin/activities/$id"
                  params={{ id: a.id }}
                  className="font-mono text-[11px] uppercase tracking-widest text-foreground hover:text-accent shrink-0"
                >
                  Manage →
                </Link>
              </li>
            ))}
          </ul>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
