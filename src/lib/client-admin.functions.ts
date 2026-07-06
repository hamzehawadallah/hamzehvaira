import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

export const lookupOrgBySlug = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ slug: z.string().min(1).max(80) }).parse(input))
  .handler(async ({ data }) => {
    const { data: org } = await supabaseAdmin
      .from("organizations")
      .select("id, name, slug, sector, version_id")
      .eq("slug", data.slug)
      .maybeSingle();
    return { org };
  });

export const listMyClientOrgs = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: memberships, error } = await supabaseAdmin
      .from("organization_members")
      .select("organization_id, role")
      .eq("user_id", context.userId)
      .eq("role", "client_admin");
    if (error) throw new Error(error.message);

    const ids = (memberships ?? []).map((m) => m.organization_id);
    if (!ids.length) return { orgs: [] };

    const { data: orgs } = await supabaseAdmin
      .from("organizations")
      .select("id, name, slug, sector, created_at")
      .in("id", ids)
      .order("name", { ascending: true });

    return { orgs: orgs ?? [] };
  });

export const getOrgDashboard = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    // Verify user is client_admin or super_admin for this org
    const { data: membership } = await supabaseAdmin
      .from("organization_members")
      .select("role")
      .eq("organization_id", data.id)
      .eq("user_id", context.userId)
      .eq("role", "client_admin")
      .maybeSingle();
    const { data: superRole } = await supabaseAdmin
      .from("user_roles")
      .select("role")
      .eq("user_id", context.userId)
      .eq("role", "super_admin")
      .maybeSingle();
    if (!membership && !superRole) throw new Error("Forbidden");

    const { data: org } = await supabaseAdmin
      .from("organizations")
      .select("id, name, slug, sector")
      .eq("id", data.id)
      .single();
    if (!org) throw new Error("Organization not found");

    const { data: attempts } = await supabaseAdmin
      .from("assessment_attempts")
      .select("id, status, started_at, completed_at, respondent_name, respondent_email, matrix_cell, maturity_level, role_tier, fn_area, report_token")
      .eq("organization_id", data.id)
      .order("started_at", { ascending: false })
      .limit(500);

    return { org, attempts: attempts ?? [] };
  });

async function assertOrgAdmin(userId: string, orgId: string) {
  const { data: membership } = await supabaseAdmin
    .from("organization_members")
    .select("role")
    .eq("organization_id", orgId)
    .eq("user_id", userId)
    .eq("role", "client_admin")
    .maybeSingle();
  if (membership) return;
  const { data: superRole } = await supabaseAdmin
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "super_admin")
    .maybeSingle();
  if (!superRole) throw new Error("Forbidden");
}

export const removeParticipant = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({
      organizationId: z.string().uuid(),
      attemptId: z.string().uuid(),
      removeAllByEmail: z.boolean().default(false),
    }).parse(input)
  )
  .handler(async ({ data, context }) => {
    await assertOrgAdmin(context.userId, data.organizationId);

    // Find the attempt and confirm it belongs to the org
    const { data: attempt, error: aErr } = await supabaseAdmin
      .from("assessment_attempts")
      .select("id, organization_id, respondent_email")
      .eq("id", data.attemptId)
      .maybeSingle();
    if (aErr) throw new Error(aErr.message);
    if (!attempt || attempt.organization_id !== data.organizationId) {
      throw new Error("Attempt not found in this organization");
    }

    // Collect attempt ids to remove
    let attemptIds: string[] = [data.attemptId];
    if (data.removeAllByEmail && attempt.respondent_email) {
      const { data: more } = await supabaseAdmin
        .from("assessment_attempts")
        .select("id")
        .eq("organization_id", data.organizationId)
        .eq("respondent_email", attempt.respondent_email);
      attemptIds = Array.from(new Set([...(more ?? []).map((m) => m.id), data.attemptId]));
    }

    // Detach invitations pointing at these attempts
    await supabaseAdmin
      .from("organization_invitations")
      .update({ attempt_id: null })
      .in("attempt_id", attemptIds);

    // Delete answers, then attempts
    const { error: ansErr } = await supabaseAdmin
      .from("attempt_answers")
      .delete()
      .in("attempt_id", attemptIds);
    if (ansErr) throw new Error(ansErr.message);

    const { error: delErr } = await supabaseAdmin
      .from("assessment_attempts")
      .delete()
      .in("id", attemptIds);
    if (delErr) throw new Error(delErr.message);

    return { ok: true, removed: attemptIds.length };
  });
