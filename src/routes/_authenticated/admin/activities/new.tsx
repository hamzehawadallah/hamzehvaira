import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { SiteHeader, SiteFooter } from "@/components/site-chrome";
import { listOrganizations, getOrganization } from "@/lib/organizations.functions";
import { createActivity } from "@/lib/activities.functions";

export const Route = createFileRoute("/_authenticated/admin/activities/new")({
  head: () => ({ meta: [{ title: "New activity · Admin — VAIRA" }] }),
  component: NewActivityPage,
});

type Org = { id: string; name: string; slug: string };
type Version = { id: string; version: string; title: string; is_active: boolean };

function NewActivityPage() {
  const navigate = useNavigate();
  const listOrgs = useServerFn(listOrganizations);
  const getOrg = useServerFn(getOrganization);
  const create = useServerFn(createActivity);

  const [step, setStep] = useState(1);
  const [name, setName] = useState("");
  const [orgId, setOrgId] = useState<string | "public" | "">("");
  const [versionId, setVersionId] = useState<string>("");
  const [emailsText, setEmailsText] = useState("");
  const [orgs, setOrgs] = useState<Org[]>([]);
  const [versions, setVersions] = useState<Version[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [orgMembers, setOrgMembers] = useState<Array<{ email: string; name: string | null }>>([]);
  const [loadingMembers, setLoadingMembers] = useState(false);
  const [selectedEmails, setSelectedEmails] = useState<Set<string>>(new Set());
  const [inputMode, setInputMode] = useState<"select" | "manual">("select");

  useEffect(() => {
    (async () => {
      try {
        const r = await listOrgs({ data: {} as never });
        setOrgs(r.orgs as Org[]);
      } catch {}
      const { data } = await supabase.from("assessment_versions").select("id, version, title, is_active").order("created_at", { ascending: false });
      setVersions((data ?? []) as Version[]);
      // default to active version
      const active = (data ?? []).find((v: any) => v.is_active);
      if (active) setVersionId(active.id);
    })();
  }, []);

  // Load members when an organization is selected
  useEffect(() => {
    if (!orgId || orgId === "public") {
      setOrgMembers([]);
      setSelectedEmails(new Set());
      setInputMode("manual");
      return;
    }
    setLoadingMembers(true);
    setInputMode("select");
    (async () => {
      try {
        const r = await getOrg({ data: { id: orgId as string } });
        const seen = new Set<string>();
        const list: Array<{ email: string; name: string | null }> = [];
        for (const m of (r as any).members ?? []) {
          const e = (m.email ?? "").toLowerCase().trim();
          if (!e || e === "—" || seen.has(e)) continue;
          seen.add(e);
          list.push({ email: e, name: m.display_name ?? null });
        }
        setOrgMembers(list);
      } catch {
        setOrgMembers([]);
      } finally {
        setLoadingMembers(false);
      }
    })();
  }, [orgId]);

  const manualParticipants = useMemo(() => {
    const map = new Map<string, { email: string; name: string | null }>();
    for (const line of emailsText.split(/[\n,;]+/)) {
      const t = line.trim();
      if (!t) continue;
      const m = t.match(/^(.*?)<([^>]+)>$/);
      const email = (m ? m[2] : t).trim().toLowerCase();
      const nm = m ? m[1].trim() : null;
      if (!/^\S+@\S+\.\S+$/.test(email)) continue;
      if (!map.has(email)) map.set(email, { email, name: nm });
    }
    return Array.from(map.values());
  }, [emailsText]);

  const participants = useMemo(() => {
    if (inputMode === "select") {
      return orgMembers.filter((m) => selectedEmails.has(m.email));
    }
    return manualParticipants;
  }, [inputMode, orgMembers, selectedEmails, manualParticipants]);

  const canNext = () => {
    if (step === 1) return name.trim().length > 0;
    if (step === 2) return !!orgId;
    if (step === 3) return !!versionId;
    if (step === 4) return participants.length > 0;
    return true;
  };

  const onSubmit = async () => {
    setBusy(true); setError(null);
    try {
      const inviteBaseUrl = typeof window !== "undefined" ? window.location.origin : undefined;
      const r = await create({
        data: {
          name: name.trim(),
          organizationId: orgId === "public" ? null : (orgId as string),
          versionId,
          participants,
          inviteBaseUrl,
          sendEmail: true,
        },
      });
      navigate({ to: "/admin/activities/$id", params: { id: r.activityId } });
    } catch (e: any) {
      setError(e?.message ?? "Failed to create");
    } finally { setBusy(false); }
  };

  const StepLabel = ({ n, label }: { n: number; label: string }) => (
    <div className={`flex items-center gap-2 ${step === n ? "text-foreground" : step > n ? "text-accent" : "text-muted-foreground"}`}>
      <span className={`inline-flex h-6 w-6 items-center justify-center border ${step >= n ? "border-foreground" : "border-border"} font-mono text-[10px]`}>
        {step > n ? "✓" : n}
      </span>
      <span className="font-mono text-[10px] uppercase tracking-widest">{label}</span>
    </div>
  );

  const selectedOrg = orgs.find((o) => o.id === orgId);
  const selectedVer = versions.find((v) => v.id === versionId);

  return (
    <div className="min-h-screen bg-background text-foreground font-display flex flex-col">
      <SiteHeader />
      <main className="flex-1 max-w-3xl mx-auto w-full px-6 py-20">
        <Link to="/admin/activities" className="font-mono text-[11px] uppercase tracking-widest text-muted-foreground hover:text-foreground">← Activities</Link>
        <h1 className="text-5xl font-extrabold tracking-tighter mt-6 mb-10">New activity.</h1>

        <div className="flex flex-wrap gap-6 mb-10 border-b border-border pb-4">
          <StepLabel n={1} label="Name" />
          <StepLabel n={2} label="Organization" />
          <StepLabel n={3} label="Assessment" />
          <StepLabel n={4} label="Participants" />
          <StepLabel n={5} label="Review" />
        </div>

        {error && <p className="font-mono text-xs text-destructive mb-4">{error}</p>}

        {step === 1 && (
          <div>
            <label className="block">
              <span className="font-mono text-[10px] uppercase tracking-[0.3em] text-muted-foreground block mb-2">Activity name</span>
              <input
                autoFocus value={name} onChange={(e) => setName(e.target.value)}
                placeholder="Q1 leadership cohort"
                className="w-full bg-transparent border-b border-foreground py-2 text-2xl focus:outline-none"
              />
            </label>
            <p className="font-serif italic text-sm text-muted-foreground mt-3">
              Pick something you'll recognize later, e.g. "Onboarding wave 1" or "March pilot".
            </p>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-3">
            <button
              onClick={() => setOrgId("public")}
              className={`w-full text-left p-4 border ${orgId === "public" ? "border-foreground bg-foreground/5" : "border-border hover:border-foreground"}`}
            >
              <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-accent">Public</p>
              <p className="text-lg font-medium mt-1">No specific organization</p>
              <p className="text-sm text-muted-foreground">For open links not tied to a client.</p>
            </button>
            {orgs.map((o) => (
              <button
                key={o.id}
                onClick={() => setOrgId(o.id)}
                className={`w-full text-left p-4 border ${orgId === o.id ? "border-foreground bg-foreground/5" : "border-border hover:border-foreground"}`}
              >
                <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-muted-foreground">{o.slug}</p>
                <p className="text-lg font-medium mt-1">{o.name}</p>
              </button>
            ))}
          </div>
        )}

        {step === 3 && (
          <div className="space-y-2">
            {versions.map((v) => (
              <button
                key={v.id}
                onClick={() => setVersionId(v.id)}
                className={`w-full text-left p-4 border ${versionId === v.id ? "border-foreground bg-foreground/5" : "border-border hover:border-foreground"}`}
              >
                <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-muted-foreground">
                  {v.version} {v.is_active && <span className="text-accent">· active</span>}
                </p>
                <p className="text-lg font-medium mt-1">{v.title}</p>
              </button>
            ))}
          </div>
        )}

        {step === 4 && (
          <div>
            {orgId !== "public" && (
              <div className="flex gap-2 mb-4 border-b border-border">
                <button
                  onClick={() => setInputMode("select")}
                  className={`px-3 py-2 font-mono text-[10px] uppercase tracking-widest ${inputMode === "select" ? "border-b-2 border-foreground text-foreground" : "text-muted-foreground hover:text-foreground"}`}
                >
                  Select from organization
                </button>
                <button
                  onClick={() => setInputMode("manual")}
                  className={`px-3 py-2 font-mono text-[10px] uppercase tracking-widest ${inputMode === "manual" ? "border-b-2 border-foreground text-foreground" : "text-muted-foreground hover:text-foreground"}`}
                >
                  Enter manually
                </button>
              </div>
            )}

            {inputMode === "select" && orgId !== "public" ? (
              <div>
                <div className="flex items-center justify-between mb-3">
                  <span className="font-mono text-[10px] uppercase tracking-[0.3em] text-muted-foreground">
                    {loadingMembers ? "Loading…" : `${orgMembers.length} member${orgMembers.length === 1 ? "" : "s"} in this organization`}
                  </span>
                  {orgMembers.length > 0 && (
                    <button
                      onClick={() => {
                        if (selectedEmails.size === orgMembers.length) setSelectedEmails(new Set());
                        else setSelectedEmails(new Set(orgMembers.map((m) => m.email)));
                      }}
                      className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground hover:text-foreground"
                    >
                      {selectedEmails.size === orgMembers.length ? "Clear all" : "Select all"}
                    </button>
                  )}
                </div>
                {!loadingMembers && orgMembers.length === 0 ? (
                  <p className="font-serif italic text-sm text-muted-foreground">
                    No members yet. Switch to "Enter manually" to add emails.
                  </p>
                ) : (
                  <div className="border border-border divide-y divide-border max-h-[420px] overflow-auto">
                    {orgMembers.map((m) => {
                      const checked = selectedEmails.has(m.email);
                      return (
                        <label
                          key={m.email}
                          className={`flex items-center gap-3 p-3 cursor-pointer ${checked ? "bg-foreground/5" : "hover:bg-foreground/[0.02]"}`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => {
                              const next = new Set(selectedEmails);
                              if (next.has(m.email)) next.delete(m.email);
                              else next.add(m.email);
                              setSelectedEmails(next);
                            }}
                            className="h-4 w-4 accent-foreground"
                          />
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium truncate">{m.name ?? m.email}</p>
                            {m.name && <p className="font-mono text-[10px] text-muted-foreground truncate">{m.email}</p>}
                          </div>
                        </label>
                      );
                    })}
                  </div>
                )}
                <p className="font-serif italic text-sm text-muted-foreground mt-3">
                  Selected: <strong>{selectedEmails.size}</strong> participant{selectedEmails.size === 1 ? "" : "s"}.
                </p>
              </div>
            ) : (
              <>
                <label className="block">
                  <span className="font-mono text-[10px] uppercase tracking-[0.3em] text-muted-foreground block mb-2">Participant emails</span>
                  <textarea
                    autoFocus rows={8}
                    value={emailsText}
                    onChange={(e) => setEmailsText(e.target.value)}
                    placeholder={"alice@co.com\nBob Lee <bob@co.com>\ncarol@co.com"}
                    className="w-full bg-transparent border border-border focus:border-foreground p-3 text-base font-mono outline-none transition-colors"
                  />
                </label>
                <p className="font-serif italic text-sm text-muted-foreground mt-3">
                  One per line, or separated by commas. Optionally use <code>Name &lt;email&gt;</code>. Detected: <strong>{manualParticipants.length}</strong> participant{manualParticipants.length === 1 ? "" : "s"}.
                </p>
              </>
            )}
          </div>
        )}

        {step === 5 && (
          <div className="border border-foreground p-6 space-y-3">
            <p><span className="font-mono text-[10px] uppercase tracking-[0.3em] text-muted-foreground">Name</span><br /><strong>{name}</strong></p>
            <p><span className="font-mono text-[10px] uppercase tracking-[0.3em] text-muted-foreground">Organization</span><br /><strong>{orgId === "public" ? "Public" : selectedOrg?.name}</strong></p>
            <p><span className="font-mono text-[10px] uppercase tracking-[0.3em] text-muted-foreground">Assessment</span><br /><strong>{selectedVer?.title} ({selectedVer?.version})</strong></p>
            <p><span className="font-mono text-[10px] uppercase tracking-[0.3em] text-muted-foreground">Participants</span><br /><strong>{participants.length}</strong> — each will get an email with their personal link.</p>
          </div>
        )}

        <div className="mt-10 flex items-center justify-between">
          <button
            onClick={() => setStep((s) => Math.max(1, s - 1))}
            disabled={step === 1}
            className="font-mono text-[11px] uppercase tracking-widest text-muted-foreground hover:text-foreground disabled:opacity-30"
          >
            ← Back
          </button>
          {step < 5 ? (
            <button
              onClick={() => setStep((s) => s + 1)}
              disabled={!canNext()}
              className="px-6 py-3 border border-foreground font-mono text-xs uppercase tracking-widest hover:bg-foreground hover:text-background transition-colors disabled:opacity-40"
            >
              Next →
            </button>
          ) : (
            <button
              onClick={onSubmit}
              disabled={busy}
              className="px-6 py-3 bg-foreground text-background font-mono text-xs uppercase tracking-widest hover:bg-accent transition-colors disabled:opacity-40"
            >
              {busy ? "Creating…" : "Create activity & send invitations"}
            </button>
          )}
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
