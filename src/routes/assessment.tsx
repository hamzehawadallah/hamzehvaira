import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useServerFn } from "@tanstack/react-start";
import { finalizeAttempt, beginAttempt as beginAttemptServerFn, loadAttemptByToken, saveAnswer as saveAnswerFn } from "@/lib/assessment.functions";
import { getPreambleConfig, savePreambleAnswer, type PreambleKey } from "@/lib/preamble.functions";
import { lookupOrgBySlug } from "@/lib/client-admin.functions";
import { getInvitationByToken, acceptInvitation } from "@/lib/organizations.functions";
import { listDimensionIntros } from "@/lib/dimension-intros.functions";
import { SiteHeader, SiteFooter } from "@/components/site-chrome";
import { toast } from "sonner";

export const Route = createFileRoute("/assessment")({
  validateSearch: (s: Record<string, unknown>) => ({
    org: (s.org as string) || "",
    invite: (s.invite as string) || "",
  }),
  head: () => ({ meta: [{ title: "VAIRA — Your AI Readiness Snapshot" }] }),
  component: AssessmentPage,
});

type Option = {
  id: string;
  label: string;
  body: string;
  score: number | null;
  preamble_value: string | null;
  position: number;
};
type Question = {
  id: string;
  position: number;
  tag: "preamble" | "readiness" | "willingness" | "intro";
  dimension: "digital" | "behavioural" | "functional" | "creative" | null;
  preamble_key: PreambleKey | null;
  prompt: string;
  helper_text: string | null;
  options: Option[];
  /** When set, this is a global preamble question — answers persist to assessment_attempts column, not attempt_answers. */
  is_preamble?: boolean;
  /** When set, this is a dimension separator screen (no answer required). */
  is_intro?: boolean;
  intro_eyebrow?: string | null;
};

const STORAGE_KEY = "aira.attempt";

function loadStored(): { id: string; token: string } | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function AssessmentPage() {
  const navigate = useNavigate();
  const { org: orgSlug, invite: inviteToken } = Route.useSearch();
  const finalize = useServerFn(finalizeAttempt);
  const beginAttemptFn = useServerFn(beginAttemptServerFn);
  const loadAttempt = useServerFn(loadAttemptByToken);
  const persistAnswer = useServerFn(saveAnswerFn);
  const persistPreamble = useServerFn(savePreambleAnswer);
  const loadPreamble = useServerFn(getPreambleConfig);
  const loadIntros = useServerFn(listDimensionIntros);
  const lookupOrg = useServerFn(lookupOrgBySlug);
  const getInvite = useServerFn(getInvitationByToken);
  const accept = useServerFn(acceptInvitation);
  const [orgInfo, setOrgInfo] = useState<{ id: string; name: string; sector: string | null; version_id: string | null } | null>(null);

  const [stage, setStage] = useState<"loading" | "intro" | "running" | "completed">("intro");
  const [previousAttempt, setPreviousAttempt] = useState<{ id: string; token: string } | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [emailLocked, setEmailLocked] = useState(false);
  const [starting, setStarting] = useState(false);

  const [questions, setQuestions] = useState<Question[] | null>(null);
  const [attemptId, setAttemptId] = useState<string | null>(null);
  const [reportToken, setReportToken] = useState<string | null>(null);
  const [versionId, setVersionId] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [cursor, setCursor] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Resolve org / invite first
  useEffect(() => {
    const stored = loadStored();
    // A stored attempt means we're most likely resuming straight into the questions.
    // Showing the loading stage keeps the marketing landing page from flashing up
    // for the whole duration of the fetches below only to be replaced.
    if (stored) setStage("loading");

    (async () => {
      // Org/invite resolution and the stored-attempt lookup don't depend on each
      // other, so run them together rather than one after the other.
      const [resolvedOrg, storedAttemptInfo] = await Promise.all([
        (async (): Promise<typeof orgInfo> => {
          if (inviteToken) {
            try {
              const r = await getInvite({ data: { token: inviteToken } });
              if (r.invitation && r.org) {
                setOrgInfo(r.org as any);
                setEmail(r.invitation.email);
                setEmailLocked(true);
                return r.org as any;
              }
            } catch {}
          } else if (orgSlug) {
            try {
              const r = await lookupOrg({ data: { slug: orgSlug } });
              if (r.org) {
                setOrgInfo(r.org as any);
                return r.org as any;
              }
            } catch {}
          }
          return null;
        })(),
        (async () => {
          if (!stored) return null;
          try {
            return await loadAttempt({ data: { attemptId: stored.id, reportToken: stored.token } });
          } catch {
            return null;
          }
        })(),
      ]);

      try {
        // If there's a stored attempt, prefer ITS version (e.g. from an activity invite).
        let vid: string | null = storedAttemptInfo?.versionId ?? null;
        if (!vid) vid = resolvedOrg?.version_id ?? null;
        if (!vid) {
          const { data: ver, error: vErr } = await supabase
            .from("assessment_versions")
            .select("id")
            .eq("is_active", true)
            .order("created_at", { ascending: false })
            .limit(1)
            .single();
          if (vErr) throw vErr;
          vid = ver.id;
        }
        setVersionId(vid);

        // Preamble, version questions and dimension intros are independent of one
        // another — fetching them concurrently turns three round-trips into one.
        const [preambleConfig, questionsRes, introsRes] = await Promise.all([
          loadPreamble(),
          supabase
            .from("questions")
            .select("id, position, tag, dimension, preamble_key, prompt, helper_text, question_options(id, label, body, score, preamble_value, position)")
            .eq("version_id", vid!)
            .neq("tag", "preamble")
            .order("position"),
          loadIntros().catch(() => ({ intros: [] as any[] })),
        ]);

        // Load global preamble (fixed across all versions)
        const preambleQs: Question[] = preambleConfig.questions.map((pq, i) => ({
          id: `preamble:${pq.key}`,
          position: i + 1,
          tag: "preamble",
          dimension: null,
          preamble_key: pq.key,
          prompt: pq.prompt,
          helper_text: pq.helper_text,
          is_preamble: true,
          options: pq.options.map((o, idx) => ({
            id: `preamble:${pq.key}:${o.value}`,
            label: String.fromCharCode(65 + idx),
            body: o.label,
            score: null,
            preamble_value: o.value,
            position: o.position,
          })),
        }));

        // Version questions (excluding any legacy per-version preamble rows)
        const { data: qs, error: qErr } = questionsRes;
        if (qErr) throw qErr;
        const versionQs: Question[] = (qs ?? []).map((q: any) => ({
          ...q,
          preamble_key: null,
          options: (q.question_options ?? []).sort((a: Option, b: Option) => a.position - b.position),
        }));

        // Group questions by dimension so each dimension's questions appear contiguously,
        // enabling a single intro separator before each dimension block.
        const DIM_ORDER = ["digital", "behavioural", "functional", "creative"] as const;
        const dimRank = (d: string | null) => {
          const i = d ? DIM_ORDER.indexOf(d as any) : -1;
          return i === -1 ? 999 : i;
        };
        const groupedQs = [...versionQs].sort((a, b) => {
          const da = dimRank(a.dimension);
          const db = dimRank(b.dimension);
          if (da !== db) return da - db;
          return a.position - b.position;
        });

        // Inject a separator screen before each dimension's first question
        const introByDim: Record<string, { eyebrow: string | null; title: string; body: string | null; enabled: boolean }> = {};
        for (const it of introsRes.intros ?? []) {
          if (it.enabled) introByDim[it.dimension] = it;
        }
        const withIntros: Question[] = [];
        const seenDims = new Set<string>();
        for (const q of groupedQs) {
          if (q.dimension && !seenDims.has(q.dimension) && introByDim[q.dimension]) {
            const intro = introByDim[q.dimension];
            withIntros.push({
              id: `intro:${q.dimension}`,
              position: 0,
              tag: "intro",
              dimension: q.dimension,
              preamble_key: null,
              prompt: intro.title,
              helper_text: intro.body,
              options: [],
              is_intro: true,
              intro_eyebrow: intro.eyebrow,
            });
            seenDims.add(q.dimension);
          }
          withIntros.push(q);
        }

        const merged = [
          ...preambleQs,
          ...withIntros.map((q, idx) => ({ ...q, position: preambleQs.length + idx + 1 })),
        ];
        setQuestions(merged);

        const r = stored ? storedAttemptInfo : null;
        if (stored && r && r.status === "in_progress") {
          setAttemptId(stored.id);
          setReportToken(stored.token);
          const preambleAnswers: Record<string, string> = {};
          for (const pq of preambleQs) {
            const k = pq.preamble_key!;
            const v = (r as any).preamble?.[k];
            if (v) preambleAnswers[pq.id] = `preamble:${k}:${v}`;
          }
          const all = { ...preambleAnswers, ...r.answers };
          setAnswers(all);
          const firstUnans = merged.findIndex((q) => !q.is_intro && !all[q.id]);
          if (firstUnans > 0) setCursor(firstUnans);
          setStage("running");
        } else if (stored && r && r.status === "completed") {
          setPreviousAttempt({ id: stored.id, token: stored.token });
          setStage("completed");
        } else {
          // No resumable attempt (none stored, or the stored token is stale/unreadable).
          // Fall through to the landing page — never leave the loading stage hanging.
          setStage("intro");
        }
      } catch (e: any) {
        console.error(e);
        setError(e.message ?? "Failed to load assessment");
        setStage("intro");
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orgSlug, inviteToken]);

  const beginAttempt = async () => {
    if (starting) return;
    if (!versionId || !questions) {
      // Don't swallow the click — tell the user why nothing happened.
      toast.message("Still loading the assessment — one moment.");
      return;
    }
    if (!name.trim() || !email.trim() || !/^\S+@\S+\.\S+$/.test(email)) {
      toast.error("Enter a name and a valid email");
      return;
    }
    setStarting(true);
    try {
      const ins = await beginAttemptFn({
        data: {
          versionId,
          name: name.trim(),
          email: email.trim().toLowerCase(),
          organizationId: orgInfo?.id ?? null,
        },
      });
      setAttemptId(ins.attemptId);
      setReportToken(ins.reportToken);
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ id: ins.attemptId, token: ins.reportToken }));
      if (inviteToken) {
        try { await accept({ data: { token: inviteToken, attemptId: ins.attemptId } }); } catch {}
      }
      setStage("running");
    } catch (e: any) {
      toast.error(e.message ?? "Could not start assessment");
    } finally {
      setStarting(false);
    }
  };

  const total = questions?.length ?? 0;
  const current = questions?.[cursor];
  const progress = total > 0 ? Math.round((cursor / total) * 100) : 0;
  const answeredCount = useMemo(() => Object.keys(answers).length, [answers]);

  const saveAnswer = async (q: Question, opt: Option) => {
    if (!attemptId || !reportToken) return;
    setAnswers((a) => ({ ...a, [q.id]: opt.id }));
    try {
      if (q.is_preamble && q.preamble_key && opt.preamble_value) {
        await persistPreamble({
          data: { attemptId, reportToken, key: q.preamble_key, value: opt.preamble_value },
        });
      } else {
        await persistAnswer({
          data: {
            attemptId,
            reportToken,
            questionId: q.id,
            optionId: opt.id,
            score: opt.score,
          },
        });
      }
    } catch (e: any) {
      toast.error("Could not save answer");
      console.error(e);
    }
  };

  const onChoose = async (opt: Option) => {
    if (!current) return;
    await saveAnswer(current, opt);
    setTimeout(() => {
      if (cursor < total - 1) setCursor(cursor + 1);
    }, 180);
  };

  const onSubmit = async () => {
    if (!attemptId || !reportToken) return;
    setSubmitting(true);
    try {
      const reportBaseUrl = typeof window !== "undefined" ? window.location.origin : undefined;
      const res = await finalize({ data: { attemptId, reportToken, reportBaseUrl } });
      if (res?.emailSent) {
        toast.success("Your report has been emailed to you.");
      } else if (res?.narrativeError) {
        toast.message("Report ready", {
          description: "Your report is opening here. The email copy could not be prepared this time.",
        });
      } else if (res?.emailError) {
        toast.message("Report ready", { description: `Email could not be sent: ${res.emailError}` });
      }
      navigate({ to: "/report/$attemptId", params: { attemptId }, search: { t: reportToken } });
    } catch (e: any) {
      toast.error(e.message ?? "Could not finalize");
      setSubmitting(false);
    }
  };

  if (error) {
    return (
      <Shell>
        <p className="font-mono text-xs text-destructive">{error}</p>
      </Shell>
    );
  }

  // ---- Resuming a stored attempt: hold a quiet screen rather than flashing the landing page ----
  if (stage === "loading") {
    return (
      <div className="min-h-screen bg-background text-foreground font-display flex flex-col">
        <SiteHeader />
        <main className="flex-1 max-w-xl mx-auto w-full px-6 py-32 flex items-start">
          <p className="font-mono text-xs uppercase tracking-[0.3em] text-muted-foreground animate-pulse">
            Restoring your assessment…
          </p>
        </main>
        <SiteFooter />
      </div>
    );
  }

  // ---- Completed: prompt to retake or view previous report ----
  if (stage === "completed" && previousAttempt) {
    const startFresh = () => {
      localStorage.removeItem(STORAGE_KEY);
      setPreviousAttempt(null);
      setAttemptId(null);
      setReportToken(null);
      setAnswers({});
      setCursor(0);
      setStage("intro");
    };
    return (
      <div className="min-h-screen bg-background text-foreground font-display flex flex-col">
        <SiteHeader />
        <main className="flex-1 max-w-xl mx-auto w-full px-6 py-16 md:py-24">
          <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-accent mb-6">
            Previous attempt detected
          </p>
          <h1 className="text-4xl md:text-5xl font-medium tracking-tight leading-[1.05] text-pretty mb-5">
            You've already completed VCL AI Readiness Assessment on this device.
          </h1>
          <p className="font-serif italic text-muted-foreground text-lg mb-12 leading-relaxed">
            Open your existing report, or start a fresh attempt. Starting fresh creates a brand-new submission — it won't overwrite the previous one.
          </p>

          <div className="flex flex-wrap gap-3">
            <button
              onClick={() =>
                navigate({
                  to: "/report/$attemptId",
                  params: { attemptId: previousAttempt.id },
                  search: { t: previousAttempt.token },
                })
              }
              className="px-8 py-4 bg-foreground text-background font-mono text-xs uppercase tracking-widest hover:bg-accent transition-colors"
            >
              View previous report →
            </button>
            <button
              onClick={startFresh}
              className="px-8 py-4 border border-border font-mono text-xs uppercase tracking-widest hover:border-foreground transition-colors"
            >
              Retake assessment
            </button>
          </div>
        </main>
        <SiteFooter />
      </div>
    );
  }

  // ---- Intro: landing page (kinetic editorial) ----
  if (stage === "intro") {
    const toc = [
      { id: "what-this-is", label: "01 / What this is" },
      { id: "how-it-works", label: "02 / How it works" },
      { id: "how-to-answer", label: "03 / How to answer" },
      { id: "what-youll-get", label: "04 / What you'll get" },
      { id: "start", label: "Start" },
    ];

    const scrollTo = (id: string) => {
      const el = document.getElementById(id);
      if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
    };

    const dimensions = [
      { n: "01", name: "Digital", body: "Technical fluency and data literacy." },
      { n: "02", name: "Behavioural", body: "Mindset, adaptability, and ethics." },
      { n: "03", name: "Functional", body: "Workflow integration and efficiency." },
      { n: "04", name: "Creative", body: "Innovation and generative potential." },
    ];

    return (
      <div className="min-h-screen bg-background text-foreground font-display flex flex-col selection:bg-accent/20">
        <SiteHeader />

        {/* In-page anchor nav */}
        <nav className="sticky top-0 z-40 bg-background/90 backdrop-blur-md border-b border-border">
          <div className="max-w-5xl mx-auto px-6 h-12 flex items-center gap-1 overflow-x-auto no-scrollbar">
            {toc.map((item) => (
              <button
                key={item.id}
                onClick={() => scrollTo(item.id)}
                className="shrink-0 px-3 py-1.5 font-mono text-[10px] uppercase tracking-widest text-muted-foreground hover:text-accent transition-colors whitespace-nowrap"
              >
                {item.label}
              </button>
            ))}
          </div>
        </nav>

        <main className="flex-1">
          {/* Hero */}
          <section id="hero" className="relative max-w-5xl mx-auto w-full px-6 md:px-12 pt-20 md:pt-28 pb-24 md:pb-32 overflow-hidden">
            {/* Rotating diamond graphic */}
            <div className="pointer-events-none absolute -top-10 -right-10 md:-top-16 md:-right-16 w-80 h-80 md:w-[28rem] md:h-[28rem] opacity-[0.12]">
              <svg viewBox="0 0 200 200" className="w-full h-full animate-[spin_80s_linear_infinite]">
                <circle cx="100" cy="100" r="80" fill="none" stroke="currentColor" strokeWidth="0.5" strokeDasharray="4 4" />
                <circle cx="100" cy="100" r="55" fill="none" stroke="currentColor" strokeWidth="0.5" />
                <path d="M100 20 L180 100 L100 180 L20 100 Z" fill="none" stroke="currentColor" strokeWidth="1" />
                <circle cx="100" cy="20" r="3" className="fill-accent" />
                <circle cx="180" cy="100" r="3" className="fill-accent" />
                <circle cx="100" cy="180" r="3" className="fill-accent" />
                <circle cx="20" cy="100" r="3" className="fill-accent" />
              </svg>
            </div>

            <div className="relative z-10 animate-reveal">
              <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-accent mb-6">
                VCL AI Readiness Assessment
              </p>
              <h1 className="text-5xl md:text-7xl lg:text-8xl font-medium leading-[0.95] tracking-tight text-pretty mb-10 max-w-3xl">
                VAIRA — Your AI <br />
                <span className="italic font-serif">Readiness Snapshot</span>
              </h1>
              <p className="font-serif italic text-muted-foreground text-xl md:text-2xl max-w-xl leading-relaxed mb-12">
                A short self-assessment that shows where you stand with AI today and where you're ready to grow. Takes about 10–15 minutes.
              </p>
              <button
                onClick={() => scrollTo("start")}
                className="group inline-flex items-center gap-8 bg-foreground text-background px-10 py-5 hover:bg-accent transition-all duration-500"
              >
                <span className="font-mono text-xs uppercase tracking-widest">Begin VAIRA</span>
                <svg className="w-5 h-5 group-hover:translate-x-1 transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M17 8l4 4m0 0l-4 4m4-4H3" />
                </svg>
              </button>
            </div>
          </section>

          <div className="max-w-5xl mx-auto w-full px-6 md:px-12 space-y-32 md:space-y-40 pb-24">
            {/* What this is */}
            <section id="what-this-is" className="grid md:grid-cols-12 gap-8 md:gap-12 items-start scroll-mt-24">
              <div className="md:col-span-4">
                <span className="font-mono text-[10px] tracking-widest uppercase text-accent">01 / What this is</span>
              </div>
              <div className="md:col-span-8">
                <h2 className="text-3xl md:text-4xl font-serif italic mb-8 leading-tight text-pretty">
                  A starting point for your own growth
                </h2>
                <p className="font-serif italic text-xl leading-relaxed text-muted-foreground max-w-2xl">
                  VAIRA gives you an honest picture of how ready you are to work with AI. There's no pass or fail — it's a starting point for your own growth, not a test. When you finish, you'll get a personal report you can act on right away.
                </p>
              </div>
            </section>

            {/* How it works — Four dimensions grid */}
            <section id="how-it-works" className="relative scroll-mt-24">
              <div className="mb-12 md:mb-16">
                <span className="font-mono text-[10px] tracking-widest uppercase text-accent block mb-4">02 / How it works</span>
                <h2 className="text-3xl md:text-4xl font-serif italic leading-tight">Four areas, two lenses</h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-px bg-border border border-border">
                {dimensions.map((d) => (
                  <div
                    key={d.n}
                    className="bg-background p-8 aspect-square flex flex-col justify-between group hover:bg-accent transition-colors duration-500"
                  >
                    <span className="font-mono text-xs text-muted-foreground group-hover:text-background transition-colors">
                      {d.n}
                    </span>
                    <div>
                      <h3 className="text-2xl font-serif italic mb-2 group-hover:text-background transition-colors">
                        {d.name}
                      </h3>
                      <p className="text-sm leading-snug text-muted-foreground group-hover:text-background/80 transition-colors">
                        {d.body}
                      </p>
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-12 md:ml-auto md:w-2/3">
                <p className="font-serif italic text-xl leading-relaxed text-muted-foreground">
                  You'll answer a series of short questions across these four areas. Each question looks at two things — what you can already do, and how keen you are to do more with AI. For each one, you pick the description that sounds most like you, from Beginner up to Leader.
                </p>
              </div>
            </section>

            {/* How to answer & What you'll get — paired */}
            <div className="grid md:grid-cols-2 gap-16 md:gap-24">
              <section id="how-to-answer" className="scroll-mt-24">
                <span className="font-mono text-[10px] tracking-widest uppercase text-accent block mb-4">03 / How to answer</span>
                <h2 className="text-2xl md:text-3xl font-serif italic mb-6 leading-tight text-pretty">
                  Be honest — it helps you most
                </h2>
                <p className="font-serif italic text-lg leading-relaxed text-muted-foreground">
                  Answer for where you are today, not where you'd like to be. There are no right answers, and nothing is scored against a target. The more honest you are, the more useful your report will be.
                </p>
              </section>

              <section id="what-youll-get" className="scroll-mt-24">
                <span className="font-mono text-[10px] tracking-widest uppercase text-accent block mb-4">04 / What you'll get</span>
                <h2 className="text-2xl md:text-3xl font-serif italic mb-6 leading-tight text-pretty">
                  Your personal readiness map
                </h2>
                <p className="font-serif italic text-lg leading-relaxed text-muted-foreground">
                  A personal report showing your readiness and willingness across all four areas, and where you land on the VAIRA map. It highlights your strengths and shows where a bit of focus will move you forward fastest.
                </p>
              </section>
            </div>

            {/* Start form */}
            <section id="start" className="pt-16 md:pt-20 pb-12 border-t border-border scroll-mt-24">
              <div className="max-w-xl">
                <span className="font-mono text-[10px] tracking-widest uppercase text-accent block mb-6">Start</span>
                <h2 className="text-4xl md:text-5xl font-serif italic mb-4 leading-tight">Begin VAIRA</h2>
                {orgInfo && (
                  <p className="font-mono text-[11px] uppercase tracking-[0.3em] text-muted-foreground mb-10">
                    Invited by <span className="text-foreground">{orgInfo.name}</span>
                  </p>
                )}
                {!orgInfo && <div className="mb-8" />}

                <div className="space-y-10 mb-12">
                  <label className="block group">
                    <span className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground block mb-2 group-focus-within:text-accent transition-colors">
                      Your name
                    </span>
                    <input
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Mahmoud Nabelsi"
                      className="w-full bg-transparent border-0 border-b border-border focus:border-accent outline-none py-4 font-serif text-2xl italic placeholder:text-muted-foreground/40 transition-colors"
                    />
                  </label>
                  <label className="block group">
                    <span className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground block mb-2 group-focus-within:text-accent transition-colors">
                      Email for your report
                    </span>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@company.com"
                      readOnly={emailLocked}
                      className="w-full bg-transparent border-0 border-b border-border focus:border-accent outline-none py-4 font-serif text-2xl italic placeholder:text-muted-foreground/40 transition-colors disabled:opacity-60"
                    />
                  </label>
                </div>

                <button
                  onClick={beginAttempt}
                  disabled={starting || !questions}
                  className="w-full md:w-auto group bg-foreground text-background px-12 py-6 flex items-center justify-between md:justify-start gap-12 hover:bg-accent transition-all duration-300 disabled:opacity-40"
                >
                  <span className="font-mono text-xs uppercase tracking-[0.2em]">
                    {starting ? "Preparing…" : !questions ? "Loading questions…" : "Start the assessment"}
                  </span>
                  <svg className="w-5 h-5 group-hover:translate-x-1 transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M14 5l7 7m0 0l-7 7m7-7H3" />
                  </svg>
                </button>

                <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground mt-8 leading-relaxed">
                  By starting, you agree to take part. Your answers create your personal report.
                </p>
              </div>
            </section>
          </div>
        </main>
        <SiteFooter />
      </div>
    );
  }

  // ---- Running ----
  if (!questions || !current) {
    return (
      <Shell>
        <p className="font-mono text-xs uppercase tracking-[0.3em] text-muted-foreground">
          Calibrating instrument…
        </p>
      </Shell>
    );
  }

  const answerableTotal = questions.filter((q) => !q.is_intro).length;
  const allAnswered = answeredCount >= answerableTotal;
  const isLast = cursor === total - 1;

  return (
    <div className="min-h-screen bg-background text-foreground font-display flex flex-col">
      <SiteHeader />
      <main className="flex-1 max-w-3xl mx-auto w-full px-6 py-12 md:py-16">
        <div className="mb-12">
          <div className="flex justify-between items-baseline mb-3">
            <span className="font-mono text-[10px] uppercase tracking-[0.3em] text-muted-foreground">
              {current.is_intro
                ? `${current.dimension} · intro`
                : current.tag === "preamble"
                ? "Context"
                : `${current.dimension} · ${current.tag}`}
            </span>
            <span className="font-mono text-[10px] uppercase tracking-[0.3em] text-muted-foreground">
              {cursor + 1} / {total}
            </span>
          </div>
          <div className="h-px bg-border relative">
            <div
              className="absolute left-0 top-0 h-px bg-accent transition-all duration-500"
              style={{ width: `${Math.max(progress, 2)}%` }}
            />
          </div>
        </div>

        {current.is_intro ? (
          <div key={current.id} className="animate-reveal">
            {current.intro_eyebrow && (
              <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-accent mb-6">
                {current.intro_eyebrow}
              </p>
            )}
            <h1 className="text-5xl md:text-6xl font-medium tracking-tight leading-[1.05] text-pretty mb-6 capitalize">
              {current.prompt}
            </h1>
            {current.helper_text && (
              <p className="font-serif italic text-muted-foreground text-xl leading-relaxed max-w-2xl mb-10 whitespace-pre-line">
                {current.helper_text}
              </p>
            )}
          </div>
        ) : (
          <div key={current.id} className="animate-reveal">
            <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-accent mb-6">
              Q{String(current.position).padStart(2, "0")}
            </p>
            <h1 className="text-3xl md:text-4xl font-medium tracking-tight leading-snug text-pretty mb-3">
              {current.prompt}
            </h1>
            {current.helper_text && (
              <p className="font-serif italic text-muted-foreground text-lg mb-10">
                {current.helper_text}
              </p>
            )}
            {!current.helper_text && <div className="mb-10" />}

            <div className="space-y-3">
              {current.options.map((opt) => {
                const selected = answers[current.id] === opt.id;
                return (
                  <button
                    key={opt.id}
                    onClick={() => onChoose(opt)}
                    className={[
                      "w-full text-left border p-5 transition-all duration-200 group",
                      selected
                        ? "border-foreground bg-foreground text-background"
                        : "border-border bg-card hover:border-foreground",
                    ].join(" ")}
                  >
                    <div className="flex items-start gap-5">
                      <span
                        className={[
                          "font-mono text-xs mt-0.5 transition-colors",
                          selected ? "text-background/70" : "text-muted-foreground group-hover:text-accent",
                        ].join(" ")}
                      >
                        {opt.label}
                      </span>
                      <span className="flex-1 text-base leading-relaxed">{opt.body}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="mt-12 flex justify-between items-center">
          <button
            onClick={() => setCursor((c) => Math.max(0, c - 1))}
            disabled={cursor === 0}
            className="font-mono text-[11px] uppercase tracking-widest text-muted-foreground hover:text-foreground disabled:opacity-30 disabled:hover:text-muted-foreground"
          >
            ← Previous
          </button>
          {isLast ? (
            <button
              onClick={onSubmit}
              disabled={!allAnswered || submitting}
              className="px-8 py-4 bg-foreground text-background font-mono text-xs uppercase tracking-widest hover:bg-accent transition-colors disabled:opacity-40"
            >
              {submitting ? "Generating your report…" : "Generate report →"}
            </button>
          ) : current.is_intro ? (
            <button
              onClick={() => setCursor((c) => Math.min(total - 1, c + 1))}
              className="px-8 py-4 bg-foreground text-background font-mono text-xs uppercase tracking-widest hover:bg-accent transition-colors"
            >
              Continue →
            </button>
          ) : (
            <button
              onClick={() => setCursor((c) => Math.min(total - 1, c + 1))}
              disabled={!answers[current.id]}
              className="font-mono text-[11px] uppercase tracking-widest text-foreground hover:text-accent disabled:opacity-30"
            >
              Next →
            </button>
          )}
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="block font-mono text-[10px] uppercase tracking-[0.3em] text-muted-foreground mb-2">
        {label}
      </span>
      {children}
    </label>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-background text-foreground font-display flex flex-col">
      <SiteHeader />
      <main className="flex-1 max-w-3xl mx-auto w-full px-6 py-32 text-center">
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}
