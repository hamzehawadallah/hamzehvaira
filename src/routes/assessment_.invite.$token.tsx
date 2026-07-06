import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { SiteHeader, SiteFooter } from "@/components/site-chrome";
import { resolveInvite, beginActivityAttempt } from "@/lib/activities.functions";

export const Route = createFileRoute("/assessment_/invite/$token")({
  head: () => ({ meta: [{ title: "VAIRA — Invitation" }] }),
  component: InvitePage,
});

type ResolvedInvite = Awaited<ReturnType<typeof resolveInvite>>;

function InvitePage() {
  const { token } = Route.useParams();
  const navigate = useNavigate();
  const resolve = useServerFn(resolveInvite);
  const begin = useServerFn(beginActivityAttempt);

  const [state, setState] = useState<{ kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; data: Extract<ResolvedInvite, { ok: true }> }>({ kind: "loading" });
  const [name, setName] = useState("");
  const [starting, setStarting] = useState(false);
  const [resubmit, setResubmit] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const r = await resolve({ data: { token } });
        if (!r.ok) {
          setState({ kind: "error", message: "This invitation link is not valid or has expired." });
          return;
        }
        setName(r.participant.name ?? "");
        setState({ kind: "ready", data: r });
      } catch (e: any) {
        setState({ kind: "error", message: e?.message ?? "Failed to load invitation" });
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const startNow = async (opts: { resubmit?: boolean } = {}) => {
    if (state.kind !== "ready") return;
    setStarting(true);
    try {
      const r = await begin({ data: { token, name: name.trim() || state.data.participant.email, resubmit: opts.resubmit } });
      // Persist attempt so /assessment can resume it
      try {
        localStorage.setItem("aira.attempt", JSON.stringify({ id: r.attemptId, token: r.reportToken }));
      } catch {}
      navigate({ to: "/assessment", search: { org: "", invite: "" } });
    } catch (e: any) {
      setState({ kind: "error", message: e?.message ?? "Could not start the assessment" });
    } finally {
      setStarting(false);
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground font-display flex flex-col">
      <SiteHeader />
      <main className="flex-1 max-w-3xl mx-auto w-full px-6 py-20">
        {state.kind === "loading" && (
          <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">Loading invitation…</p>
        )}
        {state.kind === "error" && (
          <>
            <p className="font-mono text-xs uppercase tracking-[0.3em] text-destructive mb-4">Invitation</p>
            <h1 className="text-4xl font-extrabold tracking-tighter mb-4">Sorry — we can't open this link.</h1>
            <p className="font-serif italic text-muted-foreground mb-8">{state.message}</p>
            <Link to="/" className="font-mono text-xs uppercase tracking-widest underline">Back to home →</Link>
          </>
        )}
        {state.kind === "ready" && (() => {
          const d = state.data;
          const heading = d.organization
            ? `${d.organization.name} — ${d.activity.name}`
            : d.activity.name;
          return (
            <>
              <p className="font-mono text-xs uppercase tracking-[0.3em] text-accent mb-4">
                {d.organization ? "Private invitation" : "Invitation"}
              </p>
              <h1 className="text-5xl font-extrabold tracking-tighter mb-3">{heading}</h1>
              <p className="font-serif italic text-muted-foreground mb-10">
                You're invited as <strong className="not-italic">{d.participant.email}</strong>.
              </p>

              {d.activity.status !== "active" && (
                <div className="border border-destructive p-6 mb-8">
                  <p className="font-mono text-xs uppercase tracking-widest text-destructive">This activity is closed.</p>
                  <p className="font-serif italic text-muted-foreground mt-2">Please contact the person who invited you.</p>
                </div>
              )}

              {d.activity.status === "active" && d.duplicate && !resubmit && (
                <div className="border border-foreground p-6 mb-8">
                  <h2 className="font-mono text-[10px] uppercase tracking-[0.3em] text-muted-foreground mb-3">Already submitted</h2>
                  <p className="text-lg mb-4">You've already completed this assessment for <strong>{d.activity.name}</strong>.</p>
                  <p className="font-serif italic text-muted-foreground mb-6">
                    You can open your previous report or start a brand new submission for this activity.
                  </p>
                  <div className="flex flex-wrap gap-3">
                    {d.duplicate.reportToken && (
                      <Link
                        to="/report/$attemptId"
                        params={{ attemptId: d.duplicate.attemptId }}
                        search={{ t: d.duplicate.reportToken }}
                        className="px-5 py-3 border border-foreground font-mono text-[11px] uppercase tracking-widest hover:bg-foreground hover:text-background transition-colors"
                      >
                        Open my previous report
                      </Link>
                    )}
                    <button
                      onClick={() => setResubmit(true)}
                      className="px-5 py-3 border border-foreground font-mono text-[11px] uppercase tracking-widest hover:bg-foreground hover:text-background transition-colors"
                    >
                      Submit again
                    </button>
                  </div>
                </div>
              )}

              {d.activity.status === "active" && (!d.duplicate || resubmit) && (
                <div className="border border-foreground p-6">
                  <h2 className="font-mono text-[10px] uppercase tracking-[0.3em] text-muted-foreground mb-4">Begin</h2>
                  <label className="block mb-5">
                    <span className="font-mono text-[10px] uppercase tracking-[0.3em] text-muted-foreground block mb-2">Your name</span>
                    <input
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full bg-transparent border-b border-foreground py-2 text-lg focus:outline-none"
                      placeholder="Your full name"
                    />
                  </label>
                  <button
                    onClick={() => startNow({ resubmit })}
                    disabled={starting || !name.trim()}
                    className="px-6 py-3 bg-foreground text-background font-mono text-xs uppercase tracking-widest hover:bg-accent transition-colors disabled:opacity-40"
                  >
                    {starting ? "Starting…" : d.inProgress && !resubmit ? "Resume the assessment" : "Start the assessment"}
                  </button>
                </div>
              )}
            </>
          );
        })()}
      </main>
      <SiteFooter />
    </div>
  );
}
