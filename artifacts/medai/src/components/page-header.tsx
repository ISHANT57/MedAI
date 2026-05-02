import { cn } from "@/lib/utils";

const BADGE_STYLES = {
  blue:   "bg-blue-100 text-blue-700 border border-blue-200",
  green:  "bg-emerald-100 text-emerald-700 border border-emerald-200",
  red:    "bg-red-100 text-red-700 border border-red-200",
  amber:  "bg-amber-100 text-amber-700 border border-amber-200",
  violet: "bg-violet-100 text-violet-700 border border-violet-200",
  teal:   "bg-teal-100 text-teal-700 border border-teal-200",
};

interface PageHeaderProps {
  icon: React.ReactNode;
  iconGradient?: string;
  title: string;
  description?: string;
  badge?: { label: string; color: keyof typeof BADGE_STYLES };
  actions?: React.ReactNode;
  className?: string;
}

export function PageHeader({
  icon,
  iconGradient = "from-sky-400 to-indigo-600",
  title,
  description,
  badge,
  actions,
  className,
}: PageHeaderProps) {
  return (
    <div className={cn("flex items-start justify-between gap-4 flex-wrap", className)}>
      <div className="flex items-center gap-4 min-w-0">
        {/* Icon badge */}
        <div
          className={`w-11 h-11 rounded-2xl bg-gradient-to-br ${iconGradient} flex items-center justify-center flex-shrink-0 shadow-md shadow-black/10`}
        >
          <span className="text-white [&_svg]:w-5 [&_svg]:h-5">{icon}</span>
        </div>

        {/* Text */}
        <div className="min-w-0">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-xl font-bold tracking-tight text-foreground leading-tight">
              {title}
            </h1>
            {badge && (
              <span className={`text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-full ${BADGE_STYLES[badge.color]}`}>
                {badge.label}
              </span>
            )}
          </div>
          {description && (
            <p className="text-sm text-muted-foreground mt-0.5 leading-snug">{description}</p>
          )}
        </div>
      </div>

      {/* Actions slot */}
      {actions && (
        <div className="flex items-center gap-2 flex-shrink-0">{actions}</div>
      )}
    </div>
  );
}
