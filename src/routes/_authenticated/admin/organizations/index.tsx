import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { SiteHeader, SiteFooter } from "@/components/site-chrome";
import { listOrganizations, createOrganization } from "@/lib/organizations.functions";

export const Route = createFileRoute("/_authenticated/admin/organizations/")({
  head: () => ({ meta: [{ title: "Organizations · Admin — VCL AI Readiness Assessment" }] }),
  component: OrgsPage,
});

type Org = {
  id: string;
  name: string;
  slug: string;
  sector: string | null;
  created_at: string;
  admins: number;
  members: number;
};

function OrgsPage() {
  const router = useRouter();
  const list = useServerFn(listOrganizations);
  const create = useServerFn(createOrganization);
  const [orgs, setOrgs] = useState<Org[] | null>(null);
  const [name, setName] = useState("");
  const [sector, setSector] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    try {
      const r = await list({ data: {} as never });
      setOrgs(r.orgs as Org[]);
    } catch (e: any) {
      setError(e?.message ?? "Failed to load");
    }
  };

  useEffect(() => { load(); /* eslint-disable-next-line */ }, []);

  const onCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const r = await create({ data: { name, sector: sector || null } });
      setName(""); setSector("");
      await load();
      router.navigate({ to: "/admin/organizations/$id", params: { id: r.org.id } });
    } catch (e: any) {
      setError(e?.message ?? "Failed to create");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground font-display flex flex-col">
      <SiteHeader />
      <main className="flex-1 max-w-6xl mx-auto w-full px-6 py-20">
        <p className="font-mono text-xs uppercase tracking-[0.3em] text-accent mb-4">Admin · VCL AI Readiness Assessment</p>
        <div className="flex items-baseline justify-between flex-wrap gap-4 mb-12">
          <h1 className="text-5xl font-extrabold tracking-tighter">Organizations.</h1>
          <Link to="/me" className="font-mono text-[11px] uppercase tracking-widest text-muted-foreground hover:text-foreground">
            ← Attempts
          </Link>
        </div>

        <form onSubmit={onCreate} className="border border-foreground p-6 mb-12 grid md:grid-cols-[1.5fr_1fr_auto] gap-4 items-end">
          <div>
            <label className="font-mono text-[10px] uppercase tracking-[0.3em] text-muted-foreground block mb-2">
              Organization name
            </label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full bg-transparent border-b border-foreground py-2 text-lg focus:outline-none"
              placeholder="Acme Holdings"
            />
          </div>
          <div>
            <label className="font-mono text-[10px] uppercase tracking-[0.3em] text-muted-foreground block mb-2">
              Sector (optional)
            </label>
            <input
              value={sector}
              onChange={(e) => setSector(e.target.value)}
              className="w-full bg-transparent border-b border-foreground py-2 text-lg focus:outline-none"
              placeholder="Financial services"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="px-6 py-3 border border-foreground font-mono text-xs uppercase tracking-widest hover:bg-foreground hover:text-background transition-colors disabled:opacity-40"
          >
            {busy ? "Creating…" : "Create"}
          </button>
        </form>

        {error && (
          <p className="font-mono text-xs text-destructive mb-6">{error}</p>
        )}

        <div className="flex items-baseline justify-between border-b border-border pb-3 mb-6">
          <h3 className="text-xl font-medium tracking-tight">All organizations</h3>
          <span className="font-mono text-[10px] uppercase tracking-[0.3em] text-muted-foreground">
            {orgs?.length ?? 0} on record
          </span>
        </div>

        {orgs === null ? (
          <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">Loading…</p>
        ) : orgs.length === 0 ? (
          <p className="font-serif italic text-muted-foreground">No organizations yet.</p>
        ) : (
          <ul className="divide-y divide-border">
            {orgs.map((o) => (
              <li key={o.id} className="py-5 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-muted-foreground">
                    {new Date(o.created_at).toLocaleDateString()}
                  </p>
                  <p className="text-lg mt-1 font-medium truncate">{o.name}</p>
                  <p className="text-sm text-muted-foreground mt-1">
                    {o.sector ?? "—"} · {o.admins} admin{o.admins === 1 ? "" : "s"} · {o.members} member{o.members === 1 ? "" : "s"}
                  </p>
                </div>
                <Link
                  to="/admin/organizations/$id"
                  params={{ id: o.id }}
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
