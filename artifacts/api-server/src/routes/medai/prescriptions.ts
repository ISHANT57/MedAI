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

const MEDICATION_SAFETY_PROMPT = `You are a medication safety AI.

Analyze medicines for:
- drug interactions
- duplicates
- overdose risks
- allergy conflicts

STRICT RULES:
- Output ONLY JSON
- No explanation outside JSON
- Keep issues short and clinical
- If no issues → return empty list []
- For each issue, suggest a safer alternative where possible

Output format:
{
  "is_safe": true,
  "issues": [
    {
      "type": "",
      "severity": "low | medium | high",
      "description": "",
      "alternative": "Safer alternative drug or dose adjustment, or empty string if none"
    }
  ],
  "advice": "",
  "confidence": 0,
  "severity": "low | medium | high"
}`;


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
      model: "gemini-2.0-flash-lite",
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
      model: "gemini-2.0-flash",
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
        description?: string;
        message?: string;
        alternative?: string;
      }>)
    : Array.isArray(aiResult.warnings)
    ? (aiResult.warnings as Array<{
        type: string;
        severity: string;
        description?: string;
        message?: string;
        alternative?: string;
      }>)
    : [];

  const VALID_TYPES = ["duplicate", "overdose", "interaction", "contraindication", "general"] as const;
  type ValidType = (typeof VALID_TYPES)[number];

  function normalizeType(raw: string): ValidType {
    const t = raw.toLowerCase().replace(/[-_ ]+/g, "");
    if (t.includes("duplicate") || t.includes("same")) return "duplicate";
    if (t.includes("overdose") || t.includes("over") || t.includes("dose")) return "overdose";
    if (t.includes("interact")) return "interaction";
    if (t.includes("contra") || t.includes("allerg") || t.includes("conflict")) return "contraindication";
    return "general";
  }

  const warnings = rawIssues.map((issue) => ({
    type: normalizeType(String(issue.type ?? "general")),
    severity: ["high", "medium", "low"].includes(String(issue.severity))
      ? String(issue.severity)
      : "low",
    message: String(issue.description ?? issue.message ?? ""),
    medicines: [] as string[],
    alternative: issue.alternative ? String(issue.alternative) : undefined,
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
