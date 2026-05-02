import { Router, type IRouter } from "express";
import { count, avg, sql } from "drizzle-orm";
import { db, patientsTable, caseRecordsTable, prescriptionRecordsTable } from "@workspace/db";
import { GetMedaiStatsResponse } from "@workspace/api-zod";

const router: IRouter = Router();

function buildInsight(
  highRisk: number,
  total: number,
  referrals: number,
  avgConf: number,
  warnings: number
): string {
  if (total === 0) return "No cases analyzed yet. Start by running an AI case analysis.";
  const pct = total > 0 ? Math.round((highRisk / total) * 100) : 0;
  if (referrals >= 3) return `🚨 ${referrals} urgent referrals issued today — escalate immediately.`;
  if (pct >= 50) return `⚠️ ${pct}% of cases are high-risk. Review flagged patients before discharge.`;
  if (warnings >= 5) return `💊 ${warnings} drug warnings detected. Review prescriptions carefully.`;
  if (avgConf >= 90) return `✅ AI confidence is high (${avgConf}%). Decisions are well-supported.`;
  if (avgConf < 70) return `⚠️ Average AI confidence is ${avgConf}%. Consider adding more clinical detail.`;
  return `📊 ${total} case${total !== 1 ? "s" : ""} analyzed. System operating normally.`;
}

router.get("/medai/stats", async (_req, res): Promise<void> => {
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);

  // Build last-7-days date range
  const days: string[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    days.push(d.toISOString().slice(0, 10));
  }
  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);
  sevenDaysAgo.setHours(0, 0, 0, 0);

  const [
    [patientsCount],
    [casesCount],
    [prescrCount],
    [referralsCount],
    [highRiskCount],
    warningsResult,
    avgConfResult,
    severityRows,
    casesOverTimeRows,
    riskTypeRows,
    recentCases,
    recentPrescriptions,
    recentPatients,
  ] = await Promise.all([
    db.select({ count: count() }).from(patientsTable),
    db.select({ count: count() }).from(caseRecordsTable),
    db.select({ count: count() }).from(prescriptionRecordsTable),
    db
      .select({ count: count() })
      .from(caseRecordsTable)
      .where(sql`${caseRecordsTable.triageDecision} = 'refer_immediately' AND ${caseRecordsTable.createdAt} >= ${todayStart}`),
    db
      .select({ count: count() })
      .from(caseRecordsTable)
      .where(sql`${caseRecordsTable.severity} = 'high'`),
    db
      .select({ total: sql<number>`coalesce(sum(jsonb_array_length(${prescriptionRecordsTable.warnings})), 0)` })
      .from(prescriptionRecordsTable),
    db.select({ avg: avg(caseRecordsTable.confidence) }).from(caseRecordsTable),
    // severity distribution
    db
      .select({ severity: caseRecordsTable.severity, cnt: count() })
      .from(caseRecordsTable)
      .groupBy(caseRecordsTable.severity),
    // cases per day last 7 days
    db
      .select({
        date: sql<string>`to_char(${caseRecordsTable.createdAt}, 'YYYY-MM-DD')`,
        cnt: count(),
      })
      .from(caseRecordsTable)
      .where(sql`${caseRecordsTable.createdAt} >= ${sevenDaysAgo}`)
      .groupBy(sql`to_char(${caseRecordsTable.createdAt}, 'YYYY-MM-DD')`),
    // drug risk type breakdown from prescription warnings JSONB
    db
      .select({
        type: sql<string>`w->>'type'`,
        cnt: sql<number>`count(*)`,
      })
      .from(
        sql`${prescriptionRecordsTable}, jsonb_array_elements(${prescriptionRecordsTable.warnings}) as w`
      )
      .groupBy(sql`w->>'type'`),
    // recent cases
    db
      .select({ id: caseRecordsTable.id, symptoms: caseRecordsTable.symptoms, createdAt: caseRecordsTable.createdAt })
      .from(caseRecordsTable)
      .orderBy(sql`${caseRecordsTable.createdAt} desc`)
      .limit(5),
    // recent prescriptions
    db
      .select({ id: prescriptionRecordsTable.id, prescription: prescriptionRecordsTable.prescription, createdAt: prescriptionRecordsTable.createdAt })
      .from(prescriptionRecordsTable)
      .orderBy(sql`${prescriptionRecordsTable.createdAt} desc`)
      .limit(5),
    // recent patients
    db
      .select({ id: patientsTable.id, name: patientsTable.name, createdAt: patientsTable.createdAt })
      .from(patientsTable)
      .orderBy(sql`${patientsTable.createdAt} desc`)
      .limit(5),
  ]);

  // Build casesOverTime — fill missing days with 0
  const cotMap = new Map<string, number>();
  for (const row of casesOverTimeRows) cotMap.set(row.date, Number(row.cnt));
  const casesOverTime = days.map((date) => ({ date, count: cotMap.get(date) ?? 0 }));

  // Severity distribution
  const sevMap = new Map<string, number>();
  for (const row of severityRows) sevMap.set(row.severity, Number(row.cnt));
  const severityDistribution = {
    low: sevMap.get("low") ?? 0,
    medium: sevMap.get("medium") ?? 0,
    high: sevMap.get("high") ?? 0,
  };

  // Risk type breakdown
  const riskTypeBreakdown = riskTypeRows.map((r) => ({
    type: String(r.type ?? "general"),
    count: Number(r.cnt),
  }));

  // Recent activity — merge and sort
  const activity = [
    ...recentCases.map((c) => ({
      kind: "case" as const,
      description: `Case analyzed: ${c.symptoms.slice(0, 60)}${c.symptoms.length > 60 ? "…" : ""}`,
      createdAt: c.createdAt.toISOString(),
    })),
    ...recentPrescriptions.map((p) => ({
      kind: "prescription" as const,
      description: `Prescription checked: ${p.prescription.slice(0, 60)}${p.prescription.length > 60 ? "…" : ""}`,
      createdAt: p.createdAt.toISOString(),
    })),
    ...recentPatients.map((pt) => ({
      kind: "patient" as const,
      description: `Patient added: ${pt.name}`,
      createdAt: pt.createdAt.toISOString(),
    })),
  ]
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 8);

  const totalCases = Number(casesCount?.count ?? 0);
  const highRisk = Number(highRiskCount?.count ?? 0);
  const referrals = Number(referralsCount?.count ?? 0);
  const warnings = Number(warningsResult[0]?.total ?? 0);
  const avgConf = Math.round(Number(avgConfResult[0]?.avg ?? 0));

  const result = GetMedaiStatsResponse.parse({
    totalPatients: Number(patientsCount?.count ?? 0),
    totalCasesAnalyzed: totalCases,
    totalPrescriptionChecks: Number(prescrCount?.count ?? 0),
    referralsToday: referrals,
    warningsIssued: warnings,
    avgConfidence: avgConf,
    highRiskCases: highRisk,
    casesOverTime,
    severityDistribution,
    riskTypeBreakdown,
    recentActivity: activity,
    aiInsight: buildInsight(highRisk, totalCases, referrals, avgConf, warnings),
  });

  res.json(result);
});

export default router;
