import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { renderAndSendTemplate } from "./email-send.server";


async function assertSuperAdmin(userId: string) {
  const { data, error } = await supabaseAdmin
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "super_admin")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Forbidden: super admin only");
}

function slugify(name: string) {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || "org";
}

export const listOrganizations = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertSuperAdmin(context.userId);
    const { data: orgs, error } = await supabaseAdmin
      .from("organizations")
      .select("id, name, slug, sector, created_at")
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);

    const ids = (orgs ?? []).map((o) => o.id);
    const counts: Record<string, { admins: number; members: number }> = {};
    if (ids.length) {
      const { data: members } = await supabaseAdmin
        .from("organization_members")
        .select("organization_id, role")
        .in("organization_id", ids);
      for (const m of members ?? []) {
        const c = counts[m.organization_id] ?? { admins: 0, members: 0 };
        if (m.role === "client_admin") c.admins += 1;
        counts[m.organization_id] = c;
      }
      // Count participants as distinct respondent emails across attempts
      const { data: attempts } = await supabaseAdmin
        .from("assessment_attempts")
        .select("organization_id, respondent_email")
        .in("organization_id", ids);
      const seen: Record<string, Set<string>> = {};
      for (const a of attempts ?? []) {
        if (!a.organization_id) continue;
        const key = (a.respondent_email ?? "").toLowerCase().trim();
        if (!key) continue;
        const s = seen[a.organization_id] ?? new Set<string>();
        s.add(key);
        seen[a.organization_id] = s;
      }
      for (const id of ids) {
        const c = counts[id] ?? { admins: 0, members: 0 };
        c.members = seen[id]?.size ?? 0;
        counts[id] = c;
      }
    }
    return {
      orgs: (orgs ?? []).map((o) => ({
        ...o,
        admins: counts[o.id]?.admins ?? 0,
        members: counts[o.id]?.members ?? 0,
      })),
    };
  });

async function cloneActiveVersionForOrg(orgName: string, orgSlug: string) {
  // Find current active version as template
  const { data: template } = await supabaseAdmin
    .from("assessment_versions")
    .select("id")
    .eq("is_active", true)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  const { data: newVer, error: vErr } = await supabaseAdmin
    .from("assessment_versions")
    .insert({
      version: `org-${orgSlug}-${Date.now().toString(36)}`,
      title: orgName,
      is_active: false,
    })
    .select("id")
    .single();
  if (vErr) throw new Error(vErr.message);

  if (template) {
    const { data: qs } = await supabaseAdmin
      .from("questions")
      .select("id, position, tag, dimension, preamble_key, prompt, helper_text")
      .eq("version_id", template.id)
      .order("position");
    for (const q of qs ?? []) {
      const { data: newQ, error: qErr } = await supabaseAdmin
        .from("questions")
        .insert({
          version_id: newVer.id,
          position: q.position,
          tag: q.tag,
          dimension: q.dimension,
          preamble_key: q.preamble_key,
          prompt: q.prompt,
          helper_text: q.helper_text,
        })
        .select("id")
        .single();
      if (qErr) throw new Error(qErr.message);
      const { data: opts } = await supabaseAdmin
        .from("question_options")
        .select("position, label, body, score, preamble_value")
        .eq("question_id", q.id)
        .order("position");
      if (opts && opts.length) {
        await supabaseAdmin.from("question_options").insert(
          opts.map((o) => ({ ...o, question_id: newQ.id }))
        );
      }
    }
  }
  return newVer.id as string;
}

export const createOrganization = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({
      name: z.string().min(2).max(120),
      sector: z.string().max(120).optional().nullable(),
    }).parse(input)
  )
  .handler(async ({ data, context }) => {
    await assertSuperAdmin(context.userId);
    let slug = slugify(data.name);
    for (let i = 0; i < 5; i++) {
      const { data: existing } = await supabaseAdmin
        .from("organizations")
        .select("id")
        .eq("slug", slug)
        .maybeSingle();
      if (!existing) break;
      slug = `${slugify(data.name)}-${Math.random().toString(36).slice(2, 6)}`;
    }
    const versionId = await cloneActiveVersionForOrg(data.name, slug);
    const { data: org, error } = await supabaseAdmin
      .from("organizations")
      .insert({ name: data.name, slug, sector: data.sector ?? null, version_id: versionId })
      .select("id, name, slug, sector, version_id")
      .single();
    if (error) throw new Error(error.message);
    return { org };
  });

export const getOrganization = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    await assertSuperAdmin(context.userId);
    const { data: org, error } = await supabaseAdmin
      .from("organizations")
      .select("id, name, slug, sector, created_at, version_id")
      .eq("id", data.id)
      .single();
    if (error || !org) throw new Error("Organization not found");

    const { data: members } = await supabaseAdmin
      .from("organization_members")
      .select("id, role, user_id, created_at")
      .eq("organization_id", data.id)
      .order("created_at", { ascending: true });

    const userIds = (members ?? []).map((m) => m.user_id);
    const profiles: Record<string, { email: string; display_name: string | null }> = {};
    if (userIds.length) {
      const { data: profs } = await supabaseAdmin
        .from("profiles")
        .select("id, email, display_name")
        .in("id", userIds);
      for (const p of profs ?? []) profiles[p.id] = { email: p.email, display_name: p.display_name };
    }

    const { data: invites } = await supabaseAdmin
      .from("organization_invitations")
      .select("id, email, role, token, status, created_at, accepted_at")
      .eq("organization_id", data.id)
      .order("created_at", { ascending: false });

    const { data: attempts } = await supabaseAdmin
      .from("assessment_attempts")
      .select("id, respondent_email, respondent_name, status, started_at, completed_at, report_token, maturity_level, matrix_cell")
      .eq("organization_id", data.id)
      .order("started_at", { ascending: false });

    const memberRows = (members ?? []).map((m) => ({
      id: m.id,
      kind: "member" as const,
      role: m.role,
      user_id: m.user_id,
      email: profiles[m.user_id]?.email ?? "—",
      display_name: profiles[m.user_id]?.display_name ?? null,
      created_at: m.created_at,
    }));
    const memberEmails = new Set(memberRows.map((m) => (m.email ?? "").toLowerCase()));

    // Add respondents (people who took via org link) as participant entries
    const seenRespondent = new Set<string>();
    const respondentRows = (attempts ?? [])
      .filter((a) => a.respondent_email)
      .filter((a) => {
        const e = a.respondent_email!.toLowerCase();
        if (memberEmails.has(e) || seenRespondent.has(e)) return false;
        seenRespondent.add(e);
        return true;
      })
      .map((a) => ({
        id: `r-${a.id}`,
        kind: "respondent" as const,
        role: "respondent",
        user_id: null,
        email: a.respondent_email!,
        display_name: a.respondent_name,
        created_at: a.started_at,
      }));

    return {
      org,
      members: [...memberRows, ...respondentRows],
      invitations: invites ?? [],
      attempts: attempts ?? [],
    };
  });

export const assignClientAdmin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({
      organizationId: z.string().uuid(),
      email: z.string().email(),
    }).parse(input)
  )
  .handler(async ({ data, context }) => {
    await assertSuperAdmin(context.userId);
    const email = data.email.toLowerCase().trim();

    const { data: profile, error: pErr } = await supabaseAdmin
      .from("profiles")
      .select("id, email")
      .ilike("email", email)
      .maybeSingle();
    if (pErr) throw new Error(pErr.message);
    if (!profile) {
      throw new Error(`No user with email ${email}. Ask them to sign up first, then retry.`);
    }

    // Upsert org membership as client_admin
    const { error: mErr } = await supabaseAdmin
      .from("organization_members")
      .upsert(
        { organization_id: data.organizationId, user_id: profile.id, role: "client_admin" },
        { onConflict: "organization_id,user_id" }
      );
    if (mErr) throw new Error(mErr.message);

    // Ensure client_admin role exists in user_roles (separate from membership)
    const { data: existingRole } = await supabaseAdmin
      .from("user_roles")
      .select("id")
      .eq("user_id", profile.id)
      .eq("role", "client_admin")
      .maybeSingle();
    if (!existingRole) {
      const { error: rErr } = await supabaseAdmin
        .from("user_roles")
        .insert({ user_id: profile.id, role: "client_admin" });
      if (rErr) throw new Error(rErr.message);
    }

    return { ok: true };
  });

export const removeOrgMember = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ memberId: z.string().uuid() }).parse(input)
  )
  .handler(async ({ data, context }) => {
    await assertSuperAdmin(context.userId);
    const { error } = await supabaseAdmin
      .from("organization_members")
      .delete()
      .eq("id", data.memberId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const inviteToOrganization = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({
      organizationId: z.string().uuid(),
      emails: z.array(z.string().email()).min(1).max(500),
      role: z.enum(["respondent", "client_admin"]).default("respondent"),
      inviteBaseUrl: z.string().url().max(500).optional(),
      sendEmail: z.boolean().default(true),
    }).parse(input)
  )
  .handler(async ({ data, context }) => {
    await assertSuperAdmin(context.userId);
    const cleaned = Array.from(
      new Set(data.emails.map((e) => e.toLowerCase().trim()).filter(Boolean))
    );

    const rows = cleaned.map((email) => ({
      organization_id: data.organizationId,
      email,
      role: data.role,
      invited_by: context.userId,
    }));

    const { data: inserted, error } = await supabaseAdmin
      .from("organization_invitations")
      .insert(rows)
      .select("id, email, token, role");
    if (error) throw new Error(error.message);

    const sendResults: Array<{ email: string; sent: boolean; error?: string }> = [];
    if (data.sendEmail && inserted && inserted.length > 0 && data.inviteBaseUrl) {
      const { data: org } = await supabaseAdmin
        .from("organizations")
        .select("name")
        .eq("id", data.organizationId)
        .maybeSingle();
      const orgName = org?.name ?? "the organization";
      const base = data.inviteBaseUrl.replace(/\/+$/, "");
      for (const inv of inserted) {
        const link = `${base}/assessment?invite=${encodeURIComponent(inv.token)}`;
        try {
          await renderAndSendTemplate("organization_invitation", inv.email, {
            organization_name: orgName,
            role: inv.role,
            invite_link: link,
          });
          sendResults.push({ email: inv.email, sent: true });
        } catch (e: any) {
          sendResults.push({ email: inv.email, sent: false, error: e?.message ?? "send failed" });
        }
      }
    }

    return {
      invitations: inserted ?? [],
      count: inserted?.length ?? 0,
      emailResults: sendResults,
    };
  });


export const revokeInvitation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    await assertSuperAdmin(context.userId);
    const { error } = await supabaseAdmin
      .from("organization_invitations")
      .delete()
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// Public: look up invitation by token (used by assessment page)
export const getInvitationByToken = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ token: z.string().min(8) }).parse(input))
  .handler(async ({ data }) => {
    const { data: inv } = await supabaseAdmin
      .from("organization_invitations")
      .select("id, email, status, organization_id, role")
      .eq("token", data.token)
      .maybeSingle();
    if (!inv) return { invitation: null };
    const { data: org } = await supabaseAdmin
      .from("organizations")
      .select("id, name, slug, sector, version_id")
      .eq("id", inv.organization_id)
      .single();
    return { invitation: inv, org };
  });

// Public: mark invitation as accepted with a specific attempt
export const acceptInvitation = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z.object({
      token: z.string().min(8),
      attemptId: z.string().uuid(),
    }).parse(input)
  )
  .handler(async ({ data }) => {
    const { error } = await supabaseAdmin
      .from("organization_invitations")
      .update({
        status: "accepted",
        accepted_at: new Date().toISOString(),
        attempt_id: data.attemptId,
      })
      .eq("token", data.token);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
