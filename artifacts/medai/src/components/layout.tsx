import { Link, useLocation } from "wouter";
import { LayoutDashboard, Stethoscope, Pill, Users, History, Activity } from "lucide-react";

export function Layout({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();

  const links = [
    { href: "/",            label: "Dashboard",       icon: LayoutDashboard, dot: "bg-indigo-400"  },
    { href: "/analyze",     label: "AI Case Builder", icon: Stethoscope,     dot: "bg-sky-400"     },
    { href: "/prescription",label: "Prescription Check", icon: Pill,         dot: "bg-emerald-400" },
    { href: "/patients",    label: "Patient Registry",icon: Users,           dot: "bg-violet-400"  },
    { href: "/records",     label: "History & Records",icon: History,        dot: "bg-amber-400"   },
  ];

  return (
    <div className="flex h-screen w-full overflow-hidden bg-background">
      <aside className="w-64 flex-col flex flex-shrink-0 border-r border-sidebar-border bg-sidebar text-sidebar-foreground">
        {/* Logo */}
        <div className="h-16 flex items-center gap-3 px-5 border-b border-sidebar-border bg-sidebar">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-sky-400 to-indigo-600 flex items-center justify-center flex-shrink-0 shadow-md">
            <Activity className="w-4 h-4 text-white" />
          </div>
          <div>
            <h1 className="font-bold text-base tracking-tight text-white leading-none">MedAI</h1>
            <p className="text-[10px] text-sidebar-foreground/50 leading-none mt-0.5">Clinical AI Platform</p>
          </div>
        </div>

        {/* Nav */}
        <nav className="flex-1 overflow-y-auto py-4 px-3 space-y-0.5">
          {links.map((link) => {
            const active = location === link.href || (link.href !== "/" && location.startsWith(link.href));
            const Icon = link.icon;
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`group flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-xl transition-all duration-200 relative ${
                  active
                    ? "bg-sidebar-primary text-sidebar-primary-foreground shadow-sm"
                    : "text-sidebar-foreground/65 hover:text-sidebar-foreground hover:bg-sidebar-accent"
                }`}
              >
                {active && (
                  <span className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-5 rounded-r-full bg-white/60" />
                )}
                <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${active ? "bg-white" : link.dot} ${active ? "opacity-100" : "opacity-60 group-hover:opacity-100"} transition-opacity`} />
                <Icon className="w-4 h-4 flex-shrink-0" />
                {link.label}
              </Link>
            );
          })}
        </nav>

        {/* Footer */}
        <div className="p-4 border-t border-sidebar-border">
          <div className="flex items-center gap-2">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-green-500" />
            </span>
            <p className="text-[11px] text-sidebar-foreground/50">System online · v0.1</p>
          </div>
        </div>
      </aside>

      <main className="flex-1 overflow-y-auto flex flex-col">
        {children}
      </main>
    </div>
  );
}
