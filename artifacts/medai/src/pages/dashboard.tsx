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
  case:         { icon: <Brain className="w-3 h-3" />,  color: "bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400" },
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

// ─── Metric Card ──────────────────────────────────────────────────────────────
function MetricCard({
  title, value, sub, icon, variant = "default",
}: {
  title: string; value: string | number; sub?: string;
  icon: React.ReactNode; variant?: "default" | "danger" | "warning" | "success";
}) {
  const cfg = {
    default: {
      icon: "bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400",
      val:  "text-foreground",
      sub:  "text-muted-foreground",
    },
    danger: {
      icon: "bg-red-50 dark:bg-red-950/60 text-red-600 dark:text-red-400",
      val:  "text-red-600 dark:text-red-400",
      sub:  "text-red-400 dark:text-red-500",
    },
    warning: {
      icon: "bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400",
      val:  "text-amber-600 dark:text-amber-400",
      sub:  "text-amber-400 dark:text-amber-500",
    },
    success: {
      icon: "bg-green-50 dark:bg-green-950/60 text-green-600 dark:text-green-400",
      val:  "text-green-600 dark:text-green-400",
      sub:  "text-green-400 dark:text-green-500",
    },
  }[variant];

  return (
    <Card className="bg-card border-border/60 shadow-sm hover:shadow-md transition-all duration-200 cursor-default rounded-2xl">
      <CardContent className="p-6">
        <div className="flex items-start justify-between gap-2 mb-4">
          <p className="text-sm font-medium text-muted-foreground">{title}</p>
          <div className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 ${cfg.icon}`}>
            <span className="[&_svg]:w-4.5 [&_svg]:h-4.5">{icon}</span>
          </div>
        </div>
        <p className={`text-3xl font-bold tracking-tight leading-none ${cfg.val}`}>{value}</p>
        {sub && <p className={`text-xs font-medium mt-2 ${cfg.sub}`}>{sub}</p>}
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
    if (!data) return "bg-muted hover:bg-muted/70";
    if (data.hasHigh || data.count >= 6) return "bg-red-400 hover:bg-red-500";
    if (data.count >= 3) return "bg-amber-300 hover:bg-amber-400";
    if (data.count >= 1) return "bg-blue-300 hover:bg-blue-400";
    return "bg-muted hover:bg-muted/70";
  };

  const weeks: string[][] = [];
  for (let i = 0; i < 84; i += 7) weeks.push(days.slice(i, i + 7));
  const DOW = ["S", "M", "T", "W", "T", "F", "S"];

  return (
    <Card className="rounded-2xl border-border/60 shadow-sm bg-card">
      <CardHeader className="pb-4 border-b border-border/50">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <MapPin className="w-4 h-4 text-rose-500" />
              <CardTitle className="text-base font-semibold">Disease Outbreak Tracker</CardTitle>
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
            <CardDescription className="text-sm">
              12-week case volume · {totalActiveDays} active days
              {peakCount > 0 && ` · Peak: ${peakCount} cases on ${peakDay}`}
            </CardDescription>
          </div>
          <div className="flex items-center gap-4 text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-muted-foreground/25 inline-block" /> None</span>
            <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-blue-300 inline-block" /> Low</span>
            <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-amber-300 inline-block" /> Moderate</span>
            <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-red-400 inline-block" /> High</span>
          </div>
        </div>
      </CardHeader>
      <CardContent className="pt-5">
        {hasSpike && (
          <div className="mb-4 flex items-center gap-2 text-sm font-medium text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-xl px-4 py-2.5">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            Unusual clustering detected — {spikeDays.length} days with ≥3 cases in the last 12 weeks.
          </div>
        )}
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          <div className="flex flex-col gap-1.5 mr-1 shrink-0 pt-0.5">
            {DOW.map((d, i) => (
              <div key={i} className={`h-3.5 w-3.5 flex items-center text-[10px] text-muted-foreground ${i % 2 === 0 ? "" : "opacity-0"}`}>
                {d}
              </div>
            ))}
          </div>
          {weeks.map((week, wi) => (
            <div key={wi} className="flex flex-col gap-1.5 shrink-0">
              {week.map((day) => {
                const data = countByDay.get(day);
                return (
                  <div
                    key={day}
                    title={`${day}: ${data?.count ?? 0} case${(data?.count ?? 0) !== 1 ? "s" : ""}${data?.hasHigh ? " (HIGH)" : ""}`}
                    className={`w-3.5 h-3.5 rounded-sm cursor-default transition-colors ${getCell(day)}`}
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

// ─── Section header ───────────────────────────────────────────────────────────
function SectionHeader({ title, sub }: { title: string; sub?: string }) {
  return (
    <div className="flex items-baseline gap-3">
      <h2 className="text-base font-semibold text-foreground">{title}</h2>
      {sub && <span className="text-xs text-muted-foreground">{sub}</span>}
    </div>
  );
}

// ─── Main page ────────────────────────────────────────────────────────────────
export default function Dashboard() {
  const { data: stats, isLoading } = useGetMedaiStats();
  const { data: caseRecords = [] }  = useListCaseRecords(undefined);

  const hasCritical = stats && (stats.referralsToday >= 1);
  const hasWarning  = stats && (!hasCritical && stats.highRiskCases >= 1);

  return (
    <div className="p-8 max-w-7xl mx-auto w-full space-y-8">
      {/* ── Header ── */}
      <PageHeader
        icon={<LayoutDashboard />}
        iconGradient="from-blue-500 to-blue-700"
        title="Clinical Dashboard"
        description="Real-time overview of clinical operations and AI-assisted insights."
      />

      {/* ── Alert banner ── */}
      {!isLoading && (hasCritical || hasWarning) && (
        <div className={`flex items-center gap-3 rounded-2xl border px-5 py-3.5 ${
          hasCritical
            ? "border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-400"
            : "border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400"
        }`}>
          <AlertTriangle className="w-4 h-4 flex-shrink-0" />
          <p className="text-sm font-medium flex-1">
            {hasCritical && `${stats!.referralsToday} urgent referral${stats!.referralsToday > 1 ? "s" : ""} require immediate review.`}
            {hasWarning  && `${stats!.highRiskCases} high-risk case${stats!.highRiskCases > 1 ? "s" : ""} on record — review recommended.`}
          </p>
          <Link href="/records" className="text-xs font-semibold underline underline-offset-2 hover:opacity-70 flex-shrink-0">
            View records
          </Link>
        </div>
      )}

      {/* ── AI Insight ── */}
      {!isLoading && stats && (
        <div className="flex items-center gap-4 rounded-2xl bg-blue-600 px-5 py-4 text-white shadow-md shadow-blue-500/15">
          <div className="w-8 h-8 rounded-xl bg-white/20 flex items-center justify-center flex-shrink-0">
            <Brain className="w-4 h-4" />
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-blue-200 mb-0.5">AI Insight</p>
            <p className="text-sm font-medium leading-snug">{stats.aiInsight}</p>
          </div>
        </div>
      )}

      {/* ── Metric cards ── */}
      <div>
        <SectionHeader title="Key Metrics" sub="Live statistics" />
        <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 gap-4">
          {isLoading || !stats ? (
            Array.from({ length: 6 }).map((_, i) => (
              <Card key={i} className="rounded-2xl border-border/60 shadow-sm bg-card">
                <CardContent className="p-6 space-y-3">
                  <Skeleton className="h-4 w-24" />
                  <Skeleton className="h-9 w-16" />
                </CardContent>
              </Card>
            ))
          ) : (
            <>
              <MetricCard title="Patients"    value={stats.totalPatients}           icon={<Users />}       sub="registered" />
              <MetricCard title="Cases"       value={stats.totalCasesAnalyzed}      icon={<Stethoscope />} sub="analysed"   />
              <MetricCard title="Rx Checks"   value={stats.totalPrescriptionChecks} icon={<Pill />}        sub="reviewed"   />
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
                title="AI Confidence" value={`${stats.avgConfidence}%`} icon={<TrendingUp />}
                variant={stats.avgConfidence >= 85 ? "success" : stats.avgConfidence < 70 ? "warning" : "default"}
                sub={stats.avgConfidence >= 85 ? "high accuracy" : stats.avgConfidence < 70 ? "add more detail" : "moderate"}
              />
            </>
          )}
        </div>
      </div>

      {/* ── Outbreak Heatmap ── */}
      <OutbreakHeatmap records={caseRecords.map((r) => ({ createdAt: r.createdAt, severity: r.severity }))} />

      {/* ── Charts ── */}
      <div>
        <SectionHeader title="Analytics" sub="Last 7 days" />
        <div className="mt-4 grid grid-cols-1 lg:grid-cols-3 gap-4">
          <Card className="lg:col-span-2 rounded-2xl border-border/60 shadow-sm bg-card">
            <CardHeader className="pb-3 border-b border-border/40">
              <CardTitle className="text-sm font-semibold">Cases Over Time</CardTitle>
              <CardDescription className="text-xs">Daily case volume</CardDescription>
            </CardHeader>
            <CardContent className="pt-5">
              {isLoading || !stats ? (
                <Skeleton className="h-44 w-full rounded-xl" />
              ) : (
                <ResponsiveContainer width="100%" height={180}>
                  <LineChart data={stats.casesOverTime} margin={{ top: 4, right: 8, left: -22, bottom: 0 }}>
                    <XAxis dataKey="date" tickFormatter={(d: string) => d.slice(5)} tick={{ fontSize: 11, fill: "#94a3b8" }} axisLine={false} tickLine={false} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#94a3b8" }} axisLine={false} tickLine={false} />
                    <Tooltip
                      contentStyle={{ fontSize: 12, borderRadius: 10, border: "1px solid #e2e8f0", boxShadow: "0 4px 16px rgb(0 0 0 / 0.08)" }}
                      formatter={(v: number) => [v, "Cases"]}
                      labelFormatter={(l: string) => `Date: ${l}`}
                    />
                    <Line type="monotone" dataKey="count" stroke="#2563EB" strokeWidth={2.5}
                      dot={{ r: 3.5, fill: "#2563EB", strokeWidth: 0 }}
                      activeDot={{ r: 5.5, fill: "#2563EB" }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>

          <Card className="rounded-2xl border-border/60 shadow-sm bg-card">
            <CardHeader className="pb-3 border-b border-border/40">
              <CardTitle className="text-sm font-semibold">Severity Distribution</CardTitle>
              <CardDescription className="text-xs">Cases by risk level</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col items-center pt-5">
              {isLoading || !stats ? (
                <Skeleton className="h-44 w-full rounded-xl" />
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
                      <Pie data={pieData} cx="50%" cy="50%" innerRadius={48} outerRadius={74} paddingAngle={3} dataKey="value">
                        {pieData.map((_, i) => <Cell key={i} fill={[SEV_COLORS.low, SEV_COLORS.medium, SEV_COLORS.high][i]} />)}
                      </Pie>
                      <Tooltip contentStyle={{ fontSize: 12, borderRadius: 10, border: "1px solid #e2e8f0" }} />
                      <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 11 }} />
                    </PieChart>
                  </ResponsiveContainer>
                );
              })()}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* ── Bar + Activity ── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="rounded-2xl border-border/60 shadow-sm bg-card">
          <CardHeader className="pb-3 border-b border-border/40">
            <CardTitle className="text-sm font-semibold">Drug Risk Categories</CardTitle>
            <CardDescription className="text-xs">Prescription warning breakdown</CardDescription>
          </CardHeader>
          <CardContent className="pt-5">
            {isLoading || !stats ? (
              <Skeleton className="h-44 w-full rounded-xl" />
            ) : stats.riskTypeBreakdown.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-10 text-muted-foreground gap-2">
                <Pill className="w-8 h-8 opacity-20" />
                <p className="text-sm">No prescription warnings yet.</p>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={180}>
                <BarChart data={stats.riskTypeBreakdown} margin={{ top: 4, right: 8, left: -22, bottom: 0 }}>
                  <XAxis dataKey="type" tick={{ fontSize: 11, fill: "#94a3b8" }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#94a3b8" }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={{ fontSize: 12, borderRadius: 10, border: "1px solid #e2e8f0" }} />
                  <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                    {stats.riskTypeBreakdown.map((_, i) => <Cell key={i} fill={BAR_COLORS[i % BAR_COLORS.length]} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-border/60 shadow-sm bg-card">
          <CardHeader className="pb-3 border-b border-border/40 flex flex-row items-center justify-between">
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
                {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-10 w-full rounded-xl" />)}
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
                    <li key={i} className="flex items-center gap-3 py-2.5 border-b border-border/40 last:border-0">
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

      {/* ── Quick actions ── */}
      <div>
        <SectionHeader title="Quick Actions" />
        <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-4">
          <Link href="/analyze">
            <Card className="group bg-blue-600 text-white border-0 hover:bg-blue-700 hover:shadow-xl hover:shadow-blue-500/25 hover:-translate-y-1 transition-all duration-200 cursor-pointer rounded-2xl active:translate-y-0">
              <CardContent className="p-6">
                <div className="flex items-center justify-between mb-3">
                  <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center">
                    <Brain className="w-5 h-5" />
                  </div>
                  <ChevronRight className="w-4 h-4 opacity-50 group-hover:opacity-80 group-hover:translate-x-0.5 transition-all" />
                </div>
                <p className="font-semibold text-base mb-1">AI Case Builder</p>
                <p className="text-white/65 text-sm leading-snug">Generate SOAP notes and triage decisions from patient symptoms.</p>
              </CardContent>
            </Card>
          </Link>
          <Link href="/prescription">
            <Card className="group bg-blue-800 text-white border-0 hover:bg-blue-900 hover:shadow-xl hover:shadow-blue-800/30 hover:-translate-y-1 transition-all duration-200 cursor-pointer rounded-2xl active:translate-y-0">
              <CardContent className="p-6">
                <div className="flex items-center justify-between mb-3">
                  <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center">
                    <Pill className="w-5 h-5" />
                  </div>
                  <ChevronRight className="w-4 h-4 opacity-50 group-hover:opacity-80 group-hover:translate-x-0.5 transition-all" />
                </div>
                <p className="font-semibold text-base mb-1">Prescription Safety</p>
                <p className="text-white/65 text-sm leading-snug">Detect drug interactions, duplicates, and overdose risks instantly.</p>
              </CardContent>
            </Card>
          </Link>
          <Link href="/patients">
            <Card className="group bg-slate-700 dark:bg-slate-600 text-white border-0 hover:bg-slate-800 dark:hover:bg-slate-700 hover:shadow-xl hover:shadow-slate-500/20 hover:-translate-y-1 transition-all duration-200 cursor-pointer rounded-2xl active:translate-y-0">
              <CardContent className="p-6">
                <div className="flex items-center justify-between mb-3">
                  <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center">
                    <Users className="w-5 h-5" />
                  </div>
                  <ChevronRight className="w-4 h-4 opacity-50 group-hover:opacity-80 group-hover:translate-x-0.5 transition-all" />
                </div>
                <p className="font-semibold text-base mb-1">Patient Registry</p>
                <p className="text-white/65 text-sm leading-snug">Manage profiles, emergency cards, and full case history.</p>
              </CardContent>
            </Card>
          </Link>
        </div>
      </div>
    </div>
  );
}
