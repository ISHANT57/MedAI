import { useGetMedaiStats, useListCaseRecords } from "@workspace/api-client-react";
import { Link } from "wouter";
import {
  Activity, Users, Pill, AlertTriangle, LayoutDashboard,
  TrendingUp, ShieldAlert, Zap, Clock, Brain, ChevronRight,
  MapPin, Stethoscope,
} from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  LineChart, Line, PieChart, Pie, Cell, BarChart, Bar,
  XAxis, YAxis, Tooltip, ResponsiveContainer, Legend,
} from "recharts";

const SEV_COLORS = { low: "#16A34A", medium: "#F59E0B", high: "#DC2626" };
const BAR_COLORS = ["#2563EB", "#F59E0B", "#DC2626", "#7C3AED", "#0891B2"];

const ACTIVITY_META: Record<string, { icon: React.ReactNode; color: string }> = {
  case:         { icon: <Brain className="w-3 h-3" />,  color: "bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400"    },
  prescription: { icon: <Pill className="w-3 h-3" />,   color: "bg-green-100 dark:bg-green-950/60 text-green-700 dark:text-green-400" },
  patient:      { icon: <Users className="w-3 h-3" />,  color: "bg-violet-100 dark:bg-violet-950/60 text-violet-700 dark:text-violet-400" },
};

function timeAgo(iso: string) {
  const secs = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (secs < 60)    return "just now";
  if (secs < 3600)  return `${Math.floor(secs / 60)}m ago`;
  if (secs < 86400) return `${Math.floor(secs / 3600)}h ago`;
  return `${Math.floor(secs / 86400)}d ago`;
}

// ─── Clinical Metric Card ─────────────────────────────────────────────────────
function MetricCard({
  title, value, sub, icon, variant = "default",
}: {
  title: string; value: string | number; sub?: string;
  icon: React.ReactNode; variant?: "default" | "danger" | "warning" | "success";
}) {
  const cfg = {
    default: {
      wrap:  "bg-card border-border hover:border-blue-300 dark:hover:border-blue-700",
      icon:  "bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400",
      val:   "text-foreground",
      sub:   "text-muted-foreground",
      bar:   "bg-blue-500",
    },
    danger: {
      wrap:  "bg-card border-red-200 dark:border-red-900 hover:border-red-300 dark:hover:border-red-700",
      icon:  "bg-red-50 dark:bg-red-950/60 text-red-600 dark:text-red-400",
      val:   "text-red-700 dark:text-red-400",
      sub:   "text-red-500 dark:text-red-500",
      bar:   "bg-red-500",
    },
    warning: {
      wrap:  "bg-card border-amber-200 dark:border-amber-900 hover:border-amber-300 dark:hover:border-amber-700",
      icon:  "bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400",
      val:   "text-amber-700 dark:text-amber-400",
      sub:   "text-amber-500 dark:text-amber-500",
      bar:   "bg-amber-400",
    },
    success: {
      wrap:  "bg-card border-green-200 dark:border-green-900 hover:border-green-300 dark:hover:border-green-700",
      icon:  "bg-green-50 dark:bg-green-950/60 text-green-600 dark:text-green-400",
      val:   "text-green-700 dark:text-green-400",
      sub:   "text-green-500 dark:text-green-500",
      bar:   "bg-green-500",
    },
  }[variant];

  return (
    <Card className={`border rounded-xl shadow-sm hover:shadow-md transition-all duration-200 cursor-default ${cfg.wrap}`}>
      <CardContent className="p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex-1 min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-1">{title}</p>
            <p className={`text-2xl font-bold tracking-tight leading-none ${cfg.val}`}>{value}</p>
            {sub && <p className={`text-[11px] mt-1.5 font-medium ${cfg.sub}`}>{sub}</p>}
          </div>
          <div className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 ${cfg.icon}`}>
            <span className="[&_svg]:w-4 [&_svg]:h-4">{icon}</span>
          </div>
        </div>
        <div className="mt-3 h-0.5 rounded-full bg-muted overflow-hidden">
          <div className={`h-full w-1/3 rounded-full ${cfg.bar} opacity-50`} />
        </div>
      </CardContent>
    </Card>
  );
}

// ─── Outbreak Heatmap ─────────────────────────────────────────────────────────
function OutbreakHeatmap({ records }: { records: Array<{ createdAt: string; severity: string }> }) {
  const today = new Date();
  const days = Array.from({ length: 84 }, (_, i) => {
    const d = new Date(today);
    d.setDate(d.getDate() - (83 - i));
    return d.toISOString().slice(0, 10);
  });

  const countByDay = new Map<string, { count: number; hasHigh: boolean }>();
  for (const rec of records) {
    const day = new Date(rec.createdAt).toISOString().slice(0, 10);
    const prev = countByDay.get(day) ?? { count: 0, hasHigh: false };
    countByDay.set(day, { count: prev.count + 1, hasHigh: prev.hasHigh || rec.severity === "high" });
  }

  const spikeDays = days.filter((d) => (countByDay.get(d)?.count ?? 0) >= 3);
  const hasSpike  = spikeDays.length >= 2;
  const totalActiveDays = days.filter((d) => (countByDay.get(d)?.count ?? 0) > 0).length;
  const peakDay = days.reduce((best, d) =>
    (countByDay.get(d)?.count ?? 0) > (countByDay.get(best)?.count ?? 0) ? d : best, days[0]);
  const peakCount = countByDay.get(peakDay)?.count ?? 0;

  const getCell = (day: string) => {
    const data = countByDay.get(day);
    if (!data) return "bg-muted hover:bg-muted/80";
    if (data.hasHigh || data.count >= 6) return "bg-red-400 hover:bg-red-500";
    if (data.count >= 3)  return "bg-amber-300 hover:bg-amber-400";
    if (data.count >= 1)  return "bg-blue-300 hover:bg-blue-400";
    return "bg-muted hover:bg-muted/80";
  };

  const weeks: string[][] = [];
  for (let i = 0; i < 84; i += 7) weeks.push(days.slice(i, i + 7));
  const DOW = ["S", "M", "T", "W", "T", "F", "S"];

  return (
    <Card className="rounded-xl border border-border shadow-sm bg-card">
      <CardHeader className="pb-3 border-b border-border/60">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <div className="flex items-center gap-2 mb-0.5">
              <MapPin className="w-3.5 h-3.5 text-rose-500" />
              <CardTitle className="text-sm font-semibold">Disease Outbreak Tracker</CardTitle>
              {hasSpike && (
                <span className="text-[10px] font-semibold bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-800 px-2 py-0.5 rounded-full flex items-center gap-1">
                  <span className="relative flex h-1.5 w-1.5">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-amber-500" />
                  </span>
                  Clustering detected
                </span>
              )}
            </div>
            <CardDescription className="text-xs text-muted-foreground">
              12-week case volume · {totalActiveDays} active days
              {peakCount > 0 && ` · Peak: ${peakCount} cases on ${peakDay}`}
            </CardDescription>
          </div>
          <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
            <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-muted-foreground/30 inline-block" /> None</span>
            <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-blue-300 inline-block" /> Low</span>
            <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-amber-300 inline-block" /> Moderate</span>
            <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-red-400 inline-block" /> High</span>
          </div>
        </div>
      </CardHeader>
      <CardContent className="pt-4">
        {hasSpike && (
          <div className="mb-3 flex items-center gap-2 text-xs font-medium text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-lg px-3 py-2">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            Unusual clustering detected — {spikeDays.length} days with ≥3 cases in the last 12 weeks.
          </div>
        )}
        <div className="flex gap-1 overflow-x-auto pb-1">
          <div className="flex flex-col gap-1 mr-1 shrink-0 pt-0.5">
            {DOW.map((d, i) => (
              <div key={i} className={`h-3 w-3 flex items-center text-[9px] text-muted-foreground ${i % 2 === 0 ? "" : "opacity-0"}`}>
                {d}
              </div>
            ))}
          </div>
          {weeks.map((week, wi) => (
            <div key={wi} className="flex flex-col gap-1 shrink-0">
              {week.map((day) => {
                const data = countByDay.get(day);
                return (
                  <div
                    key={day}
                    title={`${day}: ${data?.count ?? 0} case${(data?.count ?? 0) !== 1 ? "s" : ""}${data?.hasHigh ? " (HIGH)" : ""}`}
                    className={`w-3 h-3 rounded-sm cursor-default transition-colors ${getCell(day)}`}
                  />
                );
              })}
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

// ─── Main page ────────────────────────────────────────────────────────────────
export default function Dashboard() {
  const { data: stats, isLoading } = useGetMedaiStats();
  const { data: caseRecords = [] }  = useListCaseRecords(undefined);

  const hasCritical = stats && (stats.referralsToday >= 1);
  const hasWarning  = stats && (!hasCritical && stats.highRiskCases >= 1);

  return (
    <div className="p-6 max-w-7xl mx-auto w-full space-y-5">
      <PageHeader
        icon={<LayoutDashboard />}
        iconGradient="from-blue-500 to-blue-700"
        title="Clinical Dashboard"
        description="Real-time overview of clinical operations and AI-assisted insights."
      />

      {/* ── Alert banner ── */}
      {!isLoading && (hasCritical || hasWarning) && (
        <div className={`flex items-center gap-3 rounded-xl border px-4 py-3 ${
          hasCritical
            ? "border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-400"
            : "border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400"
        }`}>
          <AlertTriangle className="w-4 h-4 flex-shrink-0" />
          <p className="text-sm font-medium">
            {hasCritical && `${stats!.referralsToday} urgent referral${stats!.referralsToday > 1 ? "s" : ""} require immediate review.`}
            {hasWarning  && `${stats!.highRiskCases} high-risk case${stats!.highRiskCases > 1 ? "s" : ""} on record — review recommended.`}
          </p>
          <Link href="/records" className="ml-auto text-xs font-semibold underline underline-offset-2 hover:opacity-70 flex-shrink-0">
            View records
          </Link>
        </div>
      )}

      {/* ── AI Insight ── */}
      {!isLoading && stats && (
        <div className="flex items-start gap-4 rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50/80 dark:bg-blue-950/40 px-4 py-3">
          <div className="w-7 h-7 rounded-lg bg-blue-600 flex items-center justify-center flex-shrink-0">
            <Zap className="w-3.5 h-3.5 text-white" />
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-blue-500 dark:text-blue-400 mb-0.5">AI Insight</p>
            <p className="text-sm font-medium text-blue-900 dark:text-blue-100">{stats.aiInsight}</p>
          </div>
        </div>
      )}

      {/* ── Metric cards ── */}
      {isLoading || !stats ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Card key={i} className="rounded-xl border bg-card">
              <CardContent className="p-4 space-y-2">
                <Skeleton className="h-3 w-20" />
                <Skeleton className="h-7 w-14" />
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <MetricCard title="Patients"    value={stats.totalPatients}            icon={<Users />}       sub="registered" />
          <MetricCard title="Cases"       value={stats.totalCasesAnalyzed}       icon={<Stethoscope />} sub="analysed"   />
          <MetricCard title="Rx Checks"   value={stats.totalPrescriptionChecks}  icon={<Pill />}        sub="reviewed"   />
          <MetricCard
            title="High Risk" value={stats.highRiskCases} icon={<AlertTriangle />}
            variant={stats.highRiskCases > 0 ? "danger" : "default"}
            sub={stats.highRiskCases > 0 ? "needs review" : "none flagged"}
          />
          <MetricCard
            title="Rx Warnings" value={stats.warningsIssued} icon={<ShieldAlert />}
            variant={stats.warningsIssued > 0 ? "warning" : "default"}
            sub={stats.warningsIssued > 0 ? "drug issues" : "all clear"}
          />
          <MetricCard
            title="Confidence" value={`${stats.avgConfidence}%`} icon={<TrendingUp />}
            variant={stats.avgConfidence >= 85 ? "success" : stats.avgConfidence < 70 ? "warning" : "default"}
            sub={stats.avgConfidence >= 85 ? "high accuracy" : stats.avgConfidence < 70 ? "add more detail" : "moderate"}
          />
        </div>
      )}

      {/* ── Outbreak Heatmap ── */}
      <OutbreakHeatmap records={caseRecords.map((r) => ({ createdAt: r.createdAt, severity: r.severity }))} />

      {/* ── Charts row ── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="lg:col-span-2 rounded-xl border bg-card shadow-sm hover:shadow-md transition-shadow">
          <CardHeader className="pb-2 border-b border-border/50">
            <CardTitle className="text-sm font-semibold">Cases Over Time</CardTitle>
            <CardDescription className="text-xs">Last 7 days — daily case volume</CardDescription>
          </CardHeader>
          <CardContent className="pt-4">
            {isLoading || !stats ? (
              <Skeleton className="h-44 w-full rounded-lg" />
            ) : (
              <ResponsiveContainer width="100%" height={180}>
                <LineChart data={stats.casesOverTime} margin={{ top: 4, right: 8, left: -22, bottom: 0 }}>
                  <XAxis dataKey="date" tickFormatter={(d: string) => d.slice(5)} tick={{ fontSize: 10, fill: "#94a3b8" }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: "#94a3b8" }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{ fontSize: 12, borderRadius: 8, border: "1px solid #e2e8f0", boxShadow: "0 4px 12px rgb(0 0 0 / 0.08)" }}
                    formatter={(v: number) => [v, "Cases"]}
                    labelFormatter={(l: string) => `Date: ${l}`}
                  />
                  <Line type="monotone" dataKey="count" stroke="#2563EB" strokeWidth={2}
                    dot={{ r: 3, fill: "#2563EB", strokeWidth: 0 }}
                    activeDot={{ r: 5, fill: "#2563EB" }}
                  />
                </LineChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card className="rounded-xl border bg-card shadow-sm hover:shadow-md transition-shadow">
          <CardHeader className="pb-2 border-b border-border/50">
            <CardTitle className="text-sm font-semibold">Severity Distribution</CardTitle>
            <CardDescription className="text-xs">Cases by risk level</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col items-center pt-4">
            {isLoading || !stats ? (
              <Skeleton className="h-44 w-full rounded-lg" />
            ) : (() => {
              const pieData = [
                { name: "Low",    value: stats.severityDistribution.low    },
                { name: "Medium", value: stats.severityDistribution.medium },
                { name: "High",   value: stats.severityDistribution.high   },
              ].filter(d => d.value > 0);
              return pieData.length === 0 ? (
                <p className="text-muted-foreground text-sm py-12 text-center">No data yet</p>
              ) : (
                <ResponsiveContainer width="100%" height={180}>
                  <PieChart>
                    <Pie data={pieData} cx="50%" cy="50%" innerRadius={45} outerRadius={72} paddingAngle={3} dataKey="value">
                      {pieData.map((_, i) => <Cell key={i} fill={[SEV_COLORS.low, SEV_COLORS.medium, SEV_COLORS.high][i]} />)}
                    </Pie>
                    <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8, border: "1px solid #e2e8f0" }} />
                    <Legend iconType="circle" iconSize={7} wrapperStyle={{ fontSize: 11 }} />
                  </PieChart>
                </ResponsiveContainer>
              );
            })()}
          </CardContent>
        </Card>
      </div>

      {/* ── Bar + Activity ── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="rounded-xl border bg-card shadow-sm hover:shadow-md transition-shadow">
          <CardHeader className="pb-2 border-b border-border/50">
            <CardTitle className="text-sm font-semibold">Drug Risk Categories</CardTitle>
            <CardDescription className="text-xs">Prescription warning breakdown</CardDescription>
          </CardHeader>
          <CardContent className="pt-4">
            {isLoading || !stats ? (
              <Skeleton className="h-44 w-full rounded-lg" />
            ) : stats.riskTypeBreakdown.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-10 text-muted-foreground gap-2">
                <Pill className="w-8 h-8 opacity-20" />
                <p className="text-sm">No prescription warnings yet.</p>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={180}>
                <BarChart data={stats.riskTypeBreakdown} margin={{ top: 4, right: 8, left: -22, bottom: 0 }}>
                  <XAxis dataKey="type" tick={{ fontSize: 10, fill: "#94a3b8" }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: "#94a3b8" }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8, border: "1px solid #e2e8f0" }} />
                  <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                    {stats.riskTypeBreakdown.map((_, i) => <Cell key={i} fill={BAR_COLORS[i % BAR_COLORS.length]} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card className="rounded-xl border bg-card shadow-sm hover:shadow-md transition-shadow">
          <CardHeader className="pb-2 border-b border-border/50 flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-sm font-semibold">Recent Activity</CardTitle>
              <CardDescription className="text-xs">Latest clinical events</CardDescription>
            </div>
            <div className="p-1.5 rounded-lg bg-muted">
              <Clock className="w-3.5 h-3.5 text-muted-foreground" />
            </div>
          </CardHeader>
          <CardContent className="pt-3">
            {isLoading || !stats ? (
              <div className="space-y-2">
                {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-9 w-full rounded-lg" />)}
              </div>
            ) : stats.recentActivity.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-8 text-muted-foreground gap-2">
                <Activity className="w-8 h-8 opacity-20" />
                <p className="text-sm">No activity yet.</p>
              </div>
            ) : (
              <ul className="space-y-0.5">
                {stats.recentActivity.map((item, i) => {
                  const meta = ACTIVITY_META[item.kind] ?? ACTIVITY_META.case;
                  return (
                    <li key={i} className="flex items-center gap-3 py-2 border-b border-border/40 last:border-0">
                      <span className={`rounded-lg p-1.5 flex-shrink-0 [&_svg]:w-3 [&_svg]:h-3 ${meta.color}`}>{meta.icon}</span>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-medium text-foreground line-clamp-1">{item.description}</p>
                        <p className="text-[11px] text-muted-foreground">{timeAgo(item.createdAt)}</p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      {/* ── Quick action cards ── */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <Link href="/analyze">
          <Card className="group bg-blue-600 text-white border-0 hover:bg-blue-700 hover:shadow-lg hover:shadow-blue-500/20 hover:-translate-y-0.5 transition-all duration-200 cursor-pointer rounded-xl active:translate-y-0">
            <CardHeader className="pb-4">
              <div className="flex items-center justify-between mb-1">
                <div className="w-8 h-8 rounded-lg bg-white/15 flex items-center justify-center">
                  <Brain className="w-4 h-4" />
                </div>
                <ChevronRight className="w-4 h-4 opacity-50 group-hover:opacity-80 group-hover:translate-x-0.5 transition-all" />
              </div>
              <CardTitle className="text-sm font-semibold mt-1">AI Case Builder</CardTitle>
              <CardDescription className="text-white/65 text-xs leading-snug">Generate SOAP notes and triage decisions from patient symptoms.</CardDescription>
            </CardHeader>
          </Card>
        </Link>
        <Link href="/prescription">
          <Card className="group bg-blue-800 text-white border-0 hover:bg-blue-900 hover:shadow-lg hover:shadow-blue-800/30 hover:-translate-y-0.5 transition-all duration-200 cursor-pointer rounded-xl active:translate-y-0">
            <CardHeader className="pb-4">
              <div className="flex items-center justify-between mb-1">
                <div className="w-8 h-8 rounded-lg bg-white/15 flex items-center justify-center">
                  <Pill className="w-4 h-4" />
                </div>
                <ChevronRight className="w-4 h-4 opacity-50 group-hover:opacity-80 group-hover:translate-x-0.5 transition-all" />
              </div>
              <CardTitle className="text-sm font-semibold mt-1">Prescription Safety</CardTitle>
              <CardDescription className="text-white/65 text-xs leading-snug">Detect drug interactions, duplicates, and overdose risks instantly.</CardDescription>
            </CardHeader>
          </Card>
        </Link>
        <Link href="/patients">
          <Card className="group bg-slate-700 dark:bg-slate-600 text-white border-0 hover:bg-slate-800 dark:hover:bg-slate-700 hover:shadow-lg hover:shadow-slate-500/20 hover:-translate-y-0.5 transition-all duration-200 cursor-pointer rounded-xl active:translate-y-0">
            <CardHeader className="pb-4">
              <div className="flex items-center justify-between mb-1">
                <div className="w-8 h-8 rounded-lg bg-white/15 flex items-center justify-center">
                  <Users className="w-4 h-4" />
                </div>
                <ChevronRight className="w-4 h-4 opacity-50 group-hover:opacity-80 group-hover:translate-x-0.5 transition-all" />
              </div>
              <CardTitle className="text-sm font-semibold mt-1">Patient Registry</CardTitle>
              <CardDescription className="text-white/65 text-xs leading-snug">Manage profiles, emergency cards, and full case history.</CardDescription>
            </CardHeader>
          </Card>
        </Link>
      </div>
    </div>
  );
}
