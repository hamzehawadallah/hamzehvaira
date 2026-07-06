import { createAnthropic } from "@ai-sdk/anthropic";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

export type AiProvider = "anthropic" | "gemini" | "lovable";

const DEFAULT_MODELS: Record<AiProvider, string> = {
  anthropic: "claude-sonnet-4-5-20250929",
  gemini: "gemini-2.5-flash",
  lovable: "google/gemini-3-flash-preview",
};

async function readSettings(): Promise<{ provider: AiProvider; model: string; enabled: boolean }> {
  const { data } = await supabaseAdmin
    .from("ai_settings")
    .select("provider, model, enabled")
    .eq("id", 1)
    .maybeSingle();
  const provider = (data?.provider as AiProvider | undefined) ?? "anthropic";
  return {
    provider,
    model: data?.model ?? DEFAULT_MODELS[provider],
    enabled: data?.enabled ?? true,
  };
}

/**
 * Returns an AI SDK language model based on the configured provider.
 * Falls back gracefully to other providers when the configured one lacks credentials.
 */
export async function getAiModel(opts?: { modelOverride?: string }) {
  const settings = await readSettings();
  if (!settings.enabled) throw new Error("AI is disabled in admin settings.");
  const wantedModel = opts?.modelOverride ?? settings.model;

  const anthropicKey = process.env.ANTHROPIC_API_KEY;
  const geminiKey = process.env.GEMINI_API_KEY;
  const lovableKey = process.env.LOVABLE_API_KEY;

  const tryBuild = (provider: AiProvider, modelId: string) => {
    if (provider === "anthropic" && anthropicKey) {
      const anthropic = createAnthropic({ apiKey: anthropicKey });
      return anthropic(modelId);
    }
    if (provider === "gemini" && geminiKey) {
      const google = createGoogleGenerativeAI({ apiKey: geminiKey });
      return google(modelId);
    }
    if (provider === "lovable" && lovableKey) {
      const gateway = createOpenAICompatible({
        name: "lovable",
        baseURL: "https://ai.gateway.lovable.dev/v1",
        headers: { "Lovable-API-Key": lovableKey, "X-Lovable-AIG-SDK": "vercel-ai-sdk" },
      });
      return gateway(modelId);
    }
    return null;
  };

  // Try the configured provider first.
  const primary = tryBuild(settings.provider, wantedModel);
  if (primary) return primary;

  // Fallback order: anthropic → gemini → lovable.
  const fallbacks: AiProvider[] = ["anthropic", "gemini", "lovable"];
  for (const p of fallbacks) {
    if (p === settings.provider) continue;
    const m = tryBuild(p, DEFAULT_MODELS[p]);
    if (m) return m;
  }

  throw new Error(
    `No AI provider configured. Configure provider "${settings.provider}" or set ANTHROPIC_API_KEY / GEMINI_API_KEY / LOVABLE_API_KEY.`
  );
}

export async function readAiProviderInfo() {
  const settings = await readSettings();
  return {
    ...settings,
    hasAnthropicKey: Boolean(process.env.ANTHROPIC_API_KEY),
    hasGeminiKey: Boolean(process.env.GEMINI_API_KEY),
    hasLovableKey: Boolean(process.env.LOVABLE_API_KEY),
  };
}
