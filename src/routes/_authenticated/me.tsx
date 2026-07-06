import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { SiteHeader, SiteFooter } from "@/components/site-chrome";
import { getMyAdminAccess, type AdminAccess } from "@/lib/access.functions";

export const Route = createFileRoute("/_authenticated/me")({
  head: () => ({ meta: [{ title: "Admin · attempts — VCL AI Readiness Assessment" }] }),
  component: MePage,
});

type AttemptRow = {
  id: string;
  status: string;
  started_at: string;
  completed_at: string | null;
  matrix_cell: string | null;
  maturity_level: number | null;
  respondent_name: string | null;
  respondent_email: string | null;
  report_token: string | null;
};

function MePage() {
  const navigate = useNavigate();
  const getAccess = useServerFn(getMyAdminAccess);
  const [attempts, setAttempts] = useState<AttemptRow[] | null>(null);
  const [access, setAccess] = useState<AdminAccess | null>(null);

  useEffect(() => {
    (async () => {
      const currentAccess = await getAccess({ data: {} as never });
      setAccess(currentAccess);
      if (!currentAccess.isSuperAdmin && currentAccess.isClientAdmin) {
        navigate({ to: "/org" });
        return;
      }
      if (!currentAccess.isSuperAdmin) {
        setAttempts([]);
        return;
      }
      const { data } = await supabase
        .from("assessment_attempts")
        .select(
          "id, status, started_at, completed_at, matrix_cell, maturity_level, respondent_name, respondent_email, report_token",
        )
        .order("started_at", { ascending: false })
        .limit(200);
      setAttempts((data ?? []) as AttemptRow[]);
    })();
  }, [getAccess, navigate]);

  const completed = attempts?.filter((a) => a.status === "completed") ?? [];

  return (
    <div className="min-h-screen bg-background text-foreground font-display flex flex-col">
      <SiteHeader />
      <main className="flex-1 max-w-6xl mx-auto w-full px-6 py-20">
        <p className="font-mono text-xs uppercase tracking-[0.3em] text-accent mb-4">
          Admin · VCL AI Readiness Assessment
        </p>
        <div className="flex items-baseline justify-between flex-wrap gap-4 mb-12">
          <h1 className="text-5xl font-extrabold tracking-tighter">All attempts.</h1>
          <div className="flex flex-wrap gap-5">
            {access?.isClientAdmin && (
              <Link
                to="/org"
                className="font-mono text-[11px] uppercase tracking-widest text-muted-foreground hover:text-foreground"
              >
                Client portal →
              </Link>
            )}
            <Link
              to="/admin/organizations"
              className="font-mono text-[11px] uppercase tracking-widest text-foreground hover:text-accent"
            >
              Manage organizations →
            </Link>
          </div>
        </div>

        {access && !access.isSuperAdmin && !access.isClientAdmin && (
          <p className="font-serif italic text-muted-foreground mb-8">
            Your account does not have admin portal access yet.
          </p>
        )}

        <div className="flex items-baseline justify-between border-b border-border pb-3 mb-6">
          <h3 className="text-xl font-medium tracking-tight">Completed</h3>
          <span className="font-mono text-[10px] uppercase tracking-[0.3em] text-muted-foreground">
            {completed.length} on record
          </span>
        </div>
        {attempts === null ? (
          <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">
            Loading…
          </p>
        ) : completed.length === 0 ? (
          <p className="font-serif italic text-muted-foreground">No completed attempts yet.</p>
        ) : (
          <ul className="divide-y divide-border">
            {completed.map((a) => (
              <li key={a.id} className="py-5 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-muted-foreground">
                    {a.completed_at ? new Date(a.completed_at).toLocaleString() : "—"}
                  </p>
                  <p className="text-lg mt-1 truncate">
                    <span className="font-medium">{a.respondent_name ?? "Anonymous"}</span>
                    <span className="text-muted-foreground"> · {a.respondent_email ?? "—"}</span>
                  </p>
                  <p className="text-sm text-muted-foreground mt-1">
                    {a.matrix_cell ?? "—"} · maturity {a.maturity_level?.toFixed(2) ?? "—"}
                  </p>
                </div>
                <Link
                  to="/report/$attemptId"
                  params={{ attemptId: a.id }}
                  search={{ t: a.report_token ?? "" }}
                  className="font-mono text-[11px] uppercase tracking-widest text-foreground hover:text-accent shrink-0"
                >
                  View report →
                </Link>
              </li>
            ))}
          </ul>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
