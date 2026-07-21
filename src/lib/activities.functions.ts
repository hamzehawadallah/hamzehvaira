import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { renderAndSendTemplate } from "./email-send.server";

async function assertSuperAdmin(userId: string) {
  const { data } = await supabaseAdmin
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "super_admin")
    .maybeSingle();
  if (!data) throw new Error("Forbidden: super admin only");
}

function randomToken() {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Array.from(bytes).map((b) => b.toString(16).padStart(2, "0")).join("");
}

const EmailListSchema = z.array(
  z.object({ email: z.string().email().max(320), name: z.string().max(200).optional().nullable() })
).max(1000);

export const listActivities = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({
      organizationId: z.union([z.string().uuid(), z.literal("public"), z.literal("all")]).default("all"),
    }).parse(input ?? {})
  )
  .handler(async ({ data, context }) => {
    await assertSuperAdmin(context.userId);
    let q = supabaseAdmin
      .from("assessment_activities")
      .select("id, name, organization_id, version_id, status, created_at")
      .order("created_at", { ascending: false });
    if (data.organizationId === "public") q = q.is("organization_id", null);
    else if (data.organizationId !== "all") q = q.eq("organization_id", data.organizationId);
    const { data: acts, error } = await q;
    if (error) throw new Error(error.message);

    const ids = (acts ?? []).map((a) => a.id);
    const orgIds = Array.from(new Set((acts ?? []).map((a) => a.organization_id).filter(Boolean) as string[]));
    const versionIds = Array.from(new Set((acts ?? []).map((a) => a.version_id)));

    const [{ data: orgs }, { data: vers }, { data: parts }, { data: atts }] = await Promise.all([
      orgIds.length
        ? supabaseAdmin.from("organizations").select("id, name, slug").in("id", orgIds)
        : Promise.resolve({ data: [] as any[] }),
      versionIds.length
        ? supabaseAdmin.from("assessment_versions").select("id, version, title").in("id", versionIds)
        : Promise.resolve({ data: [] as any[] }),
      ids.length
        ? supabaseAdmin.from("activity_participants").select("activity_id").in("activity_id", ids)
        : Promise.resolve({ data: [] as any[] }),
      ids.length
        ? supabaseAdmin.from("assessment_attempts").select("activity_id, status").in("activity_id", ids)
        : Promise.resolve({ data: [] as any[] }),
    ]);

    const orgMap = new Map<string, any>(); (orgs ?? []).forEach((o: any) => orgMap.set(o.id, o));
    const verMap = new Map<string, any>(); (vers ?? []).forEach((v: any) => verMap.set(v.id, v));
    const partCount: Record<string, number> = {};
    (parts ?? []).forEach((p: any) => { partCount[p.activity_id] = (partCount[p.activity_id] ?? 0) + 1; });
    const completed: Record<string, number> = {};
    const inProgress: Record<string, number> = {};
    (atts ?? []).forEach((a: any) => {
      if (a.status === "completed") completed[a.activity_id] = (completed[a.activity_id] ?? 0) + 1;
      else if (a.status === "in_progress") inProgress[a.activity_id] = (inProgress[a.activity_id] ?? 0) + 1;
    });

    return {
      activities: (acts ?? []).map((a) => ({
        ...a,
        organization: a.organization_id ? orgMap.get(a.organization_id) ?? null : null,
        version: verMap.get(a.version_id) ?? null,
        participants_count: partCount[a.id] ?? 0,
        completed_count: completed[a.id] ?? 0,
        in_progress_count: inProgress[a.id] ?? 0,
      })),
    };
  });

export const getActivity = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    await assertSuperAdmin(context.userId);
    const { data: base, error } = await supabaseAdmin
      .from("assessment_activities")
      .select("id, name, organization_id, version_id, status, created_at")
      .eq("id", data.id)
      .single();
    if (error || !base) throw new Error("Activity not found");

    // The share-link columns arrive with a migration that may not have reached this
    // database yet. Read them separately so a pending migration degrades to "link
    // unavailable" instead of failing the whole activity lookup.
    const { data: linkCols } = await supabaseAdmin
      .from("assessment_activities")
      .select("public_token, public_link_enabled")
      .eq("id", data.id)
      .maybeSingle();
    const act = {
      ...base,
      public_token: linkCols?.public_token ?? null,
      public_link_enabled: linkCols?.public_link_enabled ?? false,
    };

    const [{ data: org }, { data: ver }, { data: parts }, { data: atts }] = await Promise.all([
      act.organization_id
        ? supabaseAdmin.from("organizations").select("id, name, slug, sector").eq("id", act.organization_id).maybeSingle()
        : Promise.resolve({ data: null as any }),
      supabaseAdmin.from("assessment_versions").select("id, version, title").eq("id", act.version_id).maybeSingle(),
      supabaseAdmin.from("activity_participants")
        .select("id, email, name, invite_token, invited_at, last_emailed_at, source")
        .eq("activity_id", act.id)
        .order("invited_at", { ascending: true })
        .then((r) =>
          r.error
            ? supabaseAdmin.from("activity_participants")
                .select("id, email, name, invite_token, invited_at, last_emailed_at")
                .eq("activity_id", act.id)
                .order("invited_at", { ascending: true })
            : r
        ),
      supabaseAdmin.from("assessment_attempts")
        .select("id, respondent_email, status, started_at, completed_at, report_token, maturity_level, matrix_cell")
        .eq("activity_id", act.id),
    ]);

    const byEmail = new Map<string, any>();
    (atts ?? []).forEach((a: any) => {
      if (!a.respondent_email) return;
      const k = a.respondent_email.toLowerCase();
      const existing = byEmail.get(k);
      if (!existing || (a.completed_at && !existing.completed_at)) byEmail.set(k, a);
    });

    return {
      activity: act,
      organization: org ?? null,
      version: ver ?? null,
      participants: (parts ?? []).map((p: any) => ({
        ...p,
        attempt: byEmail.get(p.email.toLowerCase()) ?? null,
      })),
    };
  });

async function sendActivityInvite(opts: {
  email: string;
  activityName: string;
  organizationName: string | null;
  token: string;
  inviteBaseUrl: string;
}) {
  const base = opts.inviteBaseUrl.replace(/\/+$/, "");
  const link = `${base}/assessment/invite/${encodeURIComponent(opts.token)}`;
  const displayName = opts.organizationName
    ? `${opts.organizationName} — ${opts.activityName}`
    : opts.activityName;
  return renderAndSendTemplate("organization_invitation", opts.email, {
    organization_name: displayName,
    role: "Participant",
    invite_link: link,
  });
}

export const createActivity = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({
      name: z.string().min(1).max(160),
      organizationId: z.string().uuid().nullable(),
      versionId: z.string().uuid(),
      participants: EmailListSchema,
      inviteBaseUrl: z.string().url().max(500).optional(),
      sendEmail: z.boolean().default(true),
    }).parse(input)
  )
  .handler(async ({ data, context }) => {
    await assertSuperAdmin(context.userId);

    const { data: act, error } = await supabaseAdmin
      .from("assessment_activities")
      .insert({
        name: data.name.trim(),
        organization_id: data.organizationId,
        version_id: data.versionId,
        created_by: context.userId,
      })
      .select("id, name, organization_id")
      .single();
    if (error || !act) throw new Error(error?.message ?? "Failed to create activity");

    const cleaned = Array.from(
      new Map(
        data.participants
          .map((p) => ({ email: p.email.toLowerCase().trim(), name: p.name?.trim() || null }))
          .filter((p) => p.email)
          .map((p) => [p.email, p]),
      ).values(),
    );

    let inserted: Array<{ id: string; email: string; invite_token: string; name: string | null }> = [];
    if (cleaned.length) {
      const rows = cleaned.map((p) => ({
        activity_id: act.id,
        email: p.email,
        name: p.name,
        invite_token: randomToken(),
        last_emailed_at: data.sendEmail ? new Date().toISOString() : null,
      }));
      const { data: ins, error: pErr } = await supabaseAdmin
        .from("activity_participants")
        .insert(rows)
        .select("id, email, invite_token, name");
      if (pErr) throw new Error(pErr.message);
      inserted = ins ?? [];
    }

    let orgName: string | null = null;
    if (act.organization_id) {
      const { data: org } = await supabaseAdmin
        .from("organizations").select("name").eq("id", act.organization_id).maybeSingle();
      orgName = org?.name ?? null;
    }

    const emailResults: Array<{ email: string; sent: boolean; error?: string }> = [];
    if (data.sendEmail && data.inviteBaseUrl && inserted.length) {
      for (const p of inserted) {
        try {
          const r = await sendActivityInvite({
            email: p.email, activityName: act.name, organizationName: orgName,
            token: p.invite_token, inviteBaseUrl: data.inviteBaseUrl,
          });
          emailResults.push({ email: p.email, sent: r.sent });
        } catch (e: any) {
          emailResults.push({ email: p.email, sent: false, error: e?.message ?? "send failed" });
        }
      }
    }

    return { activityId: act.id, participantCount: inserted.length, emailResults };
  });

export const addParticipants = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({
      activityId: z.string().uuid(),
      participants: EmailListSchema,
      inviteBaseUrl: z.string().url().max(500).optional(),
      sendEmail: z.boolean().default(true),
    }).parse(input)
  )
  .handler(async ({ data, context }) => {
    await assertSuperAdmin(context.userId);
    const { data: act } = await supabaseAdmin
      .from("assessment_activities")
      .select("id, name, organization_id")
      .eq("id", data.activityId)
      .single();
    if (!act) throw new Error("Activity not found");

    const cleaned = Array.from(
      new Map(
        data.participants
          .map((p) => ({ email: p.email.toLowerCase().trim(), name: p.name?.trim() || null }))
          .filter((p) => p.email)
          .map((p) => [p.email, p]),
      ).values(),
    );
    if (!cleaned.length) return { added: 0, emailResults: [] };

    const rows = cleaned.map((p) => ({
      activity_id: act.id,
      email: p.email,
      name: p.name,
      invite_token: randomToken(),
      last_emailed_at: data.sendEmail ? new Date().toISOString() : null,
    }));
    const { data: ins, error } = await supabaseAdmin
      .from("activity_participants")
      .upsert(rows, { onConflict: "activity_id,email", ignoreDuplicates: true })
      .select("id, email, invite_token");
    if (error) throw new Error(error.message);

    let orgName: string | null = null;
    if (act.organization_id) {
      const { data: org } = await supabaseAdmin
        .from("organizations").select("name").eq("id", act.organization_id).maybeSingle();
      orgName = org?.name ?? null;
    }

    const emailResults: Array<{ email: string; sent: boolean; error?: string }> = [];
    if (data.sendEmail && data.inviteBaseUrl && ins?.length) {
      for (const p of ins) {
        try {
          const r = await sendActivityInvite({
            email: p.email, activityName: act.name, organizationName: orgName,
            token: p.invite_token, inviteBaseUrl: data.inviteBaseUrl,
          });
          emailResults.push({ email: p.email, sent: r.sent });
        } catch (e: any) {
          emailResults.push({ email: p.email, sent: false, error: e?.message ?? "send failed" });
        }
      }
    }

    return { added: ins?.length ?? 0, emailResults };
  });

export const removeParticipant = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    await assertSuperAdmin(context.userId);
    const { error } = await supabaseAdmin.from("activity_participants").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const resendInvite = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({
      id: z.string().uuid(),
      inviteBaseUrl: z.string().url().max(500),
    }).parse(input)
  )
  .handler(async ({ data, context }) => {
    await assertSuperAdmin(context.userId);
    const { data: p } = await supabaseAdmin
      .from("activity_participants")
      .select("id, email, invite_token, activity_id")
      .eq("id", data.id)
      .single();
    if (!p) throw new Error("Participant not found");
    const { data: act } = await supabaseAdmin
      .from("assessment_activities")
      .select("name, organization_id")
      .eq("id", p.activity_id)
      .single();
    if (!act) throw new Error("Activity not found");
    let orgName: string | null = null;
    if (act.organization_id) {
      const { data: org } = await supabaseAdmin
        .from("organizations").select("name").eq("id", act.organization_id).maybeSingle();
      orgName = org?.name ?? null;
    }
    const r = await sendActivityInvite({
      email: p.email, activityName: act.name, organizationName: orgName,
      token: p.invite_token, inviteBaseUrl: data.inviteBaseUrl,
    });
    await supabaseAdmin
      .from("activity_participants")
      .update({ last_emailed_at: new Date().toISOString() })
      .eq("id", p.id);
    return { sent: r.sent };
  });

export const setActivityStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ id: z.string().uuid(), status: z.enum(["active", "closed"]) }).parse(input)
  )
  .handler(async ({ data, context }) => {
    await assertSuperAdmin(context.userId);
    const { error } = await supabaseAdmin
      .from("assessment_activities").update({ status: data.status }).eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** Turn the open link on/off, or rotate it to invalidate a link already shared. */
export const setActivityPublicLink = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({
      id: z.string().uuid(),
      enabled: z.boolean().optional(),
      regenerate: z.boolean().optional(),
    }).parse(input)
  )
  .handler(async ({ data, context }) => {
    await assertSuperAdmin(context.userId);
    const patch: { public_link_enabled?: boolean; public_token?: string } = {};
    if (data.enabled !== undefined) patch.public_link_enabled = data.enabled;
    if (data.regenerate) patch.public_token = randomToken();
    if (Object.keys(patch).length === 0) throw new Error("Nothing to update");

    const { data: updated, error } = await supabaseAdmin
      .from("assessment_activities")
      .update(patch)
      .eq("id", data.id)
      .select("public_token, public_link_enabled")
      .single();
    if (error || !updated) throw new Error(error?.message ?? "Failed to update link");
    return updated;
  });

// ---- Anonymous (token-based) participant flow ----

export const resolveInvite = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ token: z.string().min(8).max(200) }).parse(input))
  .handler(async ({ data }) => {
    const { data: p } = await supabaseAdmin
      .from("activity_participants")
      .select("id, email, name, activity_id, invite_token")
      .eq("invite_token", data.token)
      .maybeSingle();
    if (!p) return { ok: false as const, reason: "not_found" as const };

    const { data: act } = await supabaseAdmin
      .from("assessment_activities")
      .select("id, name, organization_id, version_id, status")
      .eq("id", p.activity_id)
      .single();
    if (!act) return { ok: false as const, reason: "not_found" as const };

    let organization: { id: string; name: string; slug: string } | null = null;
    if (act.organization_id) {
      const { data: org } = await supabaseAdmin
        .from("organizations").select("id, name, slug").eq("id", act.organization_id).maybeSingle();
      organization = (org as any) ?? null;
    }

    // Duplicate check: only completed attempts in THIS activity for this email
    const { data: priorCompleted } = await supabaseAdmin
      .from("assessment_attempts")
      .select("id, report_token, completed_at")
      .eq("activity_id", act.id)
      .eq("status", "completed")
      .ilike("respondent_email", p.email)
      .order("completed_at", { ascending: false })
      .limit(1);
    const duplicate = (priorCompleted ?? [])[0] ?? null;

    // In-progress attempt to resume?
    const { data: inProgress } = await supabaseAdmin
      .from("assessment_attempts")
      .select("id, report_token")
      .eq("activity_id", act.id)
      .eq("status", "in_progress")
      .ilike("respondent_email", p.email)
      .order("started_at", { ascending: false })
      .limit(1);

    return {
      ok: true as const,
      activity: { id: act.id, name: act.name, status: act.status, version_id: act.version_id },
      organization,
      participant: { id: p.id, email: p.email, name: p.name },
      duplicate: duplicate ? { attemptId: duplicate.id, reportToken: duplicate.report_token, completedAt: duplicate.completed_at } : null,
      inProgress: (inProgress ?? [])[0] ? { attemptId: inProgress![0].id, reportToken: inProgress![0].report_token } : null,
    };
  });

// ---- Open activity link (anyone with the link can join) ----

/** Loads the activity behind a public share token. No participant is created yet. */
export const resolvePublicActivity = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ token: z.string().min(8).max(200) }).parse(input))
  .handler(async ({ data }) => {
    const { data: act } = await supabaseAdmin
      .from("assessment_activities")
      .select("id, name, organization_id, version_id, status, public_link_enabled")
      .eq("public_token", data.token)
      .maybeSingle();
    if (!act) return { ok: false as const, reason: "not_found" as const };
    if (!act.public_link_enabled) return { ok: false as const, reason: "disabled" as const };

    let organization: { id: string; name: string; slug: string } | null = null;
    if (act.organization_id) {
      const { data: org } = await supabaseAdmin
        .from("organizations").select("id, name, slug").eq("id", act.organization_id).maybeSingle();
      organization = (org as any) ?? null;
    }

    return {
      ok: true as const,
      activity: { id: act.id, name: act.name, status: act.status, version_id: act.version_id },
      organization,
    };
  });

/**
 * Looks up what a given email has already done in this activity, so the join page
 * can offer "resume" / "open my report" instead of silently starting a duplicate.
 */
export const lookupPublicActivityEmail = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z.object({
      token: z.string().min(8).max(200),
      email: z.string().email().max(320),
    }).parse(input)
  )
  .handler(async ({ data }) => {
    const email = data.email.trim().toLowerCase();
    const { data: act } = await supabaseAdmin
      .from("assessment_activities")
      .select("id, public_link_enabled")
      .eq("public_token", data.token)
      .maybeSingle();
    if (!act || !act.public_link_enabled) return { ok: false as const };

    const [{ data: priorCompleted }, { data: inProgress }] = await Promise.all([
      supabaseAdmin
        .from("assessment_attempts")
        .select("id, report_token, completed_at")
        .eq("activity_id", act.id)
        .eq("status", "completed")
        .ilike("respondent_email", email)
        .order("completed_at", { ascending: false })
        .limit(1),
      supabaseAdmin
        .from("assessment_attempts")
        .select("id, report_token")
        .eq("activity_id", act.id)
        .eq("status", "in_progress")
        .ilike("respondent_email", email)
        .order("started_at", { ascending: false })
        .limit(1),
    ]);

    const dup = (priorCompleted ?? [])[0] ?? null;
    const wip = (inProgress ?? [])[0] ?? null;
    return {
      ok: true as const,
      duplicate: dup ? { attemptId: dup.id, reportToken: dup.report_token, completedAt: dup.completed_at } : null,
      inProgress: wip ? { attemptId: wip.id, reportToken: wip.report_token } : null,
    };
  });

/**
 * Enrolls the visitor as a participant of the activity (source 'self') and starts
 * an attempt tagged with activity_id. Mirrors beginActivityAttempt, except the
 * email comes from the visitor rather than from a pre-created invite row.
 */
export const beginPublicActivityAttempt = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z.object({
      token: z.string().min(8).max(200),
      name: z.string().min(1).max(200),
      email: z.string().email().max(320),
      resubmit: z.boolean().optional(),
    }).parse(input)
  )
  .handler(async ({ data }) => {
    const email = data.email.trim().toLowerCase();
    const name = data.name.trim();

    const { data: act } = await supabaseAdmin
      .from("assessment_activities")
      .select("id, organization_id, version_id, status, public_link_enabled")
      .eq("public_token", data.token)
      .maybeSingle();
    if (!act) throw new Error("This link is not valid.");
    if (!act.public_link_enabled) throw new Error("This link has been turned off.");
    if (act.status !== "active") throw new Error("This activity is closed.");

    // Enroll as a participant. Existing rows (invited or self) are left untouched
    // so we never clobber an invite_token that has already been emailed out.
    const { data: existingPart } = await supabaseAdmin
      .from("activity_participants")
      .select("id, name")
      .eq("activity_id", act.id)
      .ilike("email", email)
      .maybeSingle();

    if (!existingPart) {
      await supabaseAdmin
        .from("activity_participants")
        .insert({
          activity_id: act.id,
          email,
          name: name || null,
          invite_token: randomToken(),
          source: "self",
        })
        // Concurrent submits from the same email race on UNIQUE(activity_id, email);
        // losing the race is fine, the row exists either way.
        .select("id")
        .maybeSingle();
    } else if (!existingPart.name && name) {
      await supabaseAdmin
        .from("activity_participants")
        .update({ name })
        .eq("id", existingPart.id);
    }

    if (!data.resubmit) {
      const { data: existing } = await supabaseAdmin
        .from("assessment_attempts")
        .select("id, report_token")
        .eq("activity_id", act.id)
        .eq("status", "in_progress")
        .ilike("respondent_email", email)
        .order("started_at", { ascending: false })
        .limit(1);
      if (existing && existing[0]) {
        return { attemptId: existing[0].id, reportToken: existing[0].report_token! };
      }
    }

    const { data: ins, error } = await supabaseAdmin
      .from("assessment_attempts")
      .insert({
        version_id: act.version_id,
        status: "in_progress",
        respondent_name: name,
        respondent_email: email,
        organization_id: act.organization_id,
        activity_id: act.id,
      })
      .select("id, report_token")
      .single();
    if (error || !ins) throw new Error(error?.message ?? "Could not start attempt");
    return { attemptId: ins.id, reportToken: ins.report_token! };
  });

export const beginActivityAttempt = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z.object({
      token: z.string().min(8),
      name: z.string().min(1).max(200),
      resubmit: z.boolean().optional(),
    }).parse(input)
  )
  .handler(async ({ data }) => {
    const { data: p } = await supabaseAdmin
      .from("activity_participants")
      .select("id, email, activity_id")
      .eq("invite_token", data.token)
      .maybeSingle();
    if (!p) throw new Error("Invitation not found");

    const { data: act } = await supabaseAdmin
      .from("assessment_activities")
      .select("id, organization_id, version_id, status")
      .eq("id", p.activity_id)
      .single();
    if (!act) throw new Error("Activity not found");
    if (act.status !== "active") throw new Error("This activity is closed.");

    // Resume in-progress if not resubmitting
    if (!data.resubmit) {
      const { data: existing } = await supabaseAdmin
        .from("assessment_attempts")
        .select("id, report_token")
        .eq("activity_id", act.id)
        .eq("status", "in_progress")
        .ilike("respondent_email", p.email)
        .order("started_at", { ascending: false })
        .limit(1);
      if (existing && existing[0]) {
        return { attemptId: existing[0].id, reportToken: existing[0].report_token! };
      }
    }

    const { data: ins, error } = await supabaseAdmin
      .from("assessment_attempts")
      .insert({
        version_id: act.version_id,
        status: "in_progress",
        respondent_name: data.name.trim(),
        respondent_email: p.email,
        organization_id: act.organization_id,
        activity_id: act.id,
      })
      .select("id, report_token")
      .single();
    if (error || !ins) throw new Error(error?.message ?? "Could not start attempt");
    return { attemptId: ins.id, reportToken: ins.report_token! };
  });
