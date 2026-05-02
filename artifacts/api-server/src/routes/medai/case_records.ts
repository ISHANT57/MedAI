import { Router, type IRouter } from "express";
import { eq, desc } from "drizzle-orm";
import { db, caseRecordsTable } from "@workspace/db";
import {
  ListCaseRecordsQueryParams,
  ListCaseRecordsResponse,
} from "@workspace/api-zod";

const router: IRouter = Router();

router.get("/medai/case-records", async (req, res): Promise<void> => {
  const params = ListCaseRecordsQueryParams.safeParse(req.query);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const records = params.data.patientId
    ? await db
        .select()
        .from(caseRecordsTable)
        .where(eq(caseRecordsTable.patientId, params.data.patientId))
        .orderBy(desc(caseRecordsTable.createdAt))
        .limit(50)
    : await db
        .select()
        .from(caseRecordsTable)
        .orderBy(desc(caseRecordsTable.createdAt))
        .limit(50);

  const result = ListCaseRecordsResponse.parse(
    records.map((r) => ({
      id: r.id,
      patientId: r.patientId,
      symptoms: r.symptoms,
      triageDecision: r.triageDecision,
      confidence: r.confidence,
      redFlagsCount: Array.isArray(r.redFlags) ? r.redFlags.length : 0,
      summary: r.summary,
      severity: r.severity ?? "low",
      createdAt: r.createdAt.toISOString(),
    }))
  );

  res.json(result);
});

export default router;
