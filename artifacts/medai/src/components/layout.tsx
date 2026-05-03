import { useState, useEffect } from "react";
import { Link, useLocation } from "wouter";
import { useTheme } from "next-themes";
import { motion, AnimatePresence } from "framer-motion";
import {
  LayoutDashboard, Stethoscope, Pill, Users, History,
  Activity, Brain, Plus, HeartPulse, Moon, Sun,
} from "lucide-react";

function DarkToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted) return <div className="w-7 h-7" />;

  return (
    <button
      onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
      aria-label="Toggle theme"
      className="inline-flex items-center justify-center w-7 h-7 rounded-md border border-border bg-card text-muted-foreground hover:text-foreground hover:bg-muted transition-all active:scale-95"
    >
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={resolvedTheme}
          initial={{ rotate: -30, opacity: 0, scale: 0.8 }}
          animate={{ rotate: 0, opacity: 1, scale: 1 }}
          exit={{ rotate: 30, opacity: 0, scale: 0.8 }}
          transition={{ duration: 0.18, ease: "easeOut" }}
          className="flex items-center justify-center"
        >
          {resolvedTheme === "dark"
            ? <Sun className="w-3.5 h-3.5" />
            : <Moon className="w-3.5 h-3.5" />
          }
        </motion.span>
      </AnimatePresence>
    </button>
  );
}

function Topbar() {
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(t);
  }, []);

  const hour = now.getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const dateStr = now.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });

  return (
    <header className="h-12 flex-shrink-0 flex items-center justify-between px-5 border-b border-border bg-card/90 backdrop-blur-sm z-10">
      <p className="text-xs text-muted-foreground font-medium hidden sm:block">
        {greeting} &mdash; <span className="text-foreground/70">{dateStr}</span>
      </p>

      <div className="flex items-center gap-1.5">
        <Link href="/analyze">
          <button className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted hover:border-primary/40 hover:text-primary transition-all active:scale-95 shadow-xs">
            <Brain className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Analyze Case</span>
          </button>
        </Link>
        <Link href="/prescription">
          <button className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted hover:border-primary/40 hover:text-primary transition-all active:scale-95 shadow-xs">
            <Pill className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Check Rx</span>
          </button>
        </Link>
        <Link href="/patients">
          <button className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-xs font-semibold text-white hover:bg-primary/90 transition-all active:scale-95 shadow-sm">
            <Plus className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Add Patient</span>
          </button>
        </Link>
      </div>

      <div className="flex items-center gap-2">
        <div className="hidden sm:flex items-center gap-1.5">
          <span className="relative flex h-1.5 w-1.5">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-60" />
            <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-emerald-500" />
          </span>
          <span className="text-[11px] text-muted-foreground">All systems operational</span>
        </div>
        <DarkToggle />
      </div>
    </header>
  );
}

const NAV_LINKS = [
  { href: "/",             label: "Dashboard",          icon: LayoutDashboard },
  { href: "/analyze",      label: "AI Case Builder",    icon: Stethoscope     },
  { href: "/prescription", label: "Prescription Check", icon: Pill            },
  { href: "/patients",     label: "Patient Registry",   icon: Users           },
  { href: "/records",      label: "History & Records",  icon: History         },
];

const PAGE_TRANSITION = {
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0 },
  exit:    { opacity: 0, y: -6 },
  transition: { duration: 0.22, ease: [0.16, 1, 0.3, 1] as [number, number, number, number] },
};

export function Layout({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();

  return (
    <div className="flex h-screen w-full overflow-hidden bg-background">
      {/* ── Sidebar ─────────────────────────────────────────────────────────── */}
      <aside className="w-56 flex-shrink-0 flex flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground">
        {/* Logo */}
        <div className="h-12 flex items-center gap-3 px-4 border-b border-sidebar-border">
          <motion.div
            whileHover={{ scale: 1.08 }}
            transition={{ type: "spring", stiffness: 400, damping: 20 }}
            className="w-7 h-7 rounded-lg bg-primary flex items-center justify-center flex-shrink-0 shadow shadow-primary/30"
          >
            <HeartPulse className="w-4 h-4 text-white" />
          </motion.div>
          <div>
            <h1 className="font-bold text-[14px] tracking-tight text-white leading-none">MedAI</h1>
            <p className="text-[9px] text-sidebar-foreground/40 mt-0.5 tracking-widest uppercase">Clinical AI</p>
          </div>
        </div>

        {/* Nav */}
        <nav className="flex-1 overflow-y-auto py-4 px-2 space-y-0.5">
          <p className="text-[9px] font-bold uppercase tracking-widest text-sidebar-foreground/25 px-3 pb-2">
            Navigation
          </p>
          {NAV_LINKS.map((link) => {
            const active = location === link.href || (link.href !== "/" && location.startsWith(link.href));
            const Icon = link.icon;
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`group flex items-center gap-3 px-3 py-2 text-[13px] font-medium rounded-md relative transition-all duration-150 ${
                  active
                    ? "bg-sidebar-primary text-sidebar-primary-foreground shadow-sm"
                    : "text-sidebar-foreground/50 hover:text-sidebar-foreground hover:bg-sidebar-accent"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="nav-indicator"
                    className="absolute left-0 top-1/2 -translate-y-1/2 w-0.5 h-4 rounded-r-full bg-white/60"
                    transition={{ type: "spring", stiffness: 500, damping: 35 }}
                  />
                )}
                <Icon className={`w-4 h-4 flex-shrink-0 transition-colors ${active ? "text-white" : "text-sidebar-foreground/40 group-hover:text-sidebar-foreground/70"}`} />
                <span className="truncate">{link.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* Footer */}
        <div className="px-4 py-3 border-t border-sidebar-border">
          <div className="flex items-center gap-2">
            <Activity className="w-3 h-3 text-sidebar-foreground/20" />
            <p className="text-[10px] text-sidebar-foreground/25 tracking-wide">System online · v0.1</p>
          </div>
        </div>
      </aside>

      {/* ── Main ──────────────────────────────────────────────────────────────── */}
      <div className="flex-1 flex flex-col overflow-hidden main-bg">
        <Topbar />
        <main className="flex-1 overflow-y-auto">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={location}
              {...PAGE_TRANSITION}
              className="min-h-full"
            >
              {children}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
    </div>
  );
}
