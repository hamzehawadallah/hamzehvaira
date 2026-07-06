import { useCallback, useEffect, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { listActiveFacts, type ReportFact } from "@/lib/facts.functions";



export function FactsCarousel() {
  const load = useServerFn(listActiveFacts);
  const [facts, setFacts] = useState<ReportFact[]>([]);
  const [idx, setIdx] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    let mounted = true;
    load()
      .then((r) => { if (mounted) setFacts(r.facts); })
      .catch(() => {/* ignore — facts are decorative */});
    return () => { mounted = false; };
  }, [load]);

  useEffect(() => {
    if (paused || facts.length <= 1) return;
    const durationMs = (facts[idx]?.duration_seconds ?? 5) * 1000;
    const t = setInterval(() => {
      setIdx((i) => (i + 1) % facts.length);
    }, durationMs);
    return () => clearInterval(t);
  }, [paused, facts, idx]);


  const prev = useCallback(() => {
    if (!facts.length) return;
    setIdx((i) => (i - 1 + facts.length) % facts.length);
  }, [facts.length]);
  const next = useCallback(() => {
    if (!facts.length) return;
    setIdx((i) => (i + 1) % facts.length);
  }, [facts.length]);

  if (!facts.length) return null;
  const f = facts[idx];

  return (
    <section
      aria-label="Did you know"
      className="mt-12 w-full max-w-2xl mx-auto border border-foreground/10 bg-background/60 backdrop-blur-sm"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <header className="flex items-center justify-between px-5 py-3 border-b border-foreground/10">
        <span className="font-mono text-[10px] uppercase tracking-[0.3em] text-accent">
          While you wait · Did you know
        </span>
        <span className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
          {String(idx + 1).padStart(2, "0")} / {String(facts.length).padStart(2, "0")}
        </span>
      </header>

      <div className="px-6 py-7 min-h-[200px] text-left">
        <h3 className="text-xl md:text-2xl font-medium tracking-tight mb-3">{f.title}</h3>
        <p className="text-sm md:text-base text-muted-foreground leading-relaxed mb-4 whitespace-pre-wrap">
          {f.body}
        </p>
        {f.reference && (
          <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground/70 border-l-2 border-accent/40 pl-3">
            Source · {f.reference}
          </p>
        )}
      </div>

      <footer className="flex items-center justify-between px-5 py-3 border-t border-foreground/10">
        <button
          type="button"
          onClick={prev}
          className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-widest text-muted-foreground hover:text-foreground transition-colors"
          aria-label="Previous fact"
        >
          <ChevronLeft className="h-3.5 w-3.5" /> Prev
        </button>
        <div className="flex items-center gap-1.5" aria-hidden="true">
          {facts.map((_, i) => (
            <span
              key={i}
              className={
                "h-1 w-6 transition-colors " +
                (i === idx ? "bg-accent" : "bg-foreground/15")
              }
            />
          ))}
        </div>
        <button
          type="button"
          onClick={next}
          className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-widest text-muted-foreground hover:text-foreground transition-colors"
          aria-label="Next fact"
        >
          Next <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </footer>
    </section>
  );
}
