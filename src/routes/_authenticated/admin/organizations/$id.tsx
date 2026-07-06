import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { SiteHeader, SiteFooter } from "@/components/site-chrome";
import {
  getOrganization,
  assignClientAdmin,
  removeOrgMember,
  inviteToOrganization,
  revokeInvitation,
} from "@/lib/organizations.functions";

export const Route = createFileRoute("/_authenticated/admin/organizations/$id")({
  head: () => ({ meta: [{ title: "Organization · Admin — VCL AI Readiness Assessment" }] }),
  component: OrgDetailPage,
});

type Member = {
  id: string;
  kind: "member" | "respondent";
  role: string;
  user_id: string | null;
  email: string;
  display_name: string | null;
  created_at: string;
};
type Invitation = {
  id: string; email: string; role: string; token: string;
  status: string; created_at: string; accepted_at: string | null;
};
type Attempt = {
  id: string; respondent_email: string | null; respondent_name: string | null;
  status: string; started_at: string; completed_at: string | null;
  report_token: string | null; maturity_level: number | null; matrix_cell: string | null;
};
type Org = {
  id: string; name: string; slug: string; sector: string | null;
  created_at: string; version_id: string | null;
};

function OrgDetailPage() {
  const { id } = Route.useParams();
  const get = useServerFn(getOrganization);
  const assign = useServerFn(assignClientAdmin);
  const remove = useServerFn(removeOrgMember);
  const invite = useServerFn(inviteToOrganization);
  const revoke = useServerFn(revokeInvitation);

  const [org, setOrg] = useState<Org | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [adminEmail, setAdminEmail] = useState("");
  const [inviteEmails, setInviteEmails] = useState("");
  const [inviteRole, setInviteRole] = useState<"respondent" | "client_admin">("respondent");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [inviting, setInviting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [showAssign, setShowAssign] = useState(false);
  const [showInvite, setShowInvite] = useState(false);

  const publicLink = useMemo(() => {
    if (!org || typeof window === "undefined") return "";
    return `${window.location.origin}/assessment?org=${encodeURIComponent(org.slug)}`;
  }, [org]);

  const hasAdmin = useMemo(
    () => members.some((m) => m.kind === "member" && m.role === "client_admin"),
    [members]
  );
  const hasInvites = invitations.length > 0;

  const load = async () => {
    try {
      const r = await get({ data: { id } });
      setOrg(r.org as Org);
      setMembers(r.members as Member[]);
      setInvitations((r.invitations ?? []) as Invitation[]);
      setAttempts(((r as any).attempts ?? []) as Attempt[]);
    } catch (e: any) {
      setError(e?.message ?? "Failed to load");
    }
  };

  useEffect(() => { load(); /* eslint-disable-next-line */ }, [id]);

  // Auto-open the forms initially only when they haven't been used yet
  useEffect(() => {
    if (org) {
      setShowAssign((s) => s || !hasAdmin);
      setShowInvite((s) => s || (!hasInvites && members.length === 0));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [org?.id]);

  const onAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null); setNotice(null); setBusy(true);
    try {
      await assign({ data: { organizationId: id, email: adminEmail } });
      setNotice(`${adminEmail} assigned as client admin.`);
      setAdminEmail("");
      setShowAssign(false);
      await load();
    } catch (e: any) {
      setError(e?.message ?? "Failed to assign");
    } finally { setBusy(false); }
  };

  const onInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null); setNotice(null); setInviting(true);
    try {
      const emails = inviteEmails.split(/[\s,;\n]+/).map((x) => x.trim())
        .filter((x) => /^\S+@\S+\.\S+$/.test(x));
      if (!emails.length) throw new Error("Enter at least one valid email");
      const inviteBaseUrl = typeof window !== "undefined" ? window.location.origin : undefined;
      const r = await invite({ data: { organizationId: id, emails, role: inviteRole, inviteBaseUrl } });
      const sent = r.emailResults?.filter((x) => x.sent).length ?? 0;
      const failed = r.emailResults?.filter((x) => !x.sent) ?? [];
      let msg = `${r.count} invitation${r.count === 1 ? "" : "s"} created.`;
      if (sent > 0) msg += ` ${sent} email${sent === 1 ? "" : "s"} sent.`;
      if (failed.length > 0) msg += ` ${failed.length} email${failed.length === 1 ? "" : "s"} failed (${failed[0].error ?? "unknown"}).`;
      setNotice(msg);
      setInviteEmails("");
      setShowInvite(false);
      await load();
    } catch (e: any) {
      setError(e?.message ?? "Failed to invite");
    } finally { setInviting(false); }
  };


  const onRemove = async (m: Member) => {
    if (m.kind !== "member") return;
    if (!confirm("Remove this member from the organization?")) return;
    try {
      await remove({ data: { memberId: m.id } });
      await load();
    } catch (e: any) { setError(e?.message ?? "Failed to remove"); }
  };

  const onRevoke = async (inviteId: string) => {
    if (!confirm("Revoke this invitation?")) return;
    try {
      await revoke({ data: { id: inviteId } });
      await load();
    } catch (e: any) { setError(e?.message ?? "Failed to revoke"); }
  };

  const copyLink = async (link: string) => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {}
  };

  const inviteLinkFor = (token: string) =>
    typeof window === "undefined" ? ""
      : `${window.location.origin}/assessment?invite=${encodeURIComponent(token)}`;

  // Build a map of respondent_email -> latest completed attempt (for "view report" per participant)
  const attemptByEmail = useMemo(() => {
    const map = new Map<string, Attempt>();
    for (const a of attempts) {
      if (!a.respondent_email) continue;
      const e = a.respondent_email.toLowerCase();
      const existing = map.get(e);
      if (!existing || (a.completed_at && !existing.completed_at)) map.set(e, a);
    }
    return map;
  }, [attempts]);

  const completedCount = attempts.filter((a) => a.status === "completed").length;

  return (
    <div className="min-h-screen bg-background text-foreground font-display flex flex-col">
      <SiteHeader />
      <main className="flex-1 max-w-5xl mx-auto w-full px-6 py-20">
        <Link to="/admin/organizations" className="font-mono text-[11px] uppercase tracking-widest text-muted-foreground hover:text-foreground">
          ← Organizations
        </Link>
        {org && (
          <>
            <p className="font-mono text-xs uppercase tracking-[0.3em] text-accent mt-6 mb-4">
              {org.sector ?? "Organization"} · {org.slug}
            </p>
            <h1 className="text-5xl font-extrabold tracking-tighter mb-4">{org.name}</h1>
            <p className="font-serif italic text-muted-foreground mb-10">
              {members.length} participant{members.length === 1 ? "" : "s"} · {completedCount} completed assessment{completedCount === 1 ? "" : "s"}
            </p>
          </>
        )}

        {error && <p className="font-mono text-xs text-destructive mb-4">{error}</p>}
        {notice && <p className="font-mono text-xs text-accent mb-4">{notice}</p>}

        {/* Organization actions */}
        {org && (
          <section className="border border-foreground p-6 mb-10">
            <h2 className="font-mono text-[10px] uppercase tracking-[0.3em] text-muted-foreground mb-4">
              Organization actions
            </h2>
            <div className="flex flex-wrap gap-3">
              <Link
                to="/admin/activities/new"
                className="px-4 py-2 bg-foreground text-background font-mono text-[11px] uppercase tracking-widest hover:bg-accent transition-colors"
              >
                + New activity
              </Link>
              <Link
                to="/admin/activities"
                className="px-4 py-2 border border-foreground font-mono text-[11px] uppercase tracking-widest hover:bg-foreground hover:text-background transition-colors"
              >
                View activities
              </Link>
              <Link
                to="/org/$id/aggregate"
                params={{ id }}
                className="px-4 py-2 border border-foreground font-mono text-[11px] uppercase tracking-widest hover:bg-foreground hover:text-background transition-colors"
              >
                Organization report
              </Link>
              <Link
                to="/org/$id"
                params={{ id }}
                className="px-4 py-2 border border-foreground font-mono text-[11px] uppercase tracking-widest hover:bg-foreground hover:text-background transition-colors"
              >
                Members report
              </Link>
              <button
                onClick={() => copyLink(publicLink)}
                className="px-4 py-2 border border-foreground font-mono text-[11px] uppercase tracking-widest hover:bg-foreground hover:text-background transition-colors"
              >
                {copied ? "Link copied" : "Copy participation link"}
              </button>
              {org.version_id && (
                <Link
                  to="/admin/assessment/$versionId"
                  params={{ versionId: org.version_id }}
                  className="px-4 py-2 border border-foreground font-mono text-[11px] uppercase tracking-widest hover:bg-foreground hover:text-background transition-colors"
                >
                  Edit assessment
                </Link>
              )}
              {hasAdmin && (
                <button
                  onClick={() => setShowAssign((s) => !s)}
                  className="px-4 py-2 border border-border font-mono text-[11px] uppercase tracking-widest text-muted-foreground hover:border-foreground hover:text-foreground transition-colors"
                >
                  {showAssign ? "Hide assign admin" : "Assign client admin"}
                </button>
              )}
              {(hasInvites || members.length > 0) && (
                <button
                  onClick={() => setShowInvite((s) => !s)}
                  className="px-4 py-2 border border-border font-mono text-[11px] uppercase tracking-widest text-muted-foreground hover:border-foreground hover:text-foreground transition-colors"
                >
                  {showInvite ? "Hide invitations" : "Send invitations"}
                </button>
              )}
            </div>
            <div className="mt-4 flex flex-wrap gap-3 items-center">
              <code className="flex-1 min-w-[260px] break-all text-xs bg-muted/30 px-3 py-2">{publicLink}</code>
            </div>
          </section>
        )}

        {/* Unified participants list */}
        {(() => {
          type Participant = {
            key: string;
            email: string;
            displayName: string | null;
            role: string;
            type: "member" | "invitation" | "link";
            status: string;
            attempt?: Attempt;
            memberId?: string;
            invitationId?: string;
            invitationToken?: string;
          };
          const seen = new Set<string>();
          const participants: Participant[] = [];

          for (const m of members) {
            const email = (m.email ?? "").toLowerCase();
            if (email) seen.add(email);
            const att = attemptByEmail.get(email);
            const status =
              att?.status === "completed" ? "completed"
              : att ? "in_progress"
              : m.kind === "respondent" ? "joined"
              : "active";
            participants.push({
              key: `m-${m.id}`,
              email: m.email,
              displayName: m.display_name,
              role: m.role,
              type: m.kind === "respondent" ? "link" : "member",
              status,
              attempt: att,
              memberId: m.kind === "member" ? m.id : undefined,
            });
          }

          for (const inv of invitations) {
            const email = (inv.email ?? "").toLowerCase();
            if (seen.has(email)) continue;
            seen.add(email);
            participants.push({
              key: `i-${inv.id}`,
              email: inv.email,
              displayName: null,
              role: inv.role,
              type: "invitation",
              status: inv.status, // pending | accepted | revoked
              invitationId: inv.id,
              invitationToken: inv.token,
            });
          }

          const typeLabel: Record<Participant["type"], string> = {
            member: "Member",
            invitation: "Invited",
            link: "Via link",
          };
          const statusClass = (s: string) =>
            s === "completed" || s === "accepted" || s === "active" || s === "joined"
              ? "text-accent"
              : s === "revoked"
              ? "text-destructive"
              : "text-muted-foreground";

          return (
            <>
              <div className="flex items-baseline justify-between border-b border-border pb-3 mb-6">
                <h3 className="text-xl font-medium tracking-tight">Participants</h3>
                <span className="font-mono text-[10px] uppercase tracking-[0.3em] text-muted-foreground">
                  {participants.length}
                </span>
              </div>
              {participants.length === 0 ? (
                <p className="font-serif italic text-muted-foreground mb-12">
                  No participants yet. Share the participation link or send invitations to get started.
                </p>
              ) : (
                <ul className="divide-y divide-border mb-12">
                  {participants.map((p) => {
                    const att = p.attempt;
                    const link = p.invitationToken ? inviteLinkFor(p.invitationToken) : null;
                    return (
                      <li key={p.key} className="py-5 flex flex-wrap items-center justify-between gap-4">
                        <div className="min-w-0 flex-1">
                          <p className="text-lg font-medium truncate">{p.displayName ?? p.email}</p>
                          <p className="text-sm text-muted-foreground mt-1 flex flex-wrap items-center gap-x-2">
                            <span className="truncate">{p.email}</span>
                            <span>·</span>
                            <span className="uppercase tracking-widest font-mono text-[10px]">
                              {p.role.replace(/_/g, " ")}
                            </span>
                            <span>·</span>
                            <span className="font-mono text-[10px] uppercase tracking-widest">
                              {typeLabel[p.type]}
                            </span>
                            <span>·</span>
                            <span className={`font-mono text-[10px] uppercase tracking-widest ${statusClass(p.status)}`}>
                              {p.status.replace(/_/g, " ")}
                            </span>
                            {att?.status === "completed" && (
                              <span className="font-mono text-[10px] uppercase tracking-widest">
                                · maturity {att.maturity_level?.toFixed(2) ?? "—"} · {att.matrix_cell ?? "—"}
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
                          {link && (
                            <button
                              onClick={() => copyLink(link)}
                              className="font-mono text-[11px] uppercase tracking-widest text-muted-foreground hover:text-foreground"
                            >
                              Copy link
                            </button>
                          )}
                          {p.memberId && (
                            <button
                              onClick={() => onRemove({ id: p.memberId!, kind: "member" } as Member)}
                              className="font-mono text-[11px] uppercase tracking-widest text-muted-foreground hover:text-destructive"
                            >
                              Remove
                            </button>
                          )}
                          {p.invitationId && p.status !== "revoked" && p.status !== "accepted" && (
                            <button
                              onClick={() => onRevoke(p.invitationId!)}
                              className="font-mono text-[11px] uppercase tracking-widest text-muted-foreground hover:text-destructive"
                            >
                              Revoke
                            </button>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </>
          );
        })()}

        {/* Assign client admin (collapsible) */}
        {showAssign && (
          <section className="border border-foreground p-6 mb-10">
            <h2 className="font-mono text-[10px] uppercase tracking-[0.3em] text-muted-foreground mb-4">
              Assign client admin
            </h2>
            <form onSubmit={onAssign} className="flex flex-wrap gap-4 items-end">
              <div className="flex-1 min-w-[240px]">
                <input
                  type="email" required value={adminEmail}
                  onChange={(e) => setAdminEmail(e.target.value)}
                  className="w-full bg-transparent border-b border-foreground py-2 text-lg focus:outline-none"
                  placeholder="admin@company.com"
                />
              </div>
              <button
                type="submit" disabled={busy}
                className="px-6 py-3 border border-foreground font-mono text-xs uppercase tracking-widest hover:bg-foreground hover:text-background transition-colors disabled:opacity-40"
              >
                {busy ? "Assigning…" : "Assign admin"}
              </button>
            </form>
            <p className="font-serif italic text-sm text-muted-foreground mt-3">
              The user must have signed up first.
            </p>
          </section>
        )}

        {/* Invitations (collapsible) */}
        {showInvite && (
          <section className="border border-foreground p-6 mb-10">
            <h2 className="font-mono text-[10px] uppercase tracking-[0.3em] text-muted-foreground mb-4">
              Send invitations (single or batch)
            </h2>
            <form onSubmit={onInvite} className="space-y-4">
              <textarea
                value={inviteEmails}
                onChange={(e) => setInviteEmails(e.target.value)}
                rows={4}
                placeholder="alice@co.com, bob@co.com&#10;carol@co.com"
                className="w-full bg-transparent border border-border focus:border-foreground p-3 text-base font-mono outline-none transition-colors"
              />
              <div className="flex flex-wrap gap-4 items-center">
                <select
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value as any)}
                  className="bg-transparent border border-foreground px-3 py-2 font-mono text-xs uppercase tracking-widest"
                >
                  <option value="respondent">Respondent</option>
                  <option value="client_admin">Client admin</option>
                </select>
                <button
                  type="submit" disabled={inviting}
                  className="px-6 py-3 border border-foreground font-mono text-xs uppercase tracking-widest hover:bg-foreground hover:text-background transition-colors disabled:opacity-40"
                >
                  {inviting ? "Creating…" : "Create invitations"}
                </button>
                <span className="font-serif italic text-sm text-muted-foreground">
                  Separate emails by comma, space, or newline.
                </span>
              </div>
            </form>
          </section>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
