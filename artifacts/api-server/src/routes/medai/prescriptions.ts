import { Router, type IRouter } from "express";
import { openai } from "@workspace/integrations-openai-ai-server";
import { db, prescriptionRecordsTable } from "@workspace/db";
import {
  CheckPrescriptionBody,
  CheckPrescriptionResponse,
  ListPrescriptionRecordsQueryParams,
  ListPrescriptionRecordsResponse,
} from "@workspace/api-zod";

const router: IRouter = Router();

router.post("/medai/check-prescription", async (req, res): Promise<void> => {
  const parsed = CheckPrescriptionBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { prescription, patientId } = parsed.data;

  const systemPrompt = `You are a clinical pharmacist AI. Analyze the prescription list for safety issues including duplicates, overdose risks, drug interactions, and contraindications.

Respond ONLY with valid JSON in this exact structure:
{
  "warnings": [
    {
      "type": "duplicate" | "overdose" | "interaction" | "contraindication" | "general",
      "severity": "high" | "medium" | "low",
      "message": "Clear explanation of the issue",
      "medicines": ["list", "of", "affected", "medicine", "names"]
    }
  ],
  "safe": boolean,
  "adviceSummary": "Overall advice in one or two sentences"
}

Rules:
- "safe" is true only if there are NO high-severity warnings
- Check for: same active ingredient under different brand names (duplicate), combined doses exceeding safe limits (overdose), known drug-drug interactions (interaction), medicines contraindicated together (contraindication)
- Be specific about medicine names — use the exact names from the input
- If prescription looks safe, return empty warnings array and safe: true`;

  const response = await openai.chat.completions.create({
    model: "gpt-5.4",
    max_completion_tokens: 1024,
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: `Prescription:\n${prescription}` },
    ],
    response_format: { type: "json_object" },
  });

  const content = response.choices[0]?.message?.content ?? "{}";
  let aiResult: Record<string, unknown>;
  try {
    aiResult = JSON.parse(content) as Record<string, unknown>;
  } catch {
    req.log.error({ content }, "Failed to parse AI response as JSON");
    res.status(500).json({ error: "AI response parsing failed" });
    return;
  }

  const warnings = Array.isArray(aiResult.warnings)
    ? (aiResult.warnings as Array<{
        type: string;
        severity: string;
        message: string;
        medicines: string[];
      }>)
    : [];

  const [record] = await db
    .insert(prescriptionRecordsTable)
    .values({
      patientId: patientId ?? null,
      prescription,
      warnings,
      safe: Boolean(aiResult.safe ?? true),
      adviceSummary: String(aiResult.adviceSummary ?? ""),
    })
    .returning();

  const result = CheckPrescriptionResponse.parse({
    ...record,
    createdAt: record.createdAt.toISOString(),
  });

  res.json(result);
});

router.get("/medai/prescription-records", async (req, res): Promise<void> => {
  const params = ListPrescriptionRecordsQueryParams.safeParse(req.query);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const { eq, desc } = await import("drizzle-orm");

  const records = params.data.patientId
    ? await db
        .select()
        .from(prescriptionRecordsTable)
        .where(eq(prescriptionRecordsTable.patientId, params.data.patientId))
        .orderBy(desc(prescriptionRecordsTable.createdAt))
        .limit(50)
    : await db
        .select()
        .from(prescriptionRecordsTable)
        .orderBy(desc(prescriptionRecordsTable.createdAt))
        .limit(50);

  const result = ListPrescriptionRecordsResponse.parse(
    records.map((r) => ({
      id: r.id,
      patientId: r.patientId,
      prescription: r.prescription,
      warningsCount: Array.isArray(r.warnings) ? r.warnings.length : 0,
      safe: r.safe,
      createdAt: r.createdAt.toISOString(),
    }))
  );

  res.json(result);
});

export default router;
