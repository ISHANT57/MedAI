import { useGetMedaiStats, useListCaseRecords } from "@workspace/api-client-react";
import { Link } from "wouter";
import {
  Activity, Users, Pill, AlertTriangle, LayoutDashboard,
  TrendingUp, ShieldAlert, Zap, Clock, Brain, ChevronRight, MapPin,
} from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import {
  LineChart, Line, PieChart, Pie, Cell, BarChart, Bar,
  XAxis, YAxis, Tooltip, ResponsiveContainer, Legend,
} from "recharts";

const SEV_COLORS = { low: "#22c55e", medium: "#f59e0b", high: "#ef4444" };
const RISK_COLORS = ["#6366f1", "#f59e0b", "#ef4444", "#8b5cf6", "#14b8a6"];

const ACTIVITY_META: Record<string, { icon: React.ReactNode; color: string }> = {
  case:         { icon: <Brain className="w-3.5 h-3.5" />,  color: "bg-indigo-100 text-indigo-700"   },
  prescription: { icon: <Pill className="w-3.5 h-3.5" />,   color: "bg-emerald-100 text-emerald-700" },
  patient:      { icon: <Users className="w-3.5 h-3.5" />,  color: "bg-sky-100 text-sky-700"         },
};

function timeAgo(iso: string) {
  const secs = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (secs < 60)    return "just now";
  if (secs < 3600)  return `${Math.floor(secs / 60)}m ago`;
  if (secs < 86400) return `${Math.floor(secs / 3600)}h ago`;
  return `${Math.floor(secs / 86400)}d ago`;
}

function StatCard({
  title, value, sub, icon, highlight,
}: {
  title: string; value: string | number; sub?: string;
  icon: React.ReactNode; highlight?: "red" | "amber" | "green";
}) {
  const border = highlight === "red"   ? "border-red-200 bg-gradient-to-br from-red-50 to-rose-50"
               : highlight === "amber" ? "border-amber-200 bg-gradient-to-br from-amber-50 to-yellow-50"
               : highlight === "green" ? "border-green-200 bg-gradient-to-br from-green-50 to-emerald-50"
               : "border-border bg-card";
  const textVal  = highlight === "red" ? "text-red-700" : highlight === "amber" ? "text-amber-700" : highlight === "green" ? "text-green-700" : "text-foreground";
  const textMeta = highlight === "red" ? "text-red-600" : highlight === "amber" ? "text-amber-600" : highlight === "green" ? "text-green-600" : "text-muted-foreground";
  return (
    <Card className={`border rounded-2xl shadow-sm hover:shadow-lg hover:scale-[1.03] transition-all duration-300 cursor-default ${border}`}>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-1 pt-4 px-4">
        <CardTitle className={`text-xs font-semibold uppercase tracking-wider ${textMeta}`}>{title}</CardTitle>
        <span className={`p-1.5 rounded-lg ${highlight === "red" ? "bg-red-100 text-red-600" : highlight === "amber" ? "bg-amber-100 text-amber-600" : highlight === "green" ? "bg-green-100 text-green-600" : "bg-muted text-muted-foreground"}`}>
          {icon}
        </span>
      </CardHeader>
      <CardContent className="pb-4 px-4">
        <div className={`text-3xl font-bold tracking-tight ${textVal}`}>{value}</div>
        {sub && <p className={`text-xs mt-1 font-medium ${textMeta}`}>{sub}</p>}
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
  const peakDay   = days.reduce((best, d) =>
    (countByDay.get(d)?.count ?? 0) > (countByDay.get(best)?.count ?? 0) ? d : best, days[0]);
  const peakCount = countByDay.get(peakDay)?.count ?? 0;

  const getCell = (day: string) => {
    const data = countByDay.get(day);
    if (!data) return { bg: "bg-muted/30 hover:bg-muted/60", ring: "" };
    if (data.hasHigh || data.count >= 6) return { bg: "bg-red-500 hover:bg-red-600", ring: "ring-1 ring-red-400" };
    if (data.count >= 3) return { bg: "bg-amber-400 hover:bg-amber-500", ring: "ring-1 ring-amber-300" };
    if (data.count >= 1) return { bg: "bg-emerald-400 hover:bg-emerald-500", ring: "ring-1 ring-emerald-300" };
    return { bg: "bg-muted/30 hover:bg-muted/60", ring: "" };
  };

  const weeks: string[][] = [];
  for (let i = 0; i < 84; i += 7) weeks.push(days.slice(i, i + 7));

  const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const firstDay = new Date(days[0]).getDay();

  return (
    <Card className="rounded-2xl shadow-sm hover:shadow-md transition-shadow">
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <div className="flex items-center gap-2">
              <MapPin className="w-4 h-4 text-rose-500" />
              <CardTitle className="text-sm font-semibold">Disease Outbreak Tracker</CardTitle>
              {hasSpike && (
                <span className="text-[10px] font-bold bg-red-100 text-red-700 border border-red-300 px-2 py-0.5 rounded-full flex items-center gap-1">
                  <span className="relative flex h-1.5 w-1.5">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-red-500" />
                  </span>
                  Clustering detected
                </span>
              )}
            </div>
            <CardDescription className="text-xs mt-0.5">
              Case volume heatmap — last 12 weeks · {totalActiveDays} active days
              {peakCount > 0 && ` · Peak: ${peakCount} cases on ${peakDay}`}
            </CardDescription>
          </div>
          <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
            <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-sm bg-muted/40 inline-block" /> None</span>
            <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-sm bg-emerald-400 inline-block" /> Low</span>
            <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-sm bg-amber-400 inline-block" /> Moderate</span>
            <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-sm bg-red-500 inline-block" /> High / Severe</span>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {hasSpike && (
          <div className="mb-3 flex items-center gap-2 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            Unusual clustering detected — {spikeDays.length} days with ≥3 cases in the last 12 weeks. Consider outbreak investigation.
          </div>
        )}

        <div className="flex gap-1 overflow-x-auto pb-1">
          {/* Day labels */}
          <div className="flex flex-col gap-1 mr-1 shrink-0">
            {DOW.map((d, i) => (
              <div key={d} className={`h-3.5 w-6 flex items-center text-[10px] text-muted-foreground ${(firstDay + i) % 2 === 0 ? "" : "opacity-0"}`}>
                {d[0]}
              </div>
            ))}
          </div>
          {weeks.map((week, wi) => (
            <div key={wi} className="flex flex-col gap-1 shrink-0">
              {week.map((day) => {
                const data = countByDay.get(day);
                const cell = getCell(day);
                return (
                  <div
                    key={day}
                    title={`${day}: ${data?.count ?? 0} case${data?.count === 1 ? "" : "s"}${data?.hasHigh ? " (HIGH severity)" : ""}`}
                    className={`w-3.5 h-3.5 rounded-sm cursor-default transition-all ${cell.bg} ${cell.ring}`}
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
  const hasAlerts = stats && (stats.referralsToday >= 1 || stats.highRiskCases >= 1);

  return (
    <div className="p-6 max-w-7xl mx-auto w-full space-y-6">
      <PageHeader
        icon={<LayoutDashboard />}
        iconGradient="from-indigo-400 to-indigo-600"
        title="Command Center"
        description="Clinical operations overview — real-time intelligence."
        actions={
          <div className="flex gap-2 flex-wrap">
            <Link href="/analyze">
              <Button size="sm" className="gap-1.5 rounded-xl shadow-sm active:scale-95">
                <Brain className="w-3.5 h-3.5" /> Analyze Case
              </Button>
            </Link>
            <Link href="/prescription">
              <Button size="sm" variant="outline" className="gap-1.5 rounded-xl active:scale-95">
                <Pill className="w-3.5 h-3.5" /> Check Prescription
              </Button>
            </Link>
            <Link href="/patients">
              <Button size="sm" variant="outline" className="gap-1.5 rounded-xl active:scale-95">
                <Users className="w-3.5 h-3.5" /> Add Patient
              </Button>
            </Link>
          </div>
        }
      />

      {/* Alerts banner */}
      {!isLoading && hasAlerts && (
        <div className="flex items-center gap-3 rounded-2xl border border-red-300 bg-gradient-to-r from-red-500 to-rose-600 px-5 py-3 text-white shadow-lg animate-in fade-in">
          <span className="relative flex h-3 w-3 flex-shrink-0">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-60" />
            <span className="relative inline-flex rounded-full h-3 w-3 bg-white" />
          </span>
          <p className="text-sm font-semibold">
            {stats.referralsToday >= 1 && `🚨 ${stats.referralsToday} urgent referral${stats.referralsToday > 1 ? "s" : ""} today.`}
            {stats.highRiskCases >= 1 && ` ⚠️ ${stats.highRiskCases} high-risk case${stats.highRiskCases > 1 ? "s" : ""} on record.`}
            {" "}Review immediately.
          </p>
        </div>
      )}

      {/* AI Insight */}
      {!isLoading && stats && (
        <div className="flex items-start gap-4 rounded-2xl border border-indigo-200 bg-gradient-to-r from-indigo-50 to-blue-50 px-5 py-4 shadow-sm">
          <div className="w-8 h-8 rounded-xl bg-indigo-600 flex items-center justify-center flex-shrink-0 shadow">
            <Zap className="w-4 h-4 text-white" />
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-indigo-400 mb-0.5">AI Insight</p>
            <p className="text-sm font-semibold text-indigo-900">{stats.aiInsight}</p>
          </div>
        </div>
      )}

      {/* Stats */}
      {isLoading || !stats ? (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <Card key={i} className="rounded-2xl">
              <CardHeader className="pb-2"><Skeleton className="h-3 w-20" /></CardHeader>
              <CardContent><Skeleton className="h-8 w-14" /></CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
          <StatCard title="Patients"      value={stats.totalPatients}           icon={<Users className="w-4 h-4" />} />
          <StatCard title="Cases"         value={stats.totalCasesAnalyzed}      icon={<Activity className="w-4 h-4" />} />
          <StatCard title="Prescriptions" value={stats.totalPrescriptionChecks}  icon={<Pill className="w-4 h-4" />} />
          <StatCard title="High Risk"     value={stats.highRiskCases}            icon={<AlertTriangle className="w-4 h-4" />} highlight={stats.highRiskCases > 0 ? "red" : undefined} />
          <StatCard title="Drug Warnings" value={stats.warningsIssued}           icon={<ShieldAlert className="w-4 h-4" />}  highlight={stats.warningsIssued > 0 ? "amber" : undefined} />
          <StatCard
            title="Avg Confidence"
            value={`${stats.avgConfidence}%`}
            icon={<TrendingUp className="w-4 h-4" />}
            highlight={stats.avgConfidence >= 85 ? "green" : stats.avgConfidence < 70 ? "amber" : undefined}
            sub={stats.avgConfidence >= 85 ? "High accuracy" : stats.avgConfidence < 70 ? "Low — add detail" : "Moderate"}
          />
        </div>
      )}

      {/* ── Outbreak Heatmap ─────────────────────────────────────────────── */}
      <OutbreakHeatmap records={caseRecords.map((r) => ({ createdAt: r.createdAt, severity: r.severity }))} />

      {/* Charts row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <Card className="lg:col-span-2 rounded-2xl shadow-sm hover:shadow-md transition-shadow">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Cases Over Time (Last 7 Days)</CardTitle>
          </CardHeader>
          <CardContent>
            {isLoading || !stats ? (
              <Skeleton className="h-48 w-full rounded-xl" />
            ) : (
              <ResponsiveContainer width="100%" height={200}>
                <LineChart data={stats.casesOverTime} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
                  <XAxis dataKey="date" tickFormatter={(d: string) => d.slice(5)} tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(v: number) => [v, "Cases"]} labelFormatter={(l: string) => `Date: ${l}`} />
                  <Line type="monotone" dataKey="count" stroke="#6366f1" strokeWidth={2.5} dot={{ r: 3, fill: "#6366f1" }} activeDot={{ r: 5 }} />
                </LineChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card className="rounded-2xl shadow-sm hover:shadow-md transition-shadow">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Severity Distribution</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col items-center">
            {isLoading || !stats ? (
              <Skeleton className="h-48 w-full rounded-xl" />
            ) : (() => {
              const pieData = [
                { name: "Low",    value: stats.severityDistribution.low    },
                { name: "Medium", value: stats.severityDistribution.medium  },
                { name: "High",   value: stats.severityDistribution.high    },
              ].filter(d => d.value > 0);
              return pieData.length === 0 ? (
                <p className="text-muted-foreground text-sm py-12 text-center">No data yet</p>
              ) : (
                <ResponsiveContainer width="100%" height={200}>
                  <PieChart>
                    <Pie data={pieData} cx="50%" cy="50%" innerRadius={50} outerRadius={80} paddingAngle={4} dataKey="value">
                      {pieData.map((_, i) => <Cell key={i} fill={[SEV_COLORS.low, SEV_COLORS.medium, SEV_COLORS.high][i]} />)}
                    </Pie>
                    <Tooltip />
                    <Legend iconType="circle" iconSize={8} />
                  </PieChart>
                </ResponsiveContainer>
              );
            })()}
          </CardContent>
        </Card>
      </div>

      {/* Bar + Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card className="rounded-2xl shadow-sm hover:shadow-md transition-shadow">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Drug Risk Types</CardTitle>
            <CardDescription className="text-xs">Breakdown of prescription warning categories</CardDescription>
          </CardHeader>
          <CardContent>
            {isLoading || !stats ? (
              <Skeleton className="h-48 w-full rounded-xl" />
            ) : stats.riskTypeBreakdown.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-muted-foreground gap-2">
                <Pill className="w-8 h-8 opacity-20" />
                <p className="text-sm">No prescription warnings recorded yet.</p>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={200}>
                <BarChart data={stats.riskTypeBreakdown} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
                  <XAxis dataKey="type" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                    {stats.riskTypeBreakdown.map((_, i) => <Cell key={i} fill={RISK_COLORS[i % RISK_COLORS.length]} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card className="rounded-2xl shadow-sm hover:shadow-md transition-shadow">
          <CardHeader className="pb-2 flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-sm font-semibold">Recent Activity</CardTitle>
              <CardDescription className="text-xs">Latest clinical events</CardDescription>
            </div>
            <div className="p-1.5 rounded-lg bg-muted">
              <Clock className="w-3.5 h-3.5 text-muted-foreground" />
            </div>
          </CardHeader>
          <CardContent>
            {isLoading || !stats ? (
              <div className="space-y-3">
                {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-10 w-full rounded-xl" />)}
              </div>
            ) : stats.recentActivity.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-8 text-muted-foreground gap-2">
                <Activity className="w-8 h-8 opacity-20" />
                <p className="text-sm">No activity yet.</p>
              </div>
            ) : (
              <ul className="space-y-1">
                {stats.recentActivity.map((item, i) => {
                  const meta = ACTIVITY_META[item.kind] ?? ACTIVITY_META.case;
                  return (
                    <li key={i} className="flex items-center gap-3 py-2 border-b last:border-0 group">
                      <span className={`rounded-xl p-1.5 flex-shrink-0 transition-transform group-hover:scale-110 ${meta.color}`}>{meta.icon}</span>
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

      {/* Quick action cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Link href="/analyze">
          <Card className="bg-gradient-to-br from-indigo-600 to-indigo-800 text-white hover:from-indigo-500 hover:to-indigo-700 hover:shadow-xl hover:scale-[1.02] transition-all duration-300 cursor-pointer rounded-2xl shadow-md active:scale-[0.98]">
            <CardHeader>
              <div className="flex items-center justify-between">
                <Brain className="w-7 h-7 opacity-90" />
                <ChevronRight className="w-5 h-5 opacity-60" />
              </div>
              <CardTitle className="text-base mt-2">AI Case Builder</CardTitle>
              <CardDescription className="text-white/70 text-xs">Generate SOAP notes and triage decisions from symptoms.</CardDescription>
            </CardHeader>
          </Card>
        </Link>
        <Link href="/prescription">
          <Card className="bg-gradient-to-br from-emerald-600 to-teal-700 text-white hover:from-emerald-500 hover:to-teal-600 hover:shadow-xl hover:scale-[1.02] transition-all duration-300 cursor-pointer rounded-2xl shadow-md active:scale-[0.98]">
            <CardHeader>
              <div className="flex items-center justify-between">
                <Pill className="w-7 h-7 opacity-90" />
                <ChevronRight className="w-5 h-5 opacity-60" />
              </div>
              <CardTitle className="text-base mt-2">Prescription Safety</CardTitle>
              <CardDescription className="text-white/70 text-xs">Detect drug interactions, duplicates, and overdose risks.</CardDescription>
            </CardHeader>
          </Card>
        </Link>
        <Link href="/patients">
          <Card className="bg-gradient-to-br from-violet-600 to-purple-700 text-white hover:from-violet-500 hover:to-purple-600 hover:shadow-xl hover:scale-[1.02] transition-all duration-300 cursor-pointer rounded-2xl shadow-md active:scale-[0.98]">
            <CardHeader>
              <div className="flex items-center justify-between">
                <Users className="w-7 h-7 opacity-90" />
                <ChevronRight className="w-5 h-5 opacity-60" />
              </div>
              <CardTitle className="text-base mt-2">Patient Registry</CardTitle>
              <CardDescription className="text-white/70 text-xs">Manage profiles, emergency cards, and case history.</CardDescription>
            </CardHeader>
          </Card>
        </Link>
      </div>
    </div>
  );
}
