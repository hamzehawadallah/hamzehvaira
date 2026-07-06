import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { SiteHeader, SiteFooter } from "@/components/site-chrome";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  getEmailSettings,
  saveEmailSettings,
  sendTestEmail,
  type EmailSettings,
} from "@/lib/email.functions";

export const Route = createFileRoute("/_authenticated/admin/email")({
  head: () => ({ meta: [{ title: "Email · Admin — VCL AI Readiness Assessment" }] }),
  component: EmailSettingsPage,
});

function EmailSettingsPage() {
  const load = useServerFn(getEmailSettings);
  const save = useServerFn(saveEmailSettings);
  const test = useServerFn(sendTestEmail);

  const [cfg, setCfg] = useState<EmailSettings | null>(null);
  const [tenantId, setTenantId] = useState("");
  const [clientId, setClientId] = useState("");
  const [fromAddress, setFromAddress] = useState("");
  const [fromName, setFromName] = useState("");
  const [enabled, setEnabled] = useState(false);
  const [testTo, setTestTo] = useState("");
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);

  const reload = useCallback(async () => {
    const r = await load({ data: {} as never });
    setCfg(r);
    setTenantId(r.tenant_id ?? "");
    setClientId(r.client_id ?? "");
    setFromAddress(r.from_address ?? "");
    setFromName(r.from_name ?? "");
    setEnabled(r.enabled);
  }, [load]);

  useEffect(() => {
    reload().catch((e: any) => toast.error(e?.message ?? "Load failed"));
  }, [reload]);

  const onSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await save({
        data: {
          tenant_id: tenantId.trim() || null,
          client_id: clientId.trim() || null,
          from_address: fromAddress.trim() || null,
          from_name: fromName.trim() || null,
          enabled,
        },
      });
      toast.success("Email settings saved");
      await reload();
    } catch (err: any) {
      toast.error(err?.message ?? "Save failed");
    } finally {
      setSaving(false);
    }
  };

  const onTest = async () => {
    if (!testTo.trim()) {
      toast.error("Enter a recipient email");
      return;
    }
    setTesting(true);
    try {
      await test({ data: { to: testTo.trim() } });
      toast.success(`Test email sent to ${testTo.trim()}`);
    } catch (err: any) {
      toast.error(err?.message ?? "Test failed");
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      <SiteHeader />
      <main className="flex-1 px-6 py-10 max-w-3xl mx-auto w-full space-y-10">
        <header className="space-y-2">
          <h1 className="font-mono text-2xl uppercase tracking-tight">Email configuration</h1>
          <p className="text-sm text-muted-foreground max-w-2xl">
            Send transactional emails (invitations, notifications) through your own Microsoft 365
            tenant using the Microsoft Graph API. SMTP is not supported on this runtime — Graph API
            is the modern, supported equivalent and works alongside Microsoft's deprecation of SMTP AUTH.
          </p>
        </header>

        <section className="border border-border p-6 space-y-6">
          <div>
            <h2 className="font-mono text-sm uppercase tracking-widest">Microsoft 365 (Graph API)</h2>
            <p className="text-xs text-muted-foreground mt-1">
              Register an application in Microsoft Entra ID (Azure AD) with the
              <code className="font-mono mx-1 px-1 bg-muted">Mail.Send</code>
              application permission (admin consent required), then paste the details below.
            </p>
          </div>

          <form onSubmit={onSave} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="tenant">Tenant ID</Label>
                <Input
                  id="tenant"
                  value={tenantId}
                  onChange={(e) => setTenantId(e.target.value)}
                  placeholder="00000000-0000-0000-0000-000000000000"
                  spellCheck={false}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="client">Client ID (Application ID)</Label>
                <Input
                  id="client"
                  value={clientId}
                  onChange={(e) => setClientId(e.target.value)}
                  placeholder="00000000-0000-0000-0000-000000000000"
                  spellCheck={false}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="from">From address</Label>
                <Input
                  id="from"
                  type="email"
                  value={fromAddress}
                  onChange={(e) => setFromAddress(e.target.value)}
                  placeholder="noreply@yourdomain.com"
                  spellCheck={false}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="fromname">From name (optional)</Label>
                <Input
                  id="fromname"
                  value={fromName}
                  onChange={(e) => setFromName(e.target.value)}
                  placeholder="VCL AI Readiness"
                />
              </div>
            </div>

            <div className="border border-border p-4 space-y-2">
              <div className="flex items-center justify-between">
                <div>
                  <Label className="text-sm">Client secret</Label>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Stored as an encrypted backend secret named{" "}
                    <code className="font-mono px-1 bg-muted">MS_GRAPH_CLIENT_SECRET</code>.
                  </p>
                </div>
                <span
                  className={`font-mono text-[10px] uppercase tracking-widest px-2 py-1 border ${
                    cfg?.has_client_secret
                      ? "border-green-600 text-green-700"
                      : "border-amber-600 text-amber-700"
                  }`}
                >
                  {cfg?.has_client_secret ? "Configured" : "Not set"}
                </span>
              </div>
              {!cfg?.has_client_secret && (
                <p className="text-xs text-muted-foreground">
                  Add the secret later from <strong>Backend → Secrets</strong> (or ask Lovable to add{" "}
                  <code className="font-mono px-1 bg-muted">MS_GRAPH_CLIENT_SECRET</code>).
                  Until then, settings can be saved but emails will not send.
                </p>
              )}
            </div>

            <div className="flex items-center justify-between border border-border p-4">
              <div>
                <Label htmlFor="enabled" className="text-sm">Enable email sending</Label>
                <p className="text-xs text-muted-foreground mt-0.5">
                  When off, no emails will be sent regardless of credentials.
                </p>
              </div>
              <Switch id="enabled" checked={enabled} onCheckedChange={setEnabled} />
            </div>

            <div className="flex justify-end gap-2">
              <Button type="submit" disabled={saving}>
                {saving ? "Saving…" : "Save settings"}
              </Button>
            </div>
          </form>
        </section>

        <section className="border border-border p-6 space-y-4">
          <div>
            <h2 className="font-mono text-sm uppercase tracking-widest">Send test email</h2>
            <p className="text-xs text-muted-foreground mt-1">
              Verifies the full path: token acquisition → Graph API → delivery.
            </p>
          </div>
          <div className="flex flex-col md:flex-row gap-2">
            <Input
              type="email"
              value={testTo}
              onChange={(e) => setTestTo(e.target.value)}
              placeholder="you@example.com"
              className="md:flex-1"
            />
            <Button
              type="button"
              variant="outline"
              onClick={onTest}
              disabled={testing || !cfg?.enabled || !cfg?.has_client_secret}
            >
              {testing ? "Sending…" : "Send test"}
            </Button>
          </div>
          {(!cfg?.enabled || !cfg?.has_client_secret) && (
            <p className="text-xs text-muted-foreground">
              {!cfg?.has_client_secret
                ? "Add the client secret to enable testing."
                : "Enable email sending above to run a test."}
            </p>
          )}
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
