import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { SiteHeader, SiteFooter } from "@/components/site-chrome";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  listEmailTemplates,
  saveEmailTemplate,
  previewEmailTemplate,
  type EmailTemplate,
} from "@/lib/email-templates.functions";

export const Route = createFileRoute("/_authenticated/admin/email-templates")({
  head: () => ({ meta: [{ title: "Email templates · Admin" }] }),
  component: EmailTemplatesPage,
});

function EmailTemplatesPage() {
  const list = useServerFn(listEmailTemplates);
  const save = useServerFn(saveEmailTemplate);
  const preview = useServerFn(previewEmailTemplate);

  const [templates, setTemplates] = useState<EmailTemplate[]>([]);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [subject, setSubject] = useState("");
  const [bodyHtml, setBodyHtml] = useState("");
  const [bodyText, setBodyText] = useState("");
  const [enabled, setEnabled] = useState(true);
  const [previewTo, setPreviewTo] = useState("");
  const [busy, setBusy] = useState(false);

  const reload = useCallback(async () => {
    const r = await list({ data: {} as never });
    setTemplates(r);
    if (r.length > 0 && !selectedKey) selectTemplate(r[0]);
  }, [list, selectedKey]);

  useEffect(() => {
    reload().catch((e: any) => toast.error(e?.message ?? "Load failed"));
  }, [reload]);

  function selectTemplate(t: EmailTemplate) {
    setSelectedKey(t.key);
    setSubject(t.subject);
    setBodyHtml(t.body_html);
    setBodyText(t.body_text ?? "");
    setEnabled(t.enabled);
  }

  const current = templates.find((t) => t.key === selectedKey);

  const onSave = async () => {
    if (!current) return;
    setBusy(true);
    try {
      await save({
        data: {
          key: current.key,
          subject,
          body_html: bodyHtml,
          body_text: bodyText || null,
          enabled,
        },
      });
      toast.success("Template saved");
      await reload();
    } catch (e: any) {
      toast.error(e?.message ?? "Save failed");
    } finally {
      setBusy(false);
    }
  };

  const onPreview = async () => {
    if (!current || !previewTo) return;
    setBusy(true);
    const origin =
      typeof window !== "undefined" ? window.location.origin : "https://example.com";
    const sampleVars: Record<string, string> = {
      organization_name: "Acme Corp",
      role: "respondent",
      invite_link: `${origin}/assessment?invite=SAMPLE_TOKEN`,
      report_link: `${origin}/report/SAMPLE_ATTEMPT?t=SAMPLE_TOKEN`,
      respondent_name: "Alex",
      matrix_cell: "Calibrated · Functional",
      maturity_level: "3.4",
      recipient_email: previewTo,
      logo_url: "https://kdxnsewmczhddzwmjyef.supabase.co/storage/v1/object/public/email-assets/vaira-logo.png",
      logo_light_url: "https://kdxnsewmczhddzwmjyef.supabase.co/storage/v1/object/public/email-assets/vaira-logo.png",
      logo_dark_url: "https://vaira2.vcl.solutions/assets/vaira-logo-white-CUqpcf2j.png",
    };
    try {
      await preview({ data: { key: current.key, to: previewTo, sampleVars } });
      toast.success(`Test email sent to ${previewTo}`);
    } catch (e: any) {
      toast.error(e?.message ?? "Preview send failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      <SiteHeader />
      <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-10">
        <h1 className="text-3xl font-semibold mb-2">Email templates</h1>
        <p className="text-sm text-muted-foreground mb-8">
          Customize the emails sent by the platform. Variables use{" "}
          <code className="font-mono">{`{{variable_name}}`}</code> syntax.
        </p>

        <div className="grid grid-cols-1 md:grid-cols-[260px_1fr] gap-6">
          <aside className="border border-border rounded-lg p-2 h-fit">
            {templates.map((t) => (
              <button
                key={t.key}
                onClick={() => selectTemplate(t)}
                className={`block w-full text-left px-3 py-2 rounded text-sm ${
                  selectedKey === t.key ? "bg-muted font-medium" : "hover:bg-muted/50"
                }`}
              >
                <div>{t.name}</div>
                <div className="text-xs text-muted-foreground">{t.key}</div>
              </button>
            ))}
          </aside>

          <section className="border border-border rounded-lg p-6 space-y-5">
            {!current ? (
              <p className="text-sm text-muted-foreground">Select a template to edit.</p>
            ) : (
              <>
                <div>
                  <h2 className="text-lg font-medium">{current.name}</h2>
                  {current.description && (
                    <p className="text-sm text-muted-foreground mt-1">{current.description}</p>
                  )}
                  <p className="text-xs text-muted-foreground mt-2">
                    Variables:{" "}
                    {current.variables.map((v) => (
                      <code key={v} className="font-mono mr-2">{`{{${v}}}`}</code>
                    ))}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <Switch checked={enabled} onCheckedChange={setEnabled} id="enabled" />
                  <Label htmlFor="enabled">Enabled (uncheck to disable sending for this template)</Label>
                </div>

                <div>
                  <Label htmlFor="subject">Subject</Label>
                  <Input
                    id="subject"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    className="mt-1"
                  />
                </div>

                <div>
                  <Label htmlFor="body_html">HTML body</Label>
                  <Textarea
                    id="body_html"
                    value={bodyHtml}
                    onChange={(e) => setBodyHtml(e.target.value)}
                    rows={14}
                    className="mt-1 font-mono text-xs"
                  />
                </div>

                <div>
                  <Label htmlFor="body_text">Plain text body (optional fallback)</Label>
                  <Textarea
                    id="body_text"
                    value={bodyText}
                    onChange={(e) => setBodyText(e.target.value)}
                    rows={8}
                    className="mt-1 font-mono text-xs"
                  />
                </div>

                <div className="flex gap-3 pt-2">
                  <Button onClick={onSave} disabled={busy}>
                    {busy ? "Saving…" : "Save template"}
                  </Button>
                </div>

                <div className="border-t border-border pt-5">
                  <Label htmlFor="previewTo">Send test email to</Label>
                  <div className="flex gap-2 mt-1">
                    <Input
                      id="previewTo"
                      type="email"
                      placeholder="you@example.com"
                      value={previewTo}
                      onChange={(e) => setPreviewTo(e.target.value)}
                    />
                    <Button variant="outline" onClick={onPreview} disabled={busy || !previewTo}>
                      Send test
                    </Button>
                  </div>
                  <p className="text-xs text-muted-foreground mt-2">
                    Uses the saved (server) version of the template. Save first if you've edited.
                  </p>
                </div>
              </>
            )}
          </section>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
