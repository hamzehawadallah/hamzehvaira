import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { SiteHeader, SiteFooter } from "@/components/site-chrome";
import {
  getPreambleConfig,
  updatePreambleQuestion,
  upsertPreambleOption,
  deletePreambleOption,
  createPreambleQuestion,
  deletePreambleQuestion,
  LEGACY_PREAMBLE_KEYS,
  type PreambleQuestion,
} from "@/lib/preamble.functions";

export const Route = createFileRoute("/_authenticated/admin/preamble")({
  head: () => ({ meta: [{ title: "Context questions · Admin — VCL AI Readiness Assessment" }] }),
  component: PreambleAdminPage,
});

function PreambleAdminPage() {
  const loadCfg = useServerFn(getPreambleConfig);
  const saveQ = useServerFn(updatePreambleQuestion);
  const saveOpt = useServerFn(upsertPreambleOption);
  const delOpt = useServerFn(deletePreambleOption);
  const createQ = useServerFn(createPreambleQuestion);
  const delQ = useServerFn(deletePreambleQuestion);

  const [data, setData] = useState<PreambleQuestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [draftPrompts, setDraftPrompts] = useState<Record<string, { prompt: string; helper: string }>>({});
  const [newOpt, setNewOpt] = useState<Record<string, { value: string; label: string }>>({});
  const [newQ, setNewQ] = useState({ key: "", prompt: "", helper: "", axis: false });

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const r = await loadCfg();
      setData(r.questions);
    } catch (e: any) {
      toast.error(e?.message ?? "Load failed");
    } finally {
      setLoading(false);
    }
  }, [loadCfg]);

  useEffect(() => { reload(); }, [reload]);

  const onSavePrompt = async (q: PreambleQuestion) => {
    const draft = draftPrompts[q.key];
    if (!draft) return;
    try {
      await saveQ({ data: { key: q.key, prompt: draft.prompt, helper_text: draft.helper || null } });
      toast.success("Saved");
      await reload();
      setDraftPrompts((p) => { const n = { ...p }; delete n[q.key]; return n; });
    } catch (e: any) {
      toast.error(e?.message ?? "Save failed");
    }
  };

  const onToggleAxis = async (q: PreambleQuestion) => {
    try {
      await saveQ({ data: { key: q.key, prompt: q.prompt, helper_text: q.helper_text, is_benchmark_axis: !q.is_benchmark_axis } });
      toast.success(!q.is_benchmark_axis ? "Marked as benchmark axis" : "Removed from benchmark matrix");
      await reload();
    } catch (e: any) {
      toast.error(e?.message ?? "Save failed");
    }
  };

  const onDeleteQuestion = async (q: PreambleQuestion) => {
    const isLegacy = (LEGACY_PREAMBLE_KEYS as readonly string[]).includes(q.key);
    const warn = isLegacy
      ? `Delete "${q.key}"? This is a built-in question used by the report. Existing assessments keep their stored values but new respondents won't be asked.`
      : `Delete question "${q.key}"? All its options will be removed too.`;
    if (!confirm(warn)) return;
    try {
      await delQ({ data: { key: q.key } });
      await reload();
      toast.success("Question removed");
    } catch (e: any) {
      toast.error(e?.message ?? "Delete failed");
    }
  };

  const onCreateQuestion = async () => {
    if (!newQ.key || !newQ.prompt) {
      toast.error("Enter a key and a prompt");
      return;
    }
    try {
      await createQ({
        data: {
          key: newQ.key.trim(),
          prompt: newQ.prompt.trim(),
          helper_text: newQ.helper.trim() || null,
          is_benchmark_axis: newQ.axis,
        },
      });
      setNewQ({ key: "", prompt: "", helper: "", axis: false });
      await reload();
      toast.success("Question added");
    } catch (e: any) {
      toast.error(e?.message ?? "Create failed");
    }
  };

  const onEditOption = async (
    key: string,
    id: string,
    patch: { value?: string; label?: string; position?: number }
  ) => {
    const opt = data.find((q) => q.key === key)?.options.find((o) => o.id === id);
    if (!opt) return;
    try {
      await saveOpt({
        data: {
          id,
          key,
          value: patch.value ?? opt.value,
          label: patch.label ?? opt.label,
          position: patch.position ?? opt.position,
        },
      });
      await reload();
    } catch (e: any) {
      toast.error(e?.message ?? "Save failed");
    }
  };

  const onDeleteOption = async (id: string) => {
    if (!confirm("Delete this option? Existing responses using it are kept.")) return;
    try {
      await delOpt({ data: { id } });
      await reload();
      toast.success("Removed");
    } catch (e: any) {
      toast.error(e?.message ?? "Delete failed");
    }
  };

  const onAddOption = async (q: PreambleQuestion) => {
    const draft = newOpt[q.key];
    if (!draft?.value || !draft?.label) {
      toast.error("Enter both a value and a label");
      return;
    }
    try {
      const nextPos = (q.options[q.options.length - 1]?.position ?? 0) + 1;
      await saveOpt({
        data: { key: q.key, value: draft.value.trim(), label: draft.label.trim(), position: nextPos },
      });
      setNewOpt((p) => ({ ...p, [q.key]: { value: "", label: "" } }));
      await reload();
      toast.success("Added");
    } catch (e: any) {
      toast.error(e?.message ?? "Add failed");
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground font-display flex flex-col">
      <SiteHeader />
      <main className="flex-1 max-w-5xl mx-auto w-full px-6 py-16">
        <p className="font-mono text-xs uppercase tracking-[0.3em] text-accent mb-4">
          Admin · Context configuration
        </p>
        <h1 className="text-5xl font-extrabold tracking-tighter mb-3">Context questions.</h1>
        <p className="text-muted-foreground max-w-2xl mb-10">
          These questions are asked at the start of every assessment, regardless of version.
          Toggle “Use as benchmark axis” to make a question one of the dimensions of the benchmark matrix.
        </p>

        {loading && <p className="font-mono text-xs text-muted-foreground">Loading…</p>}

        <div className="space-y-12">
          {data.map((q) => {
            const draft = draftPrompts[q.key] ?? { prompt: q.prompt, helper: q.helper_text ?? "" };
            const isDirty = draftPrompts[q.key] !== undefined;
            const add = newOpt[q.key] ?? { value: "", label: "" };
            return (
              <section key={q.key} className="border border-foreground/10 p-6">
                <div className="flex items-start justify-between mb-4 gap-4 flex-wrap">
                  <div>
                    <div className="font-mono text-[10px] uppercase tracking-widest text-accent mb-1">
                      {q.key}
                    </div>
                    <h2 className="text-2xl font-medium">{q.prompt}</h2>
                  </div>
                  <div className="flex items-center gap-3">
                    <label className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-widest text-muted-foreground cursor-pointer">
                      <input
                        type="checkbox"
                        checked={q.is_benchmark_axis}
                        onChange={() => onToggleAxis(q)}
                        className="accent-accent"
                      />
                      Use as benchmark axis
                    </label>
                    <button
                      onClick={() => onDeleteQuestion(q)}
                      className="px-3 py-1.5 border border-foreground/20 font-mono text-[10px] uppercase tracking-widest text-muted-foreground hover:text-destructive hover:border-destructive"
                    >
                      Delete question
                    </button>
                  </div>
                </div>

                <div className="grid md:grid-cols-2 gap-4 mb-6">
                  <label className="block">
                    <span className="block font-mono text-[10px] uppercase tracking-widest text-muted-foreground mb-2">Prompt</span>
                    <input
                      value={draft.prompt}
                      onChange={(e) =>
                        setDraftPrompts((p) => ({ ...p, [q.key]: { ...draft, prompt: e.target.value } }))
                      }
                      className="w-full bg-background border border-foreground/20 focus:border-accent outline-none px-3 py-2"
                    />
                  </label>
                  <label className="block">
                    <span className="block font-mono text-[10px] uppercase tracking-widest text-muted-foreground mb-2">Helper text (optional)</span>
                    <input
                      value={draft.helper}
                      onChange={(e) =>
                        setDraftPrompts((p) => ({ ...p, [q.key]: { ...draft, helper: e.target.value } }))
                      }
                      className="w-full bg-background border border-foreground/20 focus:border-accent outline-none px-3 py-2"
                    />
                  </label>
                </div>
                {isDirty && (
                  <button
                    onClick={() => onSavePrompt(q)}
                    className="mb-6 px-3 py-2 bg-foreground text-background font-mono text-[10px] uppercase tracking-widest hover:opacity-90"
                  >
                    Save prompt
                  </button>
                )}

                <div className="border-t border-foreground/10 pt-5">
                  <div className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground mb-3">
                    Options ({q.options.length})
                  </div>
                  <div className="space-y-2">
                    {q.options.map((o) => (
                      <div key={o.id} className="grid grid-cols-[60px_1fr_2fr_auto] gap-3 items-center">
                        <input
                          type="number"
                          value={o.position}
                          onChange={(e) => onEditOption(q.key, o.id, { position: Number(e.target.value) })}
                          className="w-full px-2 py-1.5 bg-background border border-foreground/20 font-mono text-sm"
                        />
                        <input
                          value={o.value}
                          onChange={(e) => onEditOption(q.key, o.id, { value: e.target.value })}
                          className="w-full px-2 py-1.5 bg-background border border-foreground/20 font-mono text-sm"
                          placeholder="value_key"
                        />
                        <input
                          value={o.label}
                          onChange={(e) => onEditOption(q.key, o.id, { label: e.target.value })}
                          className="w-full px-2 py-1.5 bg-background border border-foreground/20 text-sm"
                          placeholder="Display label"
                        />
                        <button
                          onClick={() => onDeleteOption(o.id)}
                          className="px-3 py-1.5 border border-foreground/20 font-mono text-[10px] uppercase tracking-widest text-muted-foreground hover:text-destructive hover:border-destructive"
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>

                  <div className="mt-5 grid grid-cols-[60px_1fr_2fr_auto] gap-3 items-center">
                    <div className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground text-center">new</div>
                    <input
                      value={add.value}
                      onChange={(e) => setNewOpt((p) => ({ ...p, [q.key]: { ...add, value: e.target.value } }))}
                      placeholder="value_key"
                      className="w-full px-2 py-1.5 bg-background border border-dashed border-foreground/30 font-mono text-sm"
                    />
                    <input
                      value={add.label}
                      onChange={(e) => setNewOpt((p) => ({ ...p, [q.key]: { ...add, label: e.target.value } }))}
                      placeholder="Display label"
                      className="w-full px-2 py-1.5 bg-background border border-dashed border-foreground/30 text-sm"
                    />
                    <button
                      onClick={() => onAddOption(q)}
                      className="px-3 py-1.5 bg-accent text-accent-foreground font-mono text-[10px] uppercase tracking-widest"
                    >
                      Add
                    </button>
                  </div>
                </div>
              </section>
            );
          })}
        </div>

        {/* Add new question */}
        <section className="mt-12 border border-dashed border-foreground/20 p-6">
          <h2 className="text-xl font-medium mb-1">Add a context question</h2>
          <p className="text-sm text-muted-foreground mb-5">
            Key is the internal identifier (lowercase letters, numbers, underscores). It can't be changed later.
          </p>
          <div className="grid md:grid-cols-2 gap-4 mb-4">
            <label className="block">
              <span className="block font-mono text-[10px] uppercase tracking-widest text-muted-foreground mb-2">Key</span>
              <input
                value={newQ.key}
                onChange={(e) => setNewQ((p) => ({ ...p, key: e.target.value }))}
                placeholder="company_size"
                className="w-full bg-background border border-foreground/20 focus:border-accent outline-none px-3 py-2 font-mono text-sm"
              />
            </label>
            <label className="block">
              <span className="block font-mono text-[10px] uppercase tracking-widest text-muted-foreground mb-2">Prompt</span>
              <input
                value={newQ.prompt}
                onChange={(e) => setNewQ((p) => ({ ...p, prompt: e.target.value }))}
                placeholder="How large is your organisation?"
                className="w-full bg-background border border-foreground/20 focus:border-accent outline-none px-3 py-2"
              />
            </label>
            <label className="block md:col-span-2">
              <span className="block font-mono text-[10px] uppercase tracking-widest text-muted-foreground mb-2">Helper text (optional)</span>
              <input
                value={newQ.helper}
                onChange={(e) => setNewQ((p) => ({ ...p, helper: e.target.value }))}
                className="w-full bg-background border border-foreground/20 focus:border-accent outline-none px-3 py-2"
              />
            </label>
          </div>
          <label className="flex items-center gap-2 mb-5 font-mono text-[10px] uppercase tracking-widest text-muted-foreground cursor-pointer">
            <input
              type="checkbox"
              checked={newQ.axis}
              onChange={(e) => setNewQ((p) => ({ ...p, axis: e.target.checked }))}
              className="accent-accent"
            />
            Use as benchmark axis
          </label>
          <button
            onClick={onCreateQuestion}
            className="px-3 py-2 bg-foreground text-background font-mono text-[10px] uppercase tracking-widest hover:opacity-90"
          >
            Create question
          </button>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
