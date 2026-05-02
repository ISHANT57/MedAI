import { Router, type IRouter } from "express";
import { count, avg, sql, gte } from "drizzle-orm";
import { db, patientsTable, caseRecordsTable, prescriptionRecordsTable } from "@workspace/db";
import { GetMedaiStatsResponse } from "@workspace/api-zod";

const router: IRouter = Router();

router.get("/medai/stats", async (_req, res): Promise<void> => {
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);

  const [[patientsCount], [casesCount], [prescrCount], [referralsCount], warningsResult, avgConfResult] =
    await Promise.all([
      db.select({ count: count() }).from(patientsTable),
      db.select({ count: count() }).from(caseRecordsTable),
      db.select({ count: count() }).from(prescriptionRecordsTable),
      db
        .select({ count: count() })
        .from(caseRecordsTable)
        .where(
          sql`${caseRecordsTable.triageDecision} = 'refer_immediately' AND ${caseRecordsTable.createdAt} >= ${todayStart}`
        ),
      db
        .select({
          total: sql<number>`sum(jsonb_array_length(${prescriptionRecordsTable.warnings}))`,
        })
        .from(prescriptionRecordsTable),
      db
        .select({ avg: avg(caseRecordsTable.confidence) })
        .from(caseRecordsTable),
    ]);

  const result = GetMedaiStatsResponse.parse({
    totalPatients: patientsCount?.count ?? 0,
    totalCasesAnalyzed: casesCount?.count ?? 0,
    totalPrescriptionChecks: prescrCount?.count ?? 0,
    referralsToday: referralsCount?.count ?? 0,
    warningsIssued: Number(warningsResult[0]?.total ?? 0),
    avgConfidence: Math.round(Number(avgConfResult[0]?.avg ?? 0)),
  });

  res.json(result);
});

export default router;
