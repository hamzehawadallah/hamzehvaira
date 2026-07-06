import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { SiteHeader, SiteFooter } from "@/components/site-chrome";
import {
  getVersionDetail,
  upsertQuestion,
  deleteQuestion,
  upsertOption,
  deleteOption,
  DIMENSIONS,
  TAGS,
} from "@/lib/assessment-config.functions";

export const Route = createFileRoute("/_authenticated/admin/assessment/$versionId")({
  head: () => ({ meta: [{ title: "Edit assessment · Admin — VCL AI Readiness Assessment" }] }),
  component: VersionEditorPage,
});

type Opt = {
  id: string; position: number; label: string; body: string;
  score: number | null; preamble_value: string | null;
};
type Q = {
  id: string; position: number;
  tag: "readiness" | "willingness" | "preamble";
  dimension: "digital" | "behavioural" | "functional" | "creative" | null;
  preamble_key: string | null;
  prompt: string; helper_text: string | null;
  options: Opt[];
};
type V = { id: string; version: string; title: string; is_active: boolean };

function VersionEditorPage() {
  const { versionId } = Route.useParams();
  const detail = useServerFn(getVersionDetail);
  const saveQ = useServerFn(upsertQuestion);
  const delQ = useServerFn(deleteQuestion);

  const [version, setVersion] = useState<V | null>(null);
  const [questions, setQuestions] = useState<Q[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    try {
      const r = await detail({ data: { id: versionId } });
      setVersion(r.version as V);
      setQuestions(r.questions as Q[]);
    } catch (e: any) { setError(e?.message ?? "Failed"); }
  };
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [versionId]);

  const addQuestion = async () => {
    const nextPos = questions?.length ? Math.max(...questions.map((q) => q.position)) + 1 : 1;
    try {
      await saveQ({ data: {
        version_id: versionId, position: nextPos, tag: "readiness",
        dimension: "digital", preamble_key: null,
        prompt: "New question prompt", helper_text: null,
      }});
      await load();
    } catch (e: any) { setError(e?.message ?? "Failed"); }
  };

  const removeQuestion = async (id: string) => {
    if (!confirm("Delete this question and all its options?")) return;
    try { await delQ({ data: { id } }); await load(); }
    catch (e: any) { setError(e?.message ?? "Failed"); }
  };

  return (
    <div className="min-h-screen bg-background text-foreground font-display flex flex-col">
      <SiteHeader />
      <main className="flex-1 max-w-6xl mx-auto w-full px-6 py-20">
        <Link to="/admin/assessment"
          className="font-mono text-[11px] uppercase tracking-widest text-muted-foreground hover:text-foreground">
          ← Versions
        </Link>
        {version && (
          <>
            <p className="font-mono text-xs uppercase tracking-[0.3em] text-accent mt-6 mb-4">
              v{version.version} {version.is_active && "· active"}
            </p>
            <h1 className="text-5xl font-extrabold tracking-tighter mb-2">{version.title}</h1>
            <p className="font-mono text-xs text-muted-foreground mb-10">
              Dimensions are fixed by the framework: {DIMENSIONS.join(", ")}. Edit each question's tag (readiness / willingness / preamble),
              dimension, prompt and options. Option scores drive the readiness × willingness matrix.
            </p>
          </>
        )}

        {error && (
          <div className="border border-destructive text-destructive p-4 mb-6 font-mono text-xs">{error}</div>
        )}

        <div className="flex justify-between items-center mb-6">
          <h2 className="text-2xl font-bold tracking-tight">Questions ({questions?.length ?? 0})</h2>
          <button onClick={addQuestion}
            className="px-4 py-2 bg-foreground text-background text-xs font-mono uppercase tracking-widest">
            + Add question
          </button>
        </div>

        {!questions ? (
          <p className="font-mono text-xs text-muted-foreground">Loading…</p>
        ) : (
          <div className="space-y-6">
            {questions.map((q) => (
              <QuestionCard key={q.id} q={q} versionId={versionId} onChanged={load} onDelete={() => removeQuestion(q.id)} />
            ))}
          </div>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}

function QuestionCard({ q, versionId, onChanged, onDelete }: { q: Q; versionId: string; onChanged: () => void; onDelete: () => void }) {
  const saveQ = useServerFn(upsertQuestion);
  const saveO = useServerFn(upsertOption);
  const delO = useServerFn(deleteOption);

  const [position, setPosition] = useState(q.position);
  const [tag, setTag] = useState(q.tag);
  const [dimension, setDimension] = useState<Q["dimension"]>(q.dimension);
  const [preambleKey, setPreambleKey] = useState(q.preamble_key ?? "");
  const [prompt, setPrompt] = useState(q.prompt);
  const [helper, setHelper] = useState(q.helper_text ?? "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const saveQuestion = async () => {
    setBusy(true); setErr(null);
    try {
      await saveQ({ data: {
        id: q.id,
        version_id: versionId,
        position, tag,
        dimension: tag === "preamble" ? null : (dimension ?? "digital"),
        preamble_key: tag === "preamble" ? (preambleKey || null) : null,
        prompt,
        helper_text: helper || null,
      }});
      onChanged();
    } catch (e: any) { setErr(e?.message ?? "Failed"); }
    finally { setBusy(false); }
  };

  return (
    <div className="border border-border p-6">
      <div className="grid md:grid-cols-[80px_140px_160px_1fr_auto] gap-3 items-end mb-4">
        <div>
          <label className="font-mono text-[10px] uppercase tracking-[0.3em] text-muted-foreground block mb-1">Pos</label>
          <input type="number" value={position} onChange={(e) => setPosition(Number(e.target.value))}
            className="w-full bg-transparent border-b border-border py-1 focus:outline-none focus:border-foreground" />
        </div>
        <div>
          <label className="font-mono text-[10px] uppercase tracking-[0.3em] text-muted-foreground block mb-1">Tag</label>
          <select value={tag} onChange={(e) => setTag(e.target.value as Q["tag"])}
            className="w-full bg-transparent border-b border-border py-1 focus:outline-none">
            {TAGS.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        </div>
        <div>
          <label className="font-mono text-[10px] uppercase tracking-[0.3em] text-muted-foreground block mb-1">
            {tag === "preamble" ? "Preamble key" : "Dimension"}
          </label>
          {tag === "preamble" ? (
            <input value={preambleKey} onChange={(e) => setPreambleKey(e.target.value)}
              placeholder="role_tier"
              className="w-full bg-transparent border-b border-border py-1 focus:outline-none" />
          ) : (
            <select value={dimension ?? ""} onChange={(e) => setDimension(e.target.value as Q["dimension"])}
              className="w-full bg-transparent border-b border-border py-1 focus:outline-none">
              {DIMENSIONS.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
          )}
        </div>
        <div className="md:col-span-1" />
        <div className="flex gap-2">
          <button onClick={saveQuestion} disabled={busy}
            className="px-3 py-2 border border-foreground text-[11px] font-mono uppercase tracking-widest hover:bg-foreground hover:text-background disabled:opacity-50">
            {busy ? "…" : "Save"}
          </button>
          <button onClick={onDelete}
            className="px-3 py-2 border border-destructive text-destructive text-[11px] font-mono uppercase tracking-widest hover:bg-destructive hover:text-destructive-foreground">
            Delete
          </button>
        </div>
      </div>

      <label className="font-mono text-[10px] uppercase tracking-[0.3em] text-muted-foreground block mb-1">Prompt</label>
      <textarea value={prompt} onChange={(e) => setPrompt(e.target.value)} rows={2}
        className="w-full bg-transparent border border-border p-2 mb-3 focus:outline-none focus:border-foreground" />

      <label className="font-mono text-[10px] uppercase tracking-[0.3em] text-muted-foreground block mb-1">Helper text (optional)</label>
      <textarea value={helper} onChange={(e) => setHelper(e.target.value)} rows={1}
        className="w-full bg-transparent border border-border p-2 mb-4 focus:outline-none focus:border-foreground" />

      {err && <p className="font-mono text-xs text-destructive mb-3">{err}</p>}

      <OptionsEditor
        questionId={q.id}
        isPreamble={tag === "preamble"}
        options={q.options}
        onChanged={onChanged}
        saveO={saveO}
        delO={delO}
      />
    </div>
  );
}

function OptionsEditor({
  questionId, isPreamble, options, onChanged, saveO, delO,
}: {
  questionId: string;
  isPreamble: boolean;
  options: Opt[];
  onChanged: () => void;
  saveO: ReturnType<typeof useServerFn<typeof upsertOption>>;
  delO: ReturnType<typeof useServerFn<typeof deleteOption>>;
}) {
  const addOption = async () => {
    const nextPos = options.length ? Math.max(...options.map((o) => o.position)) + 1 : 1;
    try {
      await saveO({ data: {
        question_id: questionId, position: nextPos,
        label: String.fromCharCode(64 + nextPos),
        body: "New option",
        score: isPreamble ? null : 1,
        preamble_value: isPreamble ? "value" : null,
      }});
      onChanged();
    } catch (e) { console.error(e); }
  };

  return (
    <div className="border-t border-border pt-4 mt-2">
      <div className="flex justify-between items-center mb-3">
        <h3 className="font-mono text-[10px] uppercase tracking-[0.3em] text-muted-foreground">Options</h3>
        <button onClick={addOption}
          className="font-mono text-[10px] uppercase tracking-widest text-accent hover:text-foreground">
          + Add option
        </button>
      </div>
      {options.length === 0 ? (
        <p className="font-mono text-xs text-muted-foreground">No options yet.</p>
      ) : (
        <div className="space-y-2">
          {options.map((o) => (
            <OptionRow key={o.id} o={o} isPreamble={isPreamble}
              onSave={async (patch) => { await saveO({ data: { id: o.id, question_id: questionId, ...patch } as any }); onChanged(); }}
              onDelete={async () => { if (confirm("Delete option?")) { await delO({ data: { id: o.id } }); onChanged(); } }}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function OptionRow({
  o, isPreamble, onSave, onDelete,
}: {
  o: Opt; isPreamble: boolean;
  onSave: (patch: { position: number; label: string; body: string; score: number | null; preamble_value: string | null }) => Promise<void>;
  onDelete: () => Promise<void>;
}) {
  const [position, setPosition] = useState(o.position);
  const [label, setLabel] = useState(o.label);
  const [body, setBody] = useState(o.body);
  const [score, setScore] = useState<string>(o.score?.toString() ?? "");
  const [preambleValue, setPreambleValue] = useState(o.preamble_value ?? "");
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    try {
      await onSave({
        position, label, body,
        score: isPreamble ? null : (score === "" ? null : Number(score)),
        preamble_value: isPreamble ? (preambleValue || null) : null,
      });
    } finally { setBusy(false); }
  };

  return (
    <div className="grid md:grid-cols-[60px_80px_1fr_100px_auto] gap-2 items-center border border-border p-2">
      <input type="number" value={position} onChange={(e) => setPosition(Number(e.target.value))}
        className="bg-transparent border-b border-border py-1 px-1 text-sm focus:outline-none" />
      <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="A"
        className="bg-transparent border-b border-border py-1 px-1 text-sm focus:outline-none" />
      <input value={body} onChange={(e) => setBody(e.target.value)}
        className="bg-transparent border-b border-border py-1 px-1 text-sm focus:outline-none" />
      {isPreamble ? (
        <input value={preambleValue} onChange={(e) => setPreambleValue(e.target.value)} placeholder="value"
          className="bg-transparent border-b border-border py-1 px-1 text-sm focus:outline-none" />
      ) : (
        <input type="number" step="0.1" value={score} onChange={(e) => setScore(e.target.value)} placeholder="Score"
          className="bg-transparent border-b border-border py-1 px-1 text-sm focus:outline-none" />
      )}
      <div className="flex gap-1">
        <button onClick={save} disabled={busy}
          className="px-2 py-1 border border-foreground text-[10px] font-mono uppercase tracking-widest hover:bg-foreground hover:text-background disabled:opacity-50">
          {busy ? "…" : "Save"}
        </button>
        <button onClick={onDelete}
          className="px-2 py-1 border border-destructive text-destructive text-[10px] font-mono uppercase tracking-widest">
          ×
        </button>
      </div>
    </div>
  );
}
