import { useGetMedaiStats } from "@workspace/api-client-react";
import { Link } from "wouter";
import {
  Activity, Users, FileText, Pill, AlertTriangle, ArrowRight,
  TrendingUp, ShieldAlert, Zap, Clock, Brain, ChevronRight,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import {
  LineChart, Line, PieChart, Pie, Cell, BarChart, Bar,
  XAxis, YAxis, Tooltip, ResponsiveContainer, Legend,
} from "recharts";

// ── colour palettes ──────────────────────────────────────────────────────────
const SEV_COLORS = { low: "#22c55e", medium: "#f59e0b", high: "#ef4444" };
const RISK_COLORS = ["#6366f1", "#f59e0b", "#ef4444", "#8b5cf6", "#14b8a6"];

const ACTIVITY_META: Record<string, { icon: React.ReactNode; color: string }> = {
  case:         { icon: <Brain className="w-4 h-4" />,    color: "bg-indigo-100 text-indigo-700"  },
  prescription: { icon: <Pill className="w-4 h-4" />,     color: "bg-emerald-100 text-emerald-700"},
  patient:      { icon: <Users className="w-4 h-4" />,    color: "bg-sky-100 text-sky-700"        },
};

function timeAgo(iso: string) {
  const secs = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (secs < 60)  return "just now";
  if (secs < 3600) return `${Math.floor(secs / 60)}m ago`;
  if (secs < 86400) return `${Math.floor(secs / 3600)}h ago`;
  return `${Math.floor(secs / 86400)}d ago`;
}

function StatCard({
  title, value, sub, icon, highlight,
}: {
  title: string;
  value: string | number;
  sub?: string;
  icon: React.ReactNode;
  highlight?: "red" | "amber" | "green";
}) {
  const border = highlight === "red" ? "border-red-300 bg-red-50" :
                 highlight === "amber" ? "border-amber-300 bg-amber-50" :
                 highlight === "green" ? "border-green-300 bg-green-50" : "";
  const text   = highlight === "red" ? "text-red-700" :
                 highlight === "amber" ? "text-amber-700" :
                 highlight === "green" ? "text-green-700" : "text-foreground";
  return (
    <Card className={`border ${border}`}>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className={`text-sm font-medium ${highlight ? text : "text-muted-foreground"}`}>{title}</CardTitle>
        <span className={highlight ? text : "text-muted-foreground"}>{icon}</span>
      </CardHeader>
      <CardContent>
        <div className={`text-2xl font-bold ${text}`}>{value}</div>
        {sub && <p className="text-xs text-muted-foreground mt-1">{sub}</p>}
      </CardContent>
    </Card>
  );
}

export default function Dashboard() {
  const { data: stats, isLoading } = useGetMedaiStats();

  const hasAlerts = stats && (stats.referralsToday >= 1 || stats.highRiskCases >= 1);

  return (
    <div className="p-6 max-w-7xl mx-auto w-full space-y-8">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Command Center</h1>
          <p className="text-muted-foreground mt-1">Clinical operations overview — real-time intelligence.</p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <Link href="/analyze">
            <Button size="sm" className="gap-1.5"><Brain className="w-4 h-4" /> Analyze Case</Button>
          </Link>
          <Link href="/prescription">
            <Button size="sm" variant="outline" className="gap-1.5"><Pill className="w-4 h-4" /> Check Prescription</Button>
          </Link>
          <Link href="/patients">
            <Button size="sm" variant="outline" className="gap-1.5"><Users className="w-4 h-4" /> Add Patient</Button>
          </Link>
        </div>
      </div>

      {/* Alerts banner */}
      {!isLoading && hasAlerts && (
        <div className="flex items-center gap-3 rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-red-700">
          <ShieldAlert className="w-5 h-5 flex-shrink-0" />
          <p className="text-sm font-semibold">
            {stats.referralsToday >= 1 && `🚨 ${stats.referralsToday} urgent referral${stats.referralsToday > 1 ? "s" : ""} today.`}
            {stats.highRiskCases >= 1 && ` ⚠️ ${stats.highRiskCases} high-risk case${stats.highRiskCases > 1 ? "s" : ""} on record.`}
            {" "}Review immediately.
          </p>
        </div>
      )}

      {/* AI Insight */}
      {!isLoading && stats && (
        <div className="flex items-start gap-3 rounded-lg border border-indigo-200 bg-indigo-50 px-4 py-3">
          <Zap className="w-5 h-5 text-indigo-600 flex-shrink-0 mt-0.5" />
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-indigo-500 mb-0.5">AI Insight</p>
            <p className="text-sm font-medium text-indigo-900">{stats.aiInsight}</p>
          </div>
        </div>
      )}

      {/* Stats cards */}
      {isLoading || !stats ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <Card key={i}>
              <CardHeader className="pb-2"><Skeleton className="h-4 w-24" /></CardHeader>
              <CardContent><Skeleton className="h-8 w-16" /></CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
          <StatCard title="Total Patients"          value={stats.totalPatients}           icon={<Users className="w-4 h-4" />} />
          <StatCard title="Cases Analyzed"          value={stats.totalCasesAnalyzed}      icon={<Activity className="w-4 h-4" />} />
          <StatCard title="Prescriptions Checked"  value={stats.totalPrescriptionChecks}  icon={<Pill className="w-4 h-4" />} />
          <StatCard title="High Risk Cases"         value={stats.highRiskCases}            icon={<AlertTriangle className="w-4 h-4" />} highlight={stats.highRiskCases > 0 ? "red" : undefined} />
          <StatCard title="Drug Warnings"           value={stats.warningsIssued}           icon={<ShieldAlert className="w-4 h-4" />} highlight={stats.warningsIssued > 0 ? "amber" : undefined} />
          <StatCard
            title="Avg Confidence"
            value={`${stats.avgConfidence}%`}
            icon={<TrendingUp className="w-4 h-4" />}
            highlight={stats.avgConfidence >= 85 ? "green" : stats.avgConfidence < 70 ? "amber" : undefined}
            sub={stats.avgConfidence >= 85 ? "High accuracy" : stats.avgConfidence < 70 ? "Low — add more detail" : "Moderate"}
          />
        </div>
      )}

      {/* Charts row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Line chart — Cases over time */}
        <Card className="lg:col-span-2">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Cases Over Time (Last 7 Days)</CardTitle>
          </CardHeader>
          <CardContent>
            {isLoading || !stats ? (
              <Skeleton className="h-48 w-full" />
            ) : (
              <ResponsiveContainer width="100%" height={200}>
                <LineChart data={stats.casesOverTime} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
                  <XAxis dataKey="date" tickFormatter={(d: string) => d.slice(5)} tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(v: number) => [v, "Cases"]} labelFormatter={(l: string) => `Date: ${l}`} />
                  <Line type="monotone" dataKey="count" stroke="#6366f1" strokeWidth={2} dot={{ r: 3 }} activeDot={{ r: 5 }} />
                </LineChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        {/* Pie chart — Severity distribution */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Severity Distribution</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col items-center">
            {isLoading || !stats ? (
              <Skeleton className="h-48 w-full" />
            ) : (() => {
              const pieData = [
                { name: "Low",    value: stats.severityDistribution.low    },
                { name: "Medium", value: stats.severityDistribution.medium  },
                { name: "High",   value: stats.severityDistribution.high    },
              ].filter(d => d.value > 0);
              return pieData.length === 0 ? (
                <p className="text-muted-foreground text-sm py-12">No data yet</p>
              ) : (
                <ResponsiveContainer width="100%" height={200}>
                  <PieChart>
                    <Pie data={pieData} cx="50%" cy="50%" innerRadius={50} outerRadius={80} paddingAngle={3} dataKey="value">
                      {pieData.map((_, i) => (
                        <Cell key={i} fill={[SEV_COLORS.low, SEV_COLORS.medium, SEV_COLORS.high][i]} />
                      ))}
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

      {/* Bar chart + Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Bar chart — Drug risk types */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Drug Risk Types</CardTitle>
            <CardDescription>Breakdown of prescription warning categories</CardDescription>
          </CardHeader>
          <CardContent>
            {isLoading || !stats ? (
              <Skeleton className="h-48 w-full" />
            ) : stats.riskTypeBreakdown.length === 0 ? (
              <p className="text-muted-foreground text-sm py-12 text-center">No prescription warnings recorded yet.</p>
            ) : (
              <ResponsiveContainer width="100%" height={200}>
                <BarChart data={stats.riskTypeBreakdown} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
                  <XAxis dataKey="type" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                    {stats.riskTypeBreakdown.map((_, i) => (
                      <Cell key={i} fill={RISK_COLORS[i % RISK_COLORS.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        {/* Recent Activity */}
        <Card>
          <CardHeader className="pb-2 flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-sm font-semibold">Recent Activity</CardTitle>
              <CardDescription>Latest clinical events</CardDescription>
            </div>
            <Clock className="w-4 h-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            {isLoading || !stats ? (
              <div className="space-y-3">
                {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}
              </div>
            ) : stats.recentActivity.length === 0 ? (
              <p className="text-muted-foreground text-sm py-8 text-center">No activity yet.</p>
            ) : (
              <ul className="space-y-2">
                {stats.recentActivity.map((item, i) => {
                  const meta = ACTIVITY_META[item.kind] ?? ACTIVITY_META.case;
                  return (
                    <li key={i} className="flex items-start gap-3 py-1.5 border-b last:border-0">
                      <span className={`rounded-full p-1.5 flex-shrink-0 ${meta.color}`}>{meta.icon}</span>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-medium text-foreground line-clamp-1">{item.description}</p>
                        <p className="text-xs text-muted-foreground">{timeAgo(item.createdAt)}</p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Quick actions */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="bg-primary text-primary-foreground hover:bg-primary/90 transition-colors cursor-pointer">
          <Link href="/analyze">
            <CardHeader>
              <CardTitle className="flex items-center justify-between">
                AI Case Builder <ChevronRight className="w-5 h-5" />
              </CardTitle>
              <CardDescription className="text-primary-foreground/80">
                Input symptoms and history to generate a SOAP note and triage decision.
              </CardDescription>
            </CardHeader>
          </Link>
        </Card>
        <Card className="hover:bg-muted/40 transition-colors cursor-pointer">
          <Link href="/prescription">
            <CardHeader>
              <CardTitle className="flex items-center justify-between">
                Prescription Safety <ChevronRight className="w-5 h-5" />
              </CardTitle>
              <CardDescription>
                Detect drug interactions, duplicates, and overdose risks before prescribing.
              </CardDescription>
            </CardHeader>
          </Link>
        </Card>
        <Card className="hover:bg-muted/40 transition-colors cursor-pointer">
          <Link href="/patients">
            <CardHeader>
              <CardTitle className="flex items-center justify-between">
                Patient Registry <ChevronRight className="w-5 h-5" />
              </CardTitle>
              <CardDescription>
                Manage patient profiles, emergency cards, and linked case history.
              </CardDescription>
            </CardHeader>
          </Link>
        </Card>
      </div>
    </div>
  );
}
