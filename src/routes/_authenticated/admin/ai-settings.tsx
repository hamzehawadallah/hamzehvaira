import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { SiteHeader, SiteFooter } from "@/components/site-chrome";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { getAiSettings, saveAiSettings, testAiConnection } from "@/lib/ai-settings.functions";

export const Route = createFileRoute("/_authenticated/admin/ai-settings")({
  head: () => ({ meta: [{ title: "AI provider · Admin" }] }),
  component: AiSettingsPage,
});

type Provider = "anthropic" | "gemini" | "lovable";

const MODEL_SUGGESTIONS: Record<Provider, { value: string; label: string }[]> = {
  anthropic: [
    { value: "claude-sonnet-4-5-20250929", label: "Claude Sonnet 4.5 (recommended)" },
    { value: "claude-opus-4-20250514", label: "Claude Opus 4" },
    { value: "claude-3-5-haiku-20241022", label: "Claude 3.5 Haiku (fast)" },
  ],
  gemini: [
    { value: "gemini-2.5-pro", label: "Gemini 2.5 Pro" },
    { value: "gemini-2.5-flash", label: "Gemini 2.5 Flash" },
  ],
  lovable: [
    { value: "google/gemini-3-flash-preview", label: "Gemini 3 Flash (Lovable AI)" },
    { value: "openai/gpt-5", label: "GPT-5 (Lovable AI)" },
  ],
};

function AiSettingsPage() {
  const load = useServerFn(getAiSettings);
  const save = useServerFn(saveAiSettings);
  const test = useServerFn(testAiConnection);

  const [provider, setProvider] = useState<Provider>("anthropic");
  const [model, setModel] = useState("claude-sonnet-4-5-20250929");
  const [enabled, setEnabled] = useState(true);
  const [keyStatus, setKeyStatus] = useState({ anthropic: false, gemini: false, lovable: false });
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    load({ data: {} as never })
      .then((r) => {
        setProvider(r.provider as Provider);
        setModel(r.model);
        setEnabled(r.enabled);
        setKeyStatus({
          anthropic: r.hasAnthropicKey,
          gemini: r.hasGeminiKey,
          lovable: r.hasLovableKey,
        });
        setLoaded(true);
      })
      .catch((e: any) => toast.error(e?.message ?? "Failed to load AI settings"));
  }, [load]);

  const onProviderChange = (p: Provider) => {
    setProvider(p);
    // Reset to the first suggestion when switching providers, unless current model already fits.
    const suggestions = MODEL_SUGGESTIONS[p];
    if (!suggestions.some((s) => s.value === model)) {
      setModel(suggestions[0].value);
    }
  };

  const onSave = async () => {
    setBusy(true);
    try {
      await save({ data: { provider, model: model.trim(), enabled } });
      toast.success("AI settings saved");
    } catch (e: any) {
      toast.error(e?.message ?? "Save failed");
    } finally {
      setBusy(false);
    }
  };

  const onTest = async () => {
    setBusy(true);
    try {
      const r = await test({ data: {} as never });
      toast.success(`Connection ok — model replied: ${r.sample || "(empty)"}`);
    } catch (e: any) {
      toast.error(e?.message ?? "Test failed");
    } finally {
      setBusy(false);
    }
  };

  const currentKeyOk = keyStatus[provider];

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <SiteHeader />

      <main className="flex-1 max-w-3xl w-full mx-auto px-6 py-10 space-y-8">
        <header>
          <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground mb-2">
            Admin · AI provider
          </p>
          <h1 className="text-3xl font-semibold tracking-tight">AI integration</h1>
          <p className="text-sm text-muted-foreground mt-2 max-w-xl">
            Choose which AI provider powers narrative generation, benchmarks and organisation summaries.
            Claude is the recommended default.
          </p>
        </header>

        {!loaded ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : (
          <section className="space-y-6 border border-border rounded-lg p-6 bg-card">
            <div className="flex items-center justify-between">
              <div>
                <Label className="font-mono text-xs uppercase tracking-widest">AI enabled</Label>
                <p className="text-xs text-muted-foreground mt-1">
                  When off, all AI generation calls will throw an error.
                </p>
              </div>
              <Switch checked={enabled} onCheckedChange={setEnabled} />
            </div>

            <div className="space-y-2">
              <Label className="font-mono text-xs uppercase tracking-widest">Provider</Label>
              <div className="grid grid-cols-3 gap-2">
                {(["anthropic", "gemini", "lovable"] as Provider[]).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => onProviderChange(p)}
                    className={`text-left border rounded-md p-3 transition-colors ${
                      provider === p
                        ? "border-foreground bg-accent/30"
                        : "border-border hover:border-muted-foreground"
                    }`}
                  >
                    <div className="font-medium text-sm">
                      {p === "anthropic" ? "Claude" : p === "gemini" ? "Google Gemini" : "Lovable AI"}
                    </div>
                    <div className="text-[11px] mt-1 font-mono uppercase tracking-wider text-muted-foreground">
                      {keyStatus[p] ? "key configured" : "no key"}
                    </div>
                  </button>
                ))}
              </div>
              {!currentKeyOk && (
                <p className="text-xs text-amber-600 mt-2">
                  No API key is configured for this provider. The system will fall back to another provider
                  with a key set, or fail if none is available.
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label className="font-mono text-xs uppercase tracking-widest">Model</Label>
              <Input value={model} onChange={(e) => setModel(e.target.value)} className="font-mono text-sm" />
              <div className="flex flex-wrap gap-2 pt-1">
                {MODEL_SUGGESTIONS[provider].map((s) => (
                  <button
                    key={s.value}
                    type="button"
                    onClick={() => setModel(s.value)}
                    className="text-[11px] font-mono px-2 py-1 border border-border rounded hover:bg-accent/30"
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-3 pt-2 border-t border-border">
              <Button onClick={onSave} disabled={busy}>
                {busy ? "Working…" : "Save settings"}
              </Button>
              <Button onClick={onTest} disabled={busy} variant="outline">
                Test connection
              </Button>
            </div>

            <div className="text-xs text-muted-foreground space-y-1 pt-4 border-t border-border">
              <p className="font-mono uppercase tracking-widest text-[10px] mb-2">Key status</p>
              <p>Claude (Anthropic): {keyStatus.anthropic ? "✓ configured" : "— not set"}</p>
              <p>Google Gemini: {keyStatus.gemini ? "✓ configured" : "— not set"}</p>
              <p>Lovable AI: {keyStatus.lovable ? "✓ configured" : "— not set"}</p>
              <p className="pt-2">
                API keys are stored as encrypted backend secrets and never exposed to the browser. To rotate
                a key, ask the team to update it in backend settings.
              </p>
            </div>
          </section>
        )}
      </main>

      <SiteFooter />
    </div>
  );
}
