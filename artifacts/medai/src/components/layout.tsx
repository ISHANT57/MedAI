import { useState, useEffect } from "react";
import { Link, useLocation } from "wouter";
import { LayoutDashboard, Stethoscope, Pill, Users, History, Activity } from "lucide-react";

function Topbar() {
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(t);
  }, []);

  const hour = now.getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const dateStr = now.toLocaleDateString(undefined, {
    weekday: "short", month: "short", day: "numeric",
  });

  return (
    <div className="h-11 flex-shrink-0 flex items-center justify-between px-6 border-b bg-background/80 backdrop-blur-sm">
      <p className="text-xs text-muted-foreground font-medium">
        {greeting} &mdash; <span className="text-foreground/60">{dateStr}</span>
      </p>
      <div className="flex items-center gap-1.5">
        <span className="relative flex h-1.5 w-1.5">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-60" />
          <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-emerald-500" />
        </span>
        <span className="text-[11px] text-muted-foreground">All systems operational</span>
      </div>
    </div>
  );
}

export function Layout({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();

  const links = [
    { href: "/",             label: "Dashboard",          icon: LayoutDashboard, dot: "bg-indigo-400"  },
    { href: "/analyze",      label: "AI Case Builder",    icon: Stethoscope,     dot: "bg-sky-400"     },
    { href: "/prescription", label: "Prescription Check", icon: Pill,            dot: "bg-emerald-400" },
    { href: "/patients",     label: "Patient Registry",   icon: Users,           dot: "bg-violet-400"  },
    { href: "/records",      label: "History & Records",  icon: History,         dot: "bg-amber-400"   },
  ];

  return (
    <div className="flex h-screen w-full overflow-hidden bg-background">
      {/* Sidebar */}
      <aside className="w-60 flex-shrink-0 flex flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground">
        {/* Logo */}
        <div className="h-14 flex items-center gap-3 px-4 border-b border-sidebar-border">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-sky-400 to-indigo-600 flex items-center justify-center flex-shrink-0 shadow-lg shadow-indigo-500/25">
            <Activity className="w-4 h-4 text-white" />
          </div>
          <div>
            <h1 className="font-bold text-[15px] tracking-tight text-white leading-none">MedAI</h1>
            <p className="text-[10px] text-sidebar-foreground/40 mt-0.5 tracking-wide">Clinical AI Platform</p>
          </div>
        </div>

        {/* Nav */}
        <nav className="flex-1 overflow-y-auto py-3 px-2 space-y-0.5">
          <p className="text-[10px] font-bold uppercase tracking-widest text-sidebar-foreground/30 px-3 pb-1.5 pt-1">
            Navigation
          </p>
          {links.map((link) => {
            const active = location === link.href || (link.href !== "/" && location.startsWith(link.href));
            const Icon = link.icon;
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`group flex items-center gap-3 px-3 py-2.5 text-[13px] font-medium rounded-xl relative overflow-hidden transition-all duration-200 ${
                  active
                    ? "bg-sidebar-primary text-sidebar-primary-foreground shadow-sm"
                    : "text-sidebar-foreground/55 hover:text-sidebar-foreground hover:bg-sidebar-accent"
                }`}
              >
                {active && (
                  <span className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-5 rounded-r-full bg-white/40" />
                )}
                <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 transition-all duration-200 ${
                  active ? "bg-white scale-110" : `${link.dot} opacity-40 group-hover:opacity-70`
                }`} />
                <Icon className="w-4 h-4 flex-shrink-0" />
                <span className="truncate">{link.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* Sidebar footer */}
        <div className="px-4 py-3 border-t border-sidebar-border">
          <div className="flex items-center gap-2">
            <span className="relative flex h-2 w-2 flex-shrink-0">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-60" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
            </span>
            <p className="text-[11px] text-sidebar-foreground/35 tracking-wide">System online · v0.1</p>
          </div>
        </div>
      </aside>

      {/* Main area */}
      <div className="flex-1 flex flex-col overflow-hidden main-bg">
        <Topbar />
        <main className="flex-1 overflow-y-auto animate-page-in">
          {children}
        </main>
      </div>
    </div>
  );
}
