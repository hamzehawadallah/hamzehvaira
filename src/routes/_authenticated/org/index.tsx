import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { SiteHeader, SiteFooter } from "@/components/site-chrome";
import { listMyClientOrgs } from "@/lib/client-admin.functions";

export const Route = createFileRoute("/_authenticated/org/")({
  head: () => ({ meta: [{ title: "Your organizations — VCL AI Readiness Assessment" }] }),
  component: OrgIndex,
});

type Org = { id: string; name: string; slug: string; sector: string | null };

function OrgIndex() {
  const list = useServerFn(listMyClientOrgs);
  const [orgs, setOrgs] = useState<Org[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    list({ data: {} as never })
      .then((r) => setOrgs(r.orgs as Org[]))
      .catch((e: any) => setError(e?.message ?? "Failed to load"));
  }, [list]);

  return (
    <div className="min-h-screen bg-background text-foreground font-display flex flex-col">
      <SiteHeader />
      <main className="flex-1 max-w-5xl mx-auto w-full px-6 py-20">
        <p className="font-mono text-xs uppercase tracking-[0.3em] text-accent mb-4">Client admin · VCL AI Readiness Assessment</p>
        <h1 className="text-5xl font-extrabold tracking-tighter mb-12">Your organizations.</h1>

        {error && <p className="font-mono text-xs text-destructive mb-4">{error}</p>}

        {orgs === null ? (
          <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">Loading…</p>
        ) : orgs.length === 0 ? (
          <div className="border border-dashed border-border p-8">
            <p className="font-serif italic text-muted-foreground">
              You're not yet an admin of any organization. Ask a super admin to assign you.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {orgs.map((o) => (
              <li key={o.id} className="py-5 flex items-center justify-between gap-4">
                <div>
                  <p className="text-lg font-medium">{o.name}</p>
                  <p className="text-sm text-muted-foreground mt-1">{o.sector ?? "—"} · {o.slug}</p>
                </div>
                <Link
                  to="/org/$id"
                  params={{ id: o.id }}
                  className="font-mono text-[11px] uppercase tracking-widest text-foreground hover:text-accent"
                >
                  Open dashboard →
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
