import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { SiteHeader, SiteFooter } from "@/components/site-chrome";
import { getOrgDashboard, removeParticipant } from "@/lib/client-admin.functions";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/org/$id/")({
  head: () => ({ meta: [{ title: "Organization dashboard — VCL AI Readiness Assessment" }] }),
  component: OrgDashboard,
});

type Org = { id: string; name: string; slug: string; sector: string | null };
type Attempt = {
  id: string;
  status: string;
  started_at: string;
  completed_at: string | null;
  respondent_name: string | null;
  respondent_email: string | null;
  matrix_cell: string | null;
  maturity_level: number | null;
  role_tier: string | null;
  fn_area: string | null;
  report_token: string | null;
};

function OrgDashboard() {
  const { id } = Route.useParams();
  const get = useServerFn(getOrgDashboard);
  const remove = useServerFn(removeParticipant);
  const [org, setOrg] = useState<Org | null>(null);
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);

  useEffect(() => {
    get({ data: { id } })
      .then((r) => {
        setOrg(r.org as Org);
        setAttempts(r.attempts as Attempt[]);
      })
      .catch((e: any) => setError(e?.message ?? "Failed to load"));
  }, [id, get]);

  const handleRemove = async (a: Attempt) => {
    const who = a.respondent_name || a.respondent_email || "this participant";
    if (!confirm(`Remove ${who} from this organization? This permanently deletes their assessment and answers.`)) return;
    setRemovingId(a.id);
    try {
      await remove({ data: { organizationId: id, attemptId: a.id, removeAllByEmail: true } });
      setAttempts((prev) => prev.filter((x) => x.id !== a.id && (a.respondent_email ? x.respondent_email !== a.respondent_email : true)));
      toast.success("Participant removed");
    } catch (e: any) {
      toast.error(e?.message ?? "Remove failed");
    } finally {
      setRemovingId(null);
    }
  };

  const shareLink = org && typeof window !== "undefined"
    ? `${window.location.origin}/assessment?org=${org.slug}`
    : "";

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareLink);
      toast.success("Invite link copied");
    } catch {
      toast.error("Copy failed");
    }
  };

  const completed = attempts.filter((a) => a.status === "completed");
  const inProgress = attempts.filter((a) => a.status !== "completed");

  return (
    <div className="min-h-screen bg-background text-foreground font-display flex flex-col">
      <SiteHeader />
      <main className="flex-1 max-w-6xl mx-auto w-full px-6 py-20">
        <Link to="/org" className="font-mono text-[11px] uppercase tracking-widest text-muted-foreground hover:text-foreground">
          ← Your organizations
        </Link>
        {org && (
          <>
            <p className="font-mono text-xs uppercase tracking-[0.3em] text-accent mt-6 mb-4">
              {org.sector ?? "Organization"}
            </p>
            <h1 className="text-5xl font-extrabold tracking-tighter mb-12">{org.name}</h1>
          </>
        )}

        {error && <p className="font-mono text-xs text-destructive mb-6">{error}</p>}

        {org && (
          <section className="border border-foreground p-6 mb-12">
            <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-muted-foreground mb-3">
              Invite respondents — share this link
            </p>
            <div className="flex flex-wrap items-center gap-4">
              <code className="flex-1 min-w-[280px] font-mono text-sm bg-muted px-3 py-2 break-all">
                {shareLink}
              </code>
              <button
                onClick={copyLink}
                className="px-6 py-3 border border-foreground font-mono text-xs uppercase tracking-widest hover:bg-foreground hover:text-background transition-colors"
              >
                Copy
              </button>
            </div>
            <p className="font-serif italic text-sm text-muted-foreground mt-3">
              Anyone with this link can take the assessment — their results will be attributed to {org.name}.
            </p>
          </section>
        )}

        <div className="grid md:grid-cols-3 gap-6 mb-6">
          <Stat label="Total attempts" value={attempts.length} />
          <Stat label="Completed" value={completed.length} />
          <Stat label="In progress" value={inProgress.length} />
        </div>

        <div className="mb-12">
          <Link
            to="/org/$id/aggregate"
            params={{ id }}
            className="inline-block px-6 py-3 border border-foreground font-mono text-xs uppercase tracking-widest hover:bg-foreground hover:text-background transition-colors"
          >
            View cohort report →
          </Link>
        </div>

        <div className="flex items-baseline justify-between border-b border-border pb-3 mb-6">
          <h3 className="text-xl font-medium tracking-tight">Completed assessments</h3>
        </div>
        {completed.length === 0 ? (
          <p className="font-serif italic text-muted-foreground mb-12">No completed assessments yet.</p>
        ) : (
          <ul className="divide-y divide-border mb-12">
            {completed.map((a) => (
              <li key={a.id} className="py-5 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-muted-foreground">
                    {a.completed_at ? new Date(a.completed_at).toLocaleString() : "—"}
                  </p>
                  <p className="text-lg mt-1 truncate">
                    <span className="font-medium">{a.respondent_name ?? "Anonymous"}</span>
                    <span className="text-muted-foreground"> · {a.respondent_email ?? "—"}</span>
                  </p>
                  <p className="text-sm text-muted-foreground mt-1">
                    {[a.role_tier?.replace(/_/g, " "), a.fn_area?.replace(/_/g, " ")].filter(Boolean).join(" · ") || "—"}
                    {" · "}{a.matrix_cell ?? "—"} · maturity {a.maturity_level?.toFixed(2) ?? "—"}
                  </p>
                </div>
                <Link
                  to="/report/$attemptId"
                  params={{ attemptId: a.id }}
                  search={{ t: a.report_token ?? "" }}
                  className="font-mono text-[11px] uppercase tracking-widest text-foreground hover:text-accent shrink-0"
                >
                  Open report →
                </Link>
                <button
                  onClick={() => handleRemove(a)}
                  disabled={removingId === a.id}
                  className="font-mono text-[11px] uppercase tracking-widest text-destructive hover:underline shrink-0 disabled:opacity-50"
                >
                  {removingId === a.id ? "Removing…" : "Remove"}
                </button>
              </li>
            ))}
          </ul>
        )}

        {inProgress.length > 0 && (
          <>
            <div className="flex items-baseline justify-between border-b border-border pb-3 mb-6">
              <h3 className="text-xl font-medium tracking-tight">In progress</h3>
            </div>
            <ul className="divide-y divide-border">
              {inProgress.map((a) => (
                <li key={a.id} className="py-4 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-muted-foreground">
                      Started {new Date(a.started_at).toLocaleString()}
                    </p>
                    <p className="text-base mt-1">
                      <span className="font-medium">{a.respondent_name ?? "Anonymous"}</span>
                      <span className="text-muted-foreground"> · {a.respondent_email ?? "—"}</span>
                    </p>
                  </div>
                  <button
                    onClick={() => handleRemove(a)}
                    disabled={removingId === a.id}
                    className="font-mono text-[11px] uppercase tracking-widest text-destructive hover:underline shrink-0 disabled:opacity-50"
                  >
                    {removingId === a.id ? "Removing…" : "Remove"}
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}

      </main>
      <SiteFooter />
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="border border-border bg-card p-6">
      <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-muted-foreground">{label}</p>
      <p className="text-5xl font-extrabold tracking-tighter tabular-nums mt-2">{value}</p>
    </div>
  );
}
