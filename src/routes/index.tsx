import { createFileRoute, Link } from "@tanstack/react-router";
import { SiteHeader, SiteFooter } from "@/components/site-chrome";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "VCL AI Readiness Assessment — Determine your AI readiness with precision" },
      {
        name: "description",
        content:
          "VCL AI Readiness Assessment is a 16-point diagnostic instrument that calibrates individual and organisational AI readiness across Digital, Behavioural, Functional, and Creative dimensions.",
      },
    ],
  }),
  component: LandingPage,
});

const DIMENSIONS = [
  {
    id: "01",
    name: "Digital",
    body: "Understanding how AI systems behave, their limitations, and the readiness to apply this understanding in real work.",
  },
  {
    id: "02",
    name: "Behavioural",
    body: "Comfort, accountability, and willingness to integrate AI visibly and responsibly into decisions and work.",
  },
  {
    id: "03",
    name: "Functional",
    body: "Readiness to adapt roles, workflows, and performance expectations — and willingness to act on that understanding.",
  },
  {
    id: "04",
    name: "Creative",
    body: "Using AI to enhance thinking, judgement, and problem framing, while maintaining human authority on the call.",
  },
];

function LandingPage() {
  return (
    <div className="min-h-screen bg-background text-foreground font-display">
      <SiteHeader />

      <main className="max-w-7xl mx-auto px-6 py-20">
        {/* HERO */}
        <section className="mb-32 animate-reveal">
          <div className="grid lg:grid-cols-[1fr_400px] gap-20">
            <div className="space-y-12">
              <div className="space-y-4">
                <p className="font-mono text-xs uppercase tracking-[0.3em] text-accent">
                  Diagnostic Instrument
                </p>
                <h1 className="text-5xl md:text-7xl font-extrabold tracking-tighter text-balance leading-[0.9]">
                  Determine your{" "}
                  <span className="font-serif italic font-medium">AI readiness</span>{" "}
                  with precision.
                </h1>
              </div>
              <p className="max-w-[45ch] text-xl text-muted-foreground leading-relaxed text-pretty italic font-serif">
                A 16-point diagnostic built for senior leaders to calibrate individual and
                organisational AI capability — not by tools adopted, but by mindset,
                behaviour, and functional preparedness.
              </p>
              <div className="flex flex-wrap gap-4">
                <Link
                  to="/assessment"
                  className="px-8 py-4 bg-foreground text-background font-mono text-sm uppercase tracking-widest hover:bg-accent transition-all active:scale-95"
                >
                  Begin Assessment
                </Link>
                <Link
                  to="/login"
                  className="px-8 py-4 border border-border font-mono text-sm uppercase tracking-widest hover:border-foreground transition-all"
                >
                  Admin sign in
                </Link>
              </div>
            </div>

            <div className="border-l border-border pl-12 flex flex-col justify-end">
              <div className="p-6 border border-border bg-card">
                <span className="block font-mono text-[10px] text-muted-foreground mb-3 uppercase tracking-widest">
                  Core Dimensions
                </span>
                <ul className="space-y-2 text-sm font-medium">
                  {DIMENSIONS.map((d) => (
                    <li key={d.id} className="flex justify-between">
                      <span>{d.name}</span>
                      <span className="text-accent font-mono">[{d.id}]</span>
                    </li>
                  ))}
                </ul>
                <div className="mt-6 pt-6 border-t border-border">
                  <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
                    Two lenses · Readiness × Willingness
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* METHODOLOGY */}
        <section id="methodology" className="mb-32">
          <div className="border-t border-border pt-12 mb-16">
            <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-muted-foreground mb-4">
              § 01 · Methodology
            </p>
            <h2 className="text-4xl md:text-5xl font-extrabold tracking-tighter max-w-3xl text-balance">
              Individual-level evidence beats institutional opinion.
            </h2>
            <p className="mt-6 max-w-[55ch] text-lg text-muted-foreground leading-relaxed text-pretty">
              Sixteen behaviourally anchored questions, completed in 7–9 minutes. No
              numeric self-rating, no obvious right answers — just scenarios that capture
              how you actually work with AI.
            </p>
          </div>

          <div id="dimensions" className="grid md:grid-cols-2 lg:grid-cols-4 gap-px bg-border">
            {DIMENSIONS.map((d) => (
              <article key={d.id} className="bg-background p-8 min-h-[260px] flex flex-col">
                <p className="font-mono text-xs text-accent tracking-widest mb-6">[{d.id}]</p>
                <h3 className="text-2xl font-serif italic font-medium mb-3">{d.name}</h3>
                <p className="text-sm text-muted-foreground leading-relaxed mt-auto">
                  {d.body}
                </p>
              </article>
            ))}
          </div>
        </section>

        {/* THREE-LAYER ARCHITECTURE */}
        <section className="mb-32">
          <div className="border-t border-border pt-12 mb-16">
            <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-muted-foreground mb-4">
              § 02 · Report architecture
            </p>
            <h2 className="text-4xl md:text-5xl font-extrabold tracking-tighter max-w-3xl text-balance">
              Three diagnostic layers, one coherent picture.
            </h2>
          </div>

          <div className="grid lg:grid-cols-3 gap-12">
            {[
              {
                n: "I",
                title: "Headline",
                q: "What level am I at, and what is my trajectory?",
                body: "Beginner · Explorer · Practitioner · Leader. Anchored to the overall score on a 1.0–4.0 scale.",
              },
              {
                n: "II",
                title: "Profile texture",
                q: "What kind of professional am I in my relationship with AI?",
                body: "A 3×3 Readiness × Willingness matrix places you in one of nine diagnostic types — from Integrated Practitioner to Reluctant Expert.",
              },
              {
                n: "III",
                title: "Dimensional fit",
                q: "Where is my profile strong or weak relative to what my role actually needs?",
                body: "A four-axis radar overlays your shape against a role-calibrated ideal. Gaps become development edges; surpluses become strengths to leverage.",
              },
            ].map((l) => (
              <div key={l.n} className="border-l-2 border-accent pl-8">
                <p className="font-mono text-xs uppercase tracking-widest text-accent mb-4">
                  Layer {l.n} — {l.title}
                </p>
                <p className="text-lg font-medium font-serif italic mb-4 leading-snug">
                  "{l.q}"
                </p>
                <p className="text-sm text-muted-foreground leading-relaxed">{l.body}</p>
              </div>
            ))}
          </div>
        </section>

        {/* CTA */}
        <section className="border-t border-border pt-20 text-center">
          <h2 className="text-4xl md:text-6xl font-extrabold tracking-tighter mb-6 text-balance">
            Calibrate where you actually stand.
          </h2>
          <p className="text-lg text-muted-foreground mb-10 max-w-xl mx-auto">
            Seven to nine minutes. Sixteen questions. One evidence-based report.
          </p>
          <Link
            to="/assessment"
            className="inline-block px-10 py-5 bg-foreground text-background font-mono text-sm uppercase tracking-widest hover:bg-accent transition-all"
          >
            Begin the assessment
          </Link>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
