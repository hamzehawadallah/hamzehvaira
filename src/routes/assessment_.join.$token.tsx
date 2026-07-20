import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { SiteHeader, SiteFooter } from "@/components/site-chrome";
import {
  resolvePublicActivity,
  lookupPublicActivityEmail,
  beginPublicActivityAttempt,
} from "@/lib/activities.functions";

export const Route = createFileRoute("/assessment_/join/$token")({
  head: () => ({ meta: [{ title: "VAIRA — Join the assessment" }] }),
  component: JoinPage,
});

type Resolved = Awaited<ReturnType<typeof resolvePublicActivity>>;
type Prior = Awaited<ReturnType<typeof lookupPublicActivityEmail>>;

function JoinPage() {
  const { token } = Route.useParams();
  const navigate = useNavigate();
  const resolve = useServerFn(resolvePublicActivity);
  const lookup = useServerFn(lookupPublicActivityEmail);
  const begin = useServerFn(beginPublicActivityAttempt);

  const [state, setState] = useState<
    | { kind: "loading" }
    | { kind: "error"; message: string }
    | { kind: "ready"; data: Extract<Resolved, { ok: true }> }
  >({ kind: "loading" });
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [prior, setPrior] = useState<Extract<Prior, { ok: true }> | null>(null);
  const [checking, setChecking] = useState(false);
  const [starting, setStarting] = useState(false);
  const [resubmit, setResubmit] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const r = await resolve({ data: { token } });
        if (!r.ok) {
          setState({
            kind: "error",
            message:
              r.reason === "disabled"
                ? "This link has been turned off by the organiser."
                : "This link is not valid or has expired.",
          });
          return;
        }
        setState({ kind: "ready", data: r });
      } catch (e: any) {
        setState({ kind: "error", message: e?.message ?? "Failed to load this activity" });
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  // Once the email looks complete, check whether this person already has an
  // attempt in this activity so we can offer resume / previous report.
  const checkEmail = async () => {
    const e = email.trim().toLowerCase();
    setPrior(null);
    setResubmit(false);
    if (!/^\S+@\S+\.\S+$/.test(e)) return;
    setChecking(true);
    try {
      const r = await lookup({ data: { token, email: e } });
      if (r.ok) setPrior(r);
    } catch {
      /* non-fatal — worst case they just start fresh */
    } finally {
      setChecking(false);
    }
  };

  const startNow = async (opts: { resubmit?: boolean } = {}) => {
    if (state.kind !== "ready") return;
    setStarting(true);
    try {
      const r = await begin({
        data: { token, name: name.trim(), email: email.trim(), resubmit: opts.resubmit },
      });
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

  const canStart = name.trim().length > 0 && /^\S+@\S+\.\S+$/.test(email.trim());

  return (
    <div className="min-h-screen bg-background text-foreground font-display flex flex-col">
      <SiteHeader />
      <main className="flex-1 max-w-3xl mx-auto w-full px-6 py-20">
        {state.kind === "loading" && (
          <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">Loading…</p>
        )}

        {state.kind === "error" && (
          <>
            <p className="font-mono text-xs uppercase tracking-[0.3em] text-destructive mb-4">Assessment</p>
            <h1 className="text-4xl font-extrabold tracking-tighter mb-4">Sorry — we can't open this link.</h1>
            <p className="font-serif italic text-muted-foreground mb-8">{state.message}</p>
            <Link to="/" className="font-mono text-xs uppercase tracking-widest underline">Back to home →</Link>
          </>
        )}

        {state.kind === "ready" && (() => {
          const d = state.data;
          const heading = d.organization ? `${d.organization.name} — ${d.activity.name}` : d.activity.name;
          const showForm = d.activity.status === "active" && (!prior?.duplicate || resubmit);
          return (
            <>
              <p className="font-mono text-xs uppercase tracking-[0.3em] text-accent mb-4">You're invited</p>
              <h1 className="text-5xl font-extrabold tracking-tighter mb-3">{heading}</h1>
              <p className="font-serif italic text-muted-foreground mb-10">
                Enter your details to take the assessment. Your response will be recorded under this activity.
              </p>

              {d.activity.status !== "active" && (
                <div className="border border-destructive p-6 mb-8">
                  <p className="font-mono text-xs uppercase tracking-widest text-destructive">This activity is closed.</p>
                  <p className="font-serif italic text-muted-foreground mt-2">
                    Please contact the person who shared this link.
                  </p>
                </div>
              )}

              {d.activity.status === "active" && prior?.duplicate && !resubmit && (
                <div className="border border-foreground p-6 mb-8">
                  <h2 className="font-mono text-[10px] uppercase tracking-[0.3em] text-muted-foreground mb-3">Already submitted</h2>
                  <p className="text-lg mb-4">
                    This email has already completed <strong>{d.activity.name}</strong>.
                  </p>
                  <div className="flex flex-wrap gap-3">
                    {prior.duplicate.reportToken && (
                      <Link
                        to="/report/$attemptId"
                        params={{ attemptId: prior.duplicate.attemptId }}
                        search={{ t: prior.duplicate.reportToken }}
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

              {showForm && (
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
                  <label className="block mb-5">
                    <span className="font-mono text-[10px] uppercase tracking-[0.3em] text-muted-foreground block mb-2">Your work email</span>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      onBlur={checkEmail}
                      className="w-full bg-transparent border-b border-foreground py-2 text-lg focus:outline-none"
                      placeholder="you@company.com"
                    />
                  </label>
                  <button
                    onClick={() => startNow({ resubmit })}
                    disabled={starting || checking || !canStart}
                    className="px-6 py-3 bg-foreground text-background font-mono text-xs uppercase tracking-widest hover:bg-accent transition-colors disabled:opacity-40"
                  >
                    {starting
                      ? "Starting…"
                      : prior?.inProgress && !resubmit
                        ? "Resume the assessment"
                        : "Start the assessment"}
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
