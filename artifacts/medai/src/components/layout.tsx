import { Link, useLocation } from "wouter";
import { LayoutDashboard, Stethoscope, Pill, Users, History } from "lucide-react";

export function Layout({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();

  const links = [
    { href: "/", label: "Dashboard", icon: LayoutDashboard },
    { href: "/analyze", label: "AI Case Builder", icon: Stethoscope },
    { href: "/prescription", label: "Prescription Check", icon: Pill },
    { href: "/patients", label: "Patient Registry", icon: Users },
    { href: "/records", label: "History & Records", icon: History },
  ];

  return (
    <div className="flex h-screen w-full overflow-hidden bg-background">
      <aside className="w-64 flex-col bg-sidebar text-sidebar-foreground flex flex-shrink-0 border-r border-sidebar-border">
        <div className="h-16 flex items-center px-6 border-b border-sidebar-border">
          <h1 className="font-bold text-xl tracking-tight text-white">MedAI</h1>
        </div>
        <nav className="flex-1 overflow-y-auto py-4 px-3 space-y-1">
          {links.map((link) => {
            const active = location === link.href || (link.href !== "/" && location.startsWith(link.href));
            const Icon = link.icon;
            return (
              <Link key={link.href} href={link.href} className={`flex items-center px-3 py-2.5 text-sm font-medium rounded-md transition-colors ${active ? "bg-sidebar-primary text-sidebar-primary-foreground" : "text-sidebar-foreground/70 hover:text-sidebar-foreground hover:bg-sidebar-accent"}`}>
                <Icon className="w-5 h-5 mr-3 flex-shrink-0" />
                {link.label}
              </Link>
            );
          })}
        </nav>
        <div className="p-4 border-t border-sidebar-border text-xs text-sidebar-foreground/50">
          Clinical Decision Support v0.1
        </div>
      </aside>
      <main className="flex-1 overflow-y-auto flex flex-col">
        {children}
      </main>
    </div>
  );
}
