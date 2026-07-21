import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { SiteHeader, SiteFooter } from "@/components/site-chrome";
import {
  getActivity,
  addParticipants,
  removeParticipant,
  resendInvite,
  setActivityStatus,
  setActivityPublicLink,
} from "@/lib/activities.functions";
import { getOrganization } from "@/lib/organizations.functions";

export const Route = createFileRoute("/_authenticated/admin/activities/$id")({
  head: () => ({ meta: [{ title: "Activity · Admin — VAIRA" }] }),
  component: ActivityDetailPage,
});

type Loaded = Awaited<ReturnType<typeof getActivity>>;

function ActivityDetailPage() {
  const { id } = Route.useParams();
  const get = useServerFn(getActivity);
  const add = useServerFn(addParticipants);
  const remove = useServerFn(removeParticipant);
  const resend = useServerFn(resendInvite);
  const setStatus = useServerFn(setActivityStatus);
  const setPublicLink = useServerFn(setActivityPublicLink);

  const [data, setData] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [emailsText, setEmailsText] = useState("");
  const [busy, setBusy] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const [orgMembers, setOrgMembers] = useState<Array<{ email: string; name: string | null }>>([]);
  const [loadingMembers, setLoadingMembers] = useState(false);
  const [selectedEmails, setSelectedEmails] = useState<Set<string>>(new Set());
  const [inputMode, setInputMode] = useState<"select" | "manual">("select");

  const getOrg = useServerFn(getOrganization);

  const load = async () => {
    try { setData(await get({ data: { id } })); }
    catch (e: any) { setError(e?.message ?? "Failed to load"); }
  };
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [id]);

  useEffect(() => {
    if (!showAdd || !data?.organization?.id) {
      setOrgMembers([]);
      setSelectedEmails(new Set());
      setInputMode(data?.organization?.id ? "select" : "manual");
      return;
    }
    setLoadingMembers(true);
    (async () => {
      try {
        const r = await getOrg({ data: { id: data.organization.id } });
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showAdd]);

  const inviteLinkFor = (token: string) =>
    typeof window === "undefined" ? "" : `${window.location.origin}/assessment/invite/${encodeURIComponent(token)}`;

  const publicLink = !data?.activity.public_token || typeof window === "undefined"
    ? ""
    : `${window.location.origin}/assessment/join/${encodeURIComponent(data.activity.public_token)}`;

  const onTogglePublicLink = async () => {
    if (!data) return;
    try {
      await setPublicLink({ data: { id, enabled: !data.activity.public_link_enabled } });
      await load();
    } catch (e: any) { setError(e?.message ?? "Failed to update link"); }
  };

  const onRegeneratePublicLink = async () => {
    if (!confirm("Generate a new link? The current link will stop working immediately.")) return;
    try {
      await setPublicLink({ data: { id, regenerate: true } });
      setNotice("A new shareable link has been generated.");
      await load();
    } catch (e: any) { setError(e?.message ?? "Failed to regenerate link"); }
  };

  const manualParticipants = useMemo(() => {
    const map = new Map<string, { email: string; name: string | null }>();
    for (const line of emailsText.split(/[\n,;]+/)) {
      const t = line.trim(); if (!t) continue;
      const m = t.match(/^(.*?)<([^>]+)>$/);
      const email = (m ? m[2] : t).trim().toLowerCase();
      const nm = m ? m[1].trim() : null;
      if (!/^\S+@\S+\.\S+$/.test(email)) continue;
      if (!map.has(email)) map.set(email, { email, name: nm });
    }
    return Array.from(map.values());
  }, [emailsText]);

  const participantsToAdd = useMemo(() => {
    if (inputMode === "select") {
      return orgMembers.filter((m) => selectedEmails.has(m.email));
    }
    return manualParticipants;
  }, [inputMode, orgMembers, selectedEmails, manualParticipants]);

  const onAdd = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setError(null); setNotice(null);
    try {
      const inviteBaseUrl = window.location.origin;
      const r = await add({ data: { activityId: id, participants: participantsToAdd, inviteBaseUrl, sendEmail: true } });
      const sent = r.emailResults.filter((x) => x.sent).length;
      setNotice(`Added ${r.added}. ${sent} invitation email${sent === 1 ? "" : "s"} sent.`);
      setEmailsText(""); setSelectedEmails(new Set()); setShowAdd(false);
      await load();
    } catch (e: any) { setError(e?.message ?? "Failed to add"); }
    finally { setBusy(false); }
  };

  const onResend = async (pid: string) => {
    try {
      const r = await resend({ data: { id: pid, inviteBaseUrl: window.location.origin } });
      setNotice(r.sent ? "Invitation resent." : "Email could not be sent.");
      await load();
    } catch (e: any) { setError(e?.message ?? "Resend failed"); }
  };

  const onRemove = async (pid: string) => {
    if (!confirm("Remove this participant from the activity?")) return;
    try { await remove({ data: { id: pid } }); await load(); }
    catch (e: any) { setError(e?.message ?? "Remove failed"); }
  };

  const toggleStatus = async () => {
    if (!data) return;
    const next = data.activity.status === "active" ? "closed" : "active";
    if (!confirm(`Mark this activity as ${next}?`)) return;
    try { await setStatus({ data: { id, status: next } }); await load(); }
    catch (e: any) { setError(e?.message ?? "Failed"); }
  };

  const copy = async (link: string, key: string) => {
    try { await navigator.clipboard.writeText(link); setCopied(key); setTimeout(() => setCopied(null), 1500); } catch {}
  };

  return (
    <div className="min-h-screen bg-background text-foreground font-display flex flex-col">
      <SiteHeader />
      <main className="flex-1 max-w-5xl mx-auto w-full px-6 py-20">
        <Link to="/admin/activities" className="font-mono text-[11px] uppercase tracking-widest text-muted-foreground hover:text-foreground">← Activities</Link>
        {data && (
          <>
            <p className="font-mono text-xs uppercase tracking-[0.3em] text-accent mt-6 mb-4">
              {data.organization ? data.organization.name : "Public"} · {data.version ? `${data.version.title} (${data.version.version})` : "—"}
            </p>
            <h1 className="text-5xl font-extrabold tracking-tighter mb-3">{data.activity.name}</h1>
            <p className="font-serif italic text-muted-foreground mb-10">
              {data.participants.length} participant{data.participants.length === 1 ? "" : "s"} ·{" "}
              <span className={data.activity.status === "active" ? "text-accent" : "text-muted-foreground"}>{data.activity.status}</span>
            </p>
          </>
        )}

        {error && <p className="font-mono text-xs text-destructive mb-4">{error}</p>}
        {notice && <p className="font-mono text-xs text-accent mb-4">{notice}</p>}

        {data && (
          <section className="border border-foreground p-6 mb-10">
            <h2 className="font-mono text-[10px] uppercase tracking-[0.3em] text-muted-foreground mb-4">Activity actions</h2>
            <div className="flex flex-wrap gap-3">
              <button
                onClick={() => setShowAdd((s) => !s)}
                className="px-4 py-2 border border-foreground font-mono text-[11px] uppercase tracking-widest hover:bg-foreground hover:text-background transition-colors"
              >
                {showAdd ? "Hide add participants" : "+ Add participants"}
              </button>
              <button
                onClick={toggleStatus}
                className="px-4 py-2 border border-border font-mono text-[11px] uppercase tracking-widest text-muted-foreground hover:border-foreground hover:text-foreground transition-colors"
              >
                {data.activity.status === "active" ? "Close activity" : "Reopen activity"}
              </button>
              {data.organization && (
                <Link
                  to="/org/$id/aggregate"
                  params={{ id: data.organization.id }}
                  search={{ activityId: id }}
                  className="px-4 py-2 border border-foreground font-mono text-[11px] uppercase tracking-widest hover:bg-foreground hover:text-background transition-colors"
                >
                  Cohort report →
                </Link>
              )}
            </div>
          </section>
        )}

        {data && (
          <section className="border border-foreground p-6 mb-10">
            <div className="flex items-baseline justify-between gap-4 mb-2">
              <h2 className="font-mono text-[10px] uppercase tracking-[0.3em] text-muted-foreground">Shareable link</h2>
              <span className={`font-mono text-[10px] uppercase tracking-widest ${data.activity.public_link_enabled ? "text-accent" : "text-muted-foreground"}`}>
                {data.activity.public_link_enabled ? "on" : "off"}
              </span>
            </div>
            <p className="font-serif italic text-sm text-muted-foreground mb-4">
              Anyone who opens this link can take the assessment. They're enrolled as a participant of
              this activity and their results roll up into the cohort report.
            </p>
            {!data.activity.public_token ? (
              <p className="font-mono text-xs text-muted-foreground border border-border p-3">
                Unavailable — the database migration that adds shareable links hasn't been applied yet.
                Everything else on this page works as normal.
              </p>
            ) : (
              <>
                <div className="border border-border p-3 mb-4 overflow-x-auto">
                  <code className={`font-mono text-xs whitespace-nowrap ${data.activity.public_link_enabled ? "" : "line-through opacity-50"}`}>
                    {publicLink || "—"}
                  </code>
                </div>
                <div className="flex flex-wrap gap-3">
                  <button
                    onClick={() => copy(publicLink, "public")}
                    disabled={!publicLink || !data.activity.public_link_enabled}
                    className="px-4 py-2 border border-foreground font-mono text-[11px] uppercase tracking-widest hover:bg-foreground hover:text-background transition-colors disabled:opacity-40"
                  >
                    {copied === "public" ? "Copied" : "Copy link"}
                  </button>
                  <button
                    onClick={onTogglePublicLink}
                    className="px-4 py-2 border border-border font-mono text-[11px] uppercase tracking-widest text-muted-foreground hover:border-foreground hover:text-foreground transition-colors"
                  >
                    {data.activity.public_link_enabled ? "Turn link off" : "Turn link on"}
                  </button>
                  <button
                    onClick={onRegeneratePublicLink}
                    className="px-4 py-2 border border-border font-mono text-[11px] uppercase tracking-widest text-muted-foreground hover:border-destructive hover:text-destructive transition-colors"
                  >
                    Generate new link
                  </button>
                </div>
              </>
            )}
          </section>
        )}

        {showAdd && (
          <section className="border border-foreground p-6 mb-10">
            <h2 className="font-mono text-[10px] uppercase tracking-[0.3em] text-muted-foreground mb-4">Add participants</h2>
            <form onSubmit={onAdd} className="space-y-4">
              {data?.organization && (
                <div className="flex gap-2 mb-2 border-b border-border">
                  <button
                    type="button"
                    onClick={() => setInputMode("select")}
                    className={`px-3 py-2 font-mono text-[10px] uppercase tracking-widest ${inputMode === "select" ? "border-b-2 border-foreground text-foreground" : "text-muted-foreground hover:text-foreground"}`}
                  >
                    Select from organization
                  </button>
                  <button
                    type="button"
                    onClick={() => setInputMode("manual")}
                    className={`px-3 py-2 font-mono text-[10px] uppercase tracking-widest ${inputMode === "manual" ? "border-b-2 border-foreground text-foreground" : "text-muted-foreground hover:text-foreground"}`}
                  >
                    Enter manually
                  </button>
                </div>
              )}

              {inputMode === "select" && data?.organization ? (
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <span className="font-mono text-[10px] uppercase tracking-[0.3em] text-muted-foreground">
                      {loadingMembers ? "Loading…" : `${orgMembers.length} member${orgMembers.length === 1 ? "" : "s"} in this organization`}
                    </span>
                    {orgMembers.length > 0 && (
                      <button
                        type="button"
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
                <textarea
                  rows={5} value={emailsText} onChange={(e) => setEmailsText(e.target.value)}
                  placeholder="alice@co.com, bob@co.com"
                  className="w-full bg-transparent border border-border focus:border-foreground p-3 text-base font-mono outline-none transition-colors"
                />
              )}

              <div className="flex items-center gap-4">
                <button
                  type="submit" disabled={busy || participantsToAdd.length === 0}
                  className="px-6 py-3 border border-foreground font-mono text-xs uppercase tracking-widest hover:bg-foreground hover:text-background transition-colors disabled:opacity-40"
                >
                  {busy ? "Adding…" : `Add ${participantsToAdd.length} & send`}
                </button>
                <span className="font-serif italic text-sm text-muted-foreground">Existing participants are skipped automatically.</span>
              </div>
            </form>
          </section>
        )}

        <div className="flex items-baseline justify-between border-b border-border pb-3 mb-6">
          <h3 className="text-xl font-medium tracking-tight">Participants</h3>
          <span className="font-mono text-[10px] uppercase tracking-[0.3em] text-muted-foreground">{data?.participants.length ?? 0}</span>
        </div>

        {data && data.participants.length === 0 && (
          <p className="font-serif italic text-muted-foreground">No participants yet.</p>
        )}

        <ul className="divide-y divide-border">
          {data?.participants.map((p) => {
            const link = inviteLinkFor(p.invite_token);
            const att = p.attempt;
            const status = att?.status === "completed" ? "completed" : att?.status === "in_progress" ? "in progress" : "invited";
            return (
              <li key={p.id} className="py-5 flex flex-wrap items-center justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <p className="text-lg font-medium truncate">{p.name ?? p.email}</p>
                  <p className="text-sm text-muted-foreground mt-1 flex flex-wrap items-center gap-x-2">
                    <span className="truncate">{p.email}</span>
                    <span>·</span>
                    <span className={`font-mono text-[10px] uppercase tracking-widest ${status === "completed" ? "text-accent" : "text-muted-foreground"}`}>{status}</span>
                    {p.source === "self" && (
                      <>
                        <span>·</span>
                        <span className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">joined via link</span>
                      </>
                    )}
                    {att?.status === "completed" && (
                      <span className="font-mono text-[10px] uppercase tracking-widest">
                        · maturity {att.maturity_level?.toFixed?.(2) ?? "—"} · {att.matrix_cell ?? "—"}
                      </span>
                    )}
                  </p>
                </div>
                <div className="flex gap-4 items-center shrink-0">
                  {att?.status === "completed" && att.report_token && (
                    <Link
                      to="/report/$attemptId"
                      params={{ attemptId: att.id }}
                      search={{ t: att.report_token }}
                      className="font-mono text-[11px] uppercase tracking-widest text-foreground hover:text-accent"
                    >
                      Open report →
                    </Link>
                  )}
                  <button
                    onClick={() => copy(link, p.id)}
                    className="font-mono text-[11px] uppercase tracking-widest text-muted-foreground hover:text-foreground"
                  >
                    {copied === p.id ? "Copied" : "Copy link"}
                  </button>
                  <button
                    onClick={() => onResend(p.id)}
                    className="font-mono text-[11px] uppercase tracking-widest text-muted-foreground hover:text-foreground"
                  >
                    Resend
                  </button>
                  <button
                    onClick={() => onRemove(p.id)}
                    className="font-mono text-[11px] uppercase tracking-widest text-muted-foreground hover:text-destructive"
                  >
                    Remove
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      </main>
      <SiteFooter />
    </div>
  );
}
