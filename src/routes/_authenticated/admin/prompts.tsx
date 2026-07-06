import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { SiteHeader, SiteFooter } from "@/components/site-chrome";
import { listPrompts, upsertPrompt, resetPrompt } from "@/lib/prompts.functions";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

export const Route = createFileRoute("/_authenticated/admin/prompts")({
  head: () => ({ meta: [{ title: "AI prompts · Admin — VCL AI Readiness Assessment" }] }),
  component: PromptsPage,
});

type PromptRow = Awaited<ReturnType<typeof listPrompts>>["prompts"][number];

function PromptsPage() {
  const list = useServerFn(listPrompts);
  const save = useServerFn(upsertPrompt);
  const reset = useServerFn(resetPrompt);

  const [rows, setRows] = useState<PromptRow[]>([]);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);

  const reload = useCallback(async () => {
    const r = await list({ data: {} as never });
    setRows(r.prompts);
    setDrafts((prev) => {
      const next = { ...prev };
      for (const p of r.prompts) {
        if (next[p.key] === undefined) next[p.key] = p.template;
      }
      return next;
    });
  }, [list]);

  useEffect(() => { reload().catch((e: any) => toast.error(e?.message ?? "Load failed")); }, [reload]);

  const handleSave = async (key: string) => {
    setBusy(key);
    try {
      await save({ data: { key: key as any, template: drafts[key] ?? "" } });
      toast.success("Prompt saved");
      await reload();
    } catch (e: any) {
      toast.error(e?.message ?? "Save failed");
    } finally {
      setBusy(null);
    }
  };

  const handleReset = async (key: string, defaultTpl: string) => {
    if (!confirm("Reset this prompt to the built-in default?")) return;
    setBusy(key);
    try {
      await reset({ data: { key: key as any } });
      setDrafts((d) => ({ ...d, [key]: defaultTpl }));
      toast.success("Reset to default");
      await reload();
    } catch (e: any) {
      toast.error(e?.message ?? "Reset failed");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      <SiteHeader />
      <main className="flex-1 px-6 py-10 max-w-5xl mx-auto w-full space-y-10">
        <header className="space-y-2">
          <h1 className="font-mono text-2xl uppercase tracking-tight">AI prompts</h1>
          <p className="text-sm text-muted-foreground max-w-2xl">
            Edit the system prompts used to generate AI content. Use{" "}
            <code className="font-mono text-xs bg-muted px-1">{`{{variable}}`}</code>{" "}
            placeholders — they are substituted at runtime with the listed values.
          </p>
        </header>

        {rows.map((p) => {
          const draft = drafts[p.key] ?? p.template;
          const dirty = draft !== p.template;
          return (
            <section key={p.key} className="border border-border p-6 space-y-4">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="font-mono text-sm uppercase tracking-widest">{p.title}</h2>
                  <p className="text-xs text-muted-foreground mt-1">{p.description}</p>
                  <p className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mt-2">
                    {p.isCustom ? `Custom · updated ${p.updated_at?.slice(0, 19).replace("T", " ")}` : "Default (no override)"}
                  </p>
                </div>
                <div className="flex gap-2 shrink-0">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={busy === p.key || !p.isCustom}
                    onClick={() => handleReset(p.key, p.defaultTemplate)}
                  >
                    Reset to default
                  </Button>
                  <Button
                    size="sm"
                    disabled={busy === p.key || !dirty}
                    onClick={() => handleSave(p.key)}
                  >
                    {busy === p.key ? "Saving…" : "Save"}
                  </Button>
                </div>
              </div>

              <div>
                <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-1">
                  Variables
                </div>
                <div className="flex flex-wrap gap-2">
                  {p.variables.map((v) => (
                    <span
                      key={v.name}
                      title={v.description}
                      className="font-mono text-[10px] px-2 py-1 bg-muted border border-border cursor-help"
                    >
                      {`{{${v.name}}}`}
                    </span>
                  ))}
                </div>
              </div>

              <Textarea
                value={draft}
                onChange={(e) => setDrafts((d) => ({ ...d, [p.key]: e.target.value }))}
                rows={20}
                className="font-mono text-xs leading-relaxed"
                spellCheck={false}
              />
            </section>
          );
        })}
      </main>
      <SiteFooter />
    </div>
  );
}
