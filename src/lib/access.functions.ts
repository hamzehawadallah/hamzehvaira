import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

export type AdminAccess = {
  email: string | null;
  displayName: string | null;
  roles: string[];
  isSuperAdmin: boolean;
  isClientAdmin: boolean;
  clientOrgCount: number;
  firstClientOrgId: string | null;
};

export const getMyAdminAccess = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<AdminAccess> => {
    const [{ data: profile }, { data: roles }, { data: memberships }] = await Promise.all([
      supabaseAdmin
        .from("profiles")
        .select("email, display_name")
        .eq("id", context.userId)
        .maybeSingle(),
      supabaseAdmin.from("user_roles").select("role").eq("user_id", context.userId),
      supabaseAdmin
        .from("organization_members")
        .select("organization_id")
        .eq("user_id", context.userId)
        .eq("role", "client_admin"),
    ]);

    const roleList = Array.from(new Set((roles ?? []).map((r) => r.role).filter(Boolean)));
    const clientOrgIds = Array.from(new Set((memberships ?? []).map((m) => m.organization_id)));

    return {
      email: profile?.email ?? null,
      displayName: profile?.display_name ?? null,
      roles: roleList,
      isSuperAdmin: roleList.includes("super_admin"),
      isClientAdmin: roleList.includes("client_admin") || clientOrgIds.length > 0,
      clientOrgCount: clientOrgIds.length,
      firstClientOrgId: clientOrgIds[0] ?? null,
    };
  });
