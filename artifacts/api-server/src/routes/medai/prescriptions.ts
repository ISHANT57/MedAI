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

const VALIDATION_PROMPT = `You are a medical input validator.
Check if the following text looks like a medication or prescription list (drug names, doses, frequencies, or any medicine-related text).
Invalid inputs include: random characters, empty strings, unrelated topics, or pure nonsense.
Return ONLY valid JSON. No explanation. No markdown.
{"valid": true} or {"valid": false}`;

const MEDICATION_SAFETY_PROMPT = `You are a medication safety AI. Output ONLY a JSON object — nothing else.

RULES (read carefully):
- Output starts with { and ends with }. No text before or after. No markdown. No code fences.
- "confidence": integer 0–100. No decimal. No percent sign. Example: 88 not 88% not 88.0
- "advice": maximum 15 words. One sentence only.
- "message" in each issue: maximum 15 words. One sentence only.
- "is_safe": true ONLY when there are zero high-severity issues.
- Overall "severity": "high" if any issue is high; "medium" if any medium (no high); else "low".

EXAMPLE OUTPUT (copy this structure exactly):
{"is_safe":false,"issues":[{"type":"interaction","severity":"high","message":"Aspirin + Warfarin increases bleeding risk significantly.","medicines":["Aspirin","Warfarin"]}],"advice":"Avoid combination; consult physician immediately.","confidence":91,"severity":"high"}

NOW output JSON for the prescription below:`;


router.post("/medai/check-prescription", async (req, res): Promise<void> => {
  const parsed = CheckPrescriptionBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { prescription, patientId } = parsed.data;

  if (!prescription || prescription.trim().length < 3) {
    res.status(400).json({
      error: true,
      message: "Invalid or insufficient input",
      confidence: 0,
    });
    return;
  }

  // ─── Layer 1: Input Validation Pre-check ────────────────────────────────
  let isValidInput = true;
  try {
    const validationResponse = await openai.chat.completions.create({
      model: "gpt-5.4",
      max_completion_tokens: 20,
      messages: [
        { role: "system", content: VALIDATION_PROMPT },
        { role: "user", content: prescription },
      ],
      response_format: { type: "json_object" },
    });
    const validationText = validationResponse.choices[0]?.message?.content ?? '{"valid":true}';
    const validation = JSON.parse(validationText) as { valid?: boolean };
    isValidInput = validation.valid !== false;
  } catch {
    isValidInput = true;
  }

  if (!isValidInput) {
    res.status(400).json({
      error: true,
      message: "Invalid or insufficient input",
      confidence: 0,
    });
    return;
  }

  // ─── Layer 2: Main Medication Safety Analysis ────────────────────────────
  let aiResult: Record<string, unknown> = {};
  try {
    const response = await openai.chat.completions.create({
      model: "gpt-5.4",
      max_completion_tokens: 1024,
      messages: [
        { role: "system", content: MEDICATION_SAFETY_PROMPT },
        { role: "user", content: `Prescription:\n${prescription}` },
      ],
      response_format: { type: "json_object" },
    });
    const content = response.choices[0]?.message?.content ?? "{}";
    aiResult = JSON.parse(content) as Record<string, unknown>;
  } catch (err) {
    // ─── Layer 3: Final Defense ──────────────────────────────────────────
    req.log.error({ err }, "AI prescription check failed");
    aiResult = {
      error: true,
      message: "AI response parsing failed",
      confidence: 0,
    };
  }

  // Map AI output: issues → warnings (richer schema), is_safe → safe, advice → adviceSummary
  const rawIssues = Array.isArray(aiResult.issues)
    ? (aiResult.issues as Array<{
        type: string;
        severity: string;
        message: string;
        medicines: string[];
      }>)
    : Array.isArray(aiResult.warnings)
    ? (aiResult.warnings as Array<{
        type: string;
        severity: string;
        message: string;
        medicines: string[];
      }>)
    : [];

  const warnings = rawIssues.map((issue) => ({
    type: String(issue.type ?? "general"),
    severity: ["high", "medium", "low"].includes(String(issue.severity))
      ? String(issue.severity)
      : "low",
    message: String(issue.message ?? ""),
    medicines: Array.isArray(issue.medicines) ? (issue.medicines as string[]) : [],
  }));

  const isSafe =
    aiResult.is_safe !== undefined
      ? Boolean(aiResult.is_safe)
      : aiResult.safe !== undefined
      ? Boolean(aiResult.safe)
      : !warnings.some((w) => w.severity === "high");

  const adviceSummary = String(
    aiResult.advice ?? aiResult.adviceSummary ?? (isSafe ? "No issues detected." : "Review flagged medications with a physician.")
  );

  const severity = ["low", "medium", "high"].includes(String(aiResult.severity))
    ? String(aiResult.severity)
    : warnings.some((w) => w.severity === "high")
    ? "high"
    : warnings.some((w) => w.severity === "medium")
    ? "medium"
    : "low";

  const [record] = await db
    .insert(prescriptionRecordsTable)
    .values({
      patientId: patientId ?? null,
      prescription,
      warnings,
      safe: isSafe,
      adviceSummary,
      severity,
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
