import { Link, useRouter, useRouterState } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { ChevronDown, LogOut, User as UserIcon, Building2, ShieldCheck, ClipboardList, LayoutGrid } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { getMyAdminAccess, type AdminAccess } from "@/lib/access.functions";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import vairaLogo from "@/assets/vaira-logo.png";
import vairaLogoWhite from "@/assets/vaira-logo-white.png";

function initialsOf(name: string | null, email: string | null) {
  const src = (name || email || "?").trim();
  if (!src) return "?";
  const parts = src.split(/[\s@._-]+/).filter(Boolean);
  const a = parts[0]?.[0] ?? "?";
  const b = parts[1]?.[0] ?? "";
  return (a + b).toUpperCase();
}

function roleLabel(access: AdminAccess | null): string {
  if (!access) return "Member";
  if (access.isSuperAdmin) return "Super admin";
  if (access.isClientAdmin) return "Client admin";
  return "Member";
}

export function SiteHeader() {
  const router = useRouter();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const getAccess = useServerFn(getMyAdminAccess);
  const [email, setEmail] = useState<string | null>(null);
  const [access, setAccess] = useState<AdminAccess | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const loadAccess = async (fallbackEmail?: string | null) => {
      try {
        const r = await getAccess({ data: {} as never });
        setAccess(r);
        setEmail(r.email ?? fallbackEmail ?? null);
      } catch {
        setAccess(null);
        setEmail(fallbackEmail ?? null);
      } finally {
        setReady(true);
      }
    };

    supabase.auth.getUser().then(({ data }) => {
      const userEmail = data.user?.email ?? null;
      setEmail(userEmail);
      if (data.user) void loadAccess(userEmail);
      else setReady(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      const sessionEmail = session?.user?.email ?? null;
      setEmail(sessionEmail);
      if (session?.user) void loadAccess(sessionEmail);
      else {
        setAccess(null);
        setReady(true);
      }
    });
    return () => sub.subscription.unsubscribe();
  }, [getAccess]);

  const signOut = async () => {
    await supabase.auth.signOut();
    router.navigate({ to: "/" });
  };

  const isAuthed = !!email;
  const section = useMemo(() => {
    if (pathname.startsWith("/admin")) return "Admin console";
    if (pathname.startsWith("/org")) return "Client portal";
    if (pathname.startsWith("/report")) return "Diagnostic report";
    if (pathname.startsWith("/assessment")) return "Assessment";
    if (pathname.startsWith("/me")) return "Your attempts";
    return "Workspace";
  }, [pathname]);

  // === LOGGED-OUT / LANDING HEADER ===
  if (!isAuthed) {
    return (
      <nav className="sticky top-0 z-50 bg-background/80 backdrop-blur-md border-b border-border px-6 py-4 flex justify-between items-center">
        <div className="flex items-center gap-10">
          <Link to="/" className="flex items-center" aria-label="VAIRA — VCL AI Readiness Assessment">
            <img src={vairaLogo} alt="VAIRA — VCL AI Readiness Assessment" className="h-10 w-auto" />
          </Link>
          <div className="hidden md:flex gap-7 text-[11px] font-mono uppercase tracking-widest text-muted-foreground">
            <Link to="/" hash="methodology" className="hover:text-foreground transition-colors">
              Methodology
            </Link>
            <Link to="/" hash="dimensions" className="hover:text-foreground transition-colors">
              Dimensions
            </Link>
            <Link to="/" hash="framework" className="hover:text-foreground transition-colors">
              Framework
            </Link>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <Link
            to="/login"
            className="px-4 py-2 text-xs font-mono uppercase tracking-widest text-muted-foreground hover:text-foreground"
          >
            Sign in
          </Link>
          <Link
            to="/assessment"
            className="px-4 py-2 bg-foreground text-background text-xs font-mono uppercase tracking-widest hover:bg-accent transition-colors"
          >
            Start Assessment
          </Link>
        </div>
      </nav>
    );
  }

  // === AUTHENTICATED HEADER (distinctly different) ===
  const NavItem = ({
    to,
    label,
    icon: Icon,
    match,
  }: {
    to: string;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    match: (p: string) => boolean;
  }) => {
    const active = match(pathname);
    return (
      <Link
        to={to}
        className={cn(
          "group inline-flex items-center gap-2 px-3 py-2 font-mono text-[11px] uppercase tracking-widest transition-colors border-b-2",
          active
            ? "text-background border-accent"
            : "text-background/60 hover:text-background border-transparent hover:border-background/30",
        )}
      >
        <Icon className="h-3.5 w-3.5" />
        {label}
      </Link>
    );
  };

  return (
    <header className="sticky top-0 z-50">
      {/* Primary ink bar */}
      <div className="bg-foreground text-background">
        <div className="px-6 h-14 flex items-center justify-between gap-6">
          <div className="flex items-center gap-8">
            <Link to="/" className="flex items-center gap-3" aria-label="VAIRA">
              <img src={vairaLogoWhite} alt="VAIRA" className="h-8 w-auto" />
              <span className="hidden sm:inline text-[10px] font-mono uppercase tracking-[0.25em] text-background/50 pl-2 border-l border-background/20">
                VCL AI Readiness Assessment
              </span>
            </Link>

            <nav className="hidden md:flex items-center gap-1">
              <NavItem
                to="/me"
                label="Submissions"
                icon={ClipboardList}
                match={(p) => p === "/me" || p.startsWith("/report")}
              />
              {access?.isClientAdmin && (
                <NavItem
                  to="/org"
                  label="Client portal"
                  icon={Building2}
                  match={(p) => p.startsWith("/org")}
                />
              )}
              {access?.isSuperAdmin && (
                <DropdownMenu>
                  <DropdownMenuTrigger
                    className={cn(
                      "inline-flex items-center gap-2 px-3 py-2 font-mono text-[11px] uppercase tracking-widest border-b-2 transition-colors outline-none",
                      pathname.startsWith("/admin")
                        ? "text-background border-accent"
                        : "text-background/60 hover:text-background border-transparent hover:border-background/30",
                    )}
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Admin
                    <ChevronDown className="h-3 w-3" />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className="min-w-56">
                    <DropdownMenuLabel className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
                      Super admin
                    </DropdownMenuLabel>
                    <DropdownMenuItem asChild>
                      <Link to="/admin/activities" className="font-mono text-xs uppercase tracking-widest">
                        <ClipboardList className="h-3.5 w-3.5 mr-2" /> Activities
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                      <Link to="/admin/organizations" className="font-mono text-xs uppercase tracking-widest">
                        <Building2 className="h-3.5 w-3.5 mr-2" /> Organizations
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                      <Link to="/admin/assessment" className="font-mono text-xs uppercase tracking-widest">
                        <LayoutGrid className="h-3.5 w-3.5 mr-2" /> Assessment versions
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                      <Link to="/admin/benchmarks" className="font-mono text-xs uppercase tracking-widest">
                        <LayoutGrid className="h-3.5 w-3.5 mr-2" /> Benchmark matrix
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                      <Link to="/admin/preamble" className="font-mono text-xs uppercase tracking-widest">
                        <LayoutGrid className="h-3.5 w-3.5 mr-2" /> Context questions
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                      <Link to="/admin/facts" className="font-mono text-xs uppercase tracking-widest">
                        <LayoutGrid className="h-3.5 w-3.5 mr-2" /> Facts
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                      <Link to="/admin/prompts" className="font-mono text-xs uppercase tracking-widest">
                        <LayoutGrid className="h-3.5 w-3.5 mr-2" /> AI prompts
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                      <Link to="/admin/email" className="font-mono text-xs uppercase tracking-widest">
                        <LayoutGrid className="h-3.5 w-3.5 mr-2" /> Email (SMTP)
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                      <Link to="/admin/email-templates" className="font-mono text-xs uppercase tracking-widest">
                        <LayoutGrid className="h-3.5 w-3.5 mr-2" /> Email templates
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                      <Link to="/admin/ai-settings" className="font-mono text-xs uppercase tracking-widest">
                        <LayoutGrid className="h-3.5 w-3.5 mr-2" /> AI provider
                      </Link>
                    </DropdownMenuItem>


                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </nav>
          </div>

          <div className="flex items-center gap-3">
            <Link
              to="/assessment"
              className="hidden sm:inline px-3 py-1.5 bg-accent text-accent-foreground font-mono text-[10px] uppercase tracking-widest hover:opacity-90 transition-opacity"
            >
              New attempt
            </Link>
            <DropdownMenu>
              <DropdownMenuTrigger className="flex items-center gap-2.5 pl-1 pr-2 py-1 hover:bg-background/10 transition-colors outline-none">
                <span className="inline-flex h-7 w-7 items-center justify-center bg-accent text-accent-foreground font-mono text-[10px] font-bold">
                  {initialsOf(access?.displayName ?? null, email)}
                </span>
                <span className="hidden lg:flex flex-col items-start leading-tight">
                  <span className="font-mono text-[10px] uppercase tracking-widest text-background/60">
                    {roleLabel(access)}
                  </span>
                  <span className="text-xs text-background max-w-[180px] truncate">
                    {access?.displayName ?? email}
                  </span>
                </span>
                <ChevronDown className="h-3.5 w-3.5 text-background/60" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="min-w-60">
                <DropdownMenuLabel className="flex flex-col gap-0.5">
                  <span className="text-sm font-medium">{access?.displayName ?? "Account"}</span>
                  <span className="font-mono text-[10px] text-muted-foreground truncate">{email}</span>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link to="/me" className="font-mono text-xs uppercase tracking-widest">
                    <UserIcon className="h-3.5 w-3.5 mr-2" /> Submissions
                  </Link>
                </DropdownMenuItem>
                {access?.isClientAdmin && (
                  <DropdownMenuItem asChild>
                    <Link to="/org" className="font-mono text-xs uppercase tracking-widest">
                      <Building2 className="h-3.5 w-3.5 mr-2" /> Client portal
                    </Link>
                  </DropdownMenuItem>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={signOut}
                  className="font-mono text-xs uppercase tracking-widest text-destructive focus:text-destructive"
                >
                  <LogOut className="h-3.5 w-3.5 mr-2" /> Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </div>

      {/* Secondary context bar */}
      <div className="bg-background/90 backdrop-blur-md border-b border-border">
        <div className="px-6 h-9 flex items-center justify-between text-[10px] font-mono uppercase tracking-[0.25em] text-muted-foreground">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-accent" />
              {section}
            </span>
            <span className="text-border">/</span>
            <span className="text-foreground/70"></span>
          </div>
          <div className="hidden md:flex items-center gap-4">
            <span>{ready ? "Session active" : "Syncing…"}</span>
          </div>
        </div>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="mt-32 border-t border-border px-6 py-12 flex flex-col md:flex-row justify-between items-center gap-8">
      <div className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
        © {new Date().getFullYear()} VAIRA · VCL AI Readiness Assessment
      </div>
      <div className="flex gap-8 font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
        <span></span>
        <span>Privacy Protocol</span>
        <span>Methodology</span>
      </div>
    </footer>
  );
}
