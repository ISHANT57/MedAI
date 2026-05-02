import { Router, type IRouter } from "express";
import { openai } from "@workspace/integrations-openai-ai-server";
import { db, caseRecordsTable } from "@workspace/db";
import { AnalyzeSymptomsBody, AnalyzeSymptomsResponse } from "@workspace/api-zod";

const router: IRouter = Router();

const FALLBACK_RESULT = {
  subjective: "unknown",
  objective: "unknown",
  assessment: "unknown",
  plan: "Seek immediate clinical review",
  triageDecision: "routine_care" as const,
  confidence: 0,
  redFlags: [],
  summary: "Insufficient input to generate clinical assessment",
  severity: "low" as const,
};

const DECISION_MAP: Record<string, string> = {
  "refer urgently": "refer_immediately",
  "refer immediately": "refer_immediately",
  "urgent care": "urgent_care",
  "manage locally": "routine_care",
  "routine care": "routine_care",
  self_care: "self_care",
  self_management: "self_care",
};

function mapDecision(raw: string): string {
  const lower = String(raw).toLowerCase().trim();
  for (const [key, val] of Object.entries(DECISION_MAP)) {
    if (lower.includes(key)) return val;
  }
  if (["refer_immediately", "urgent_care", "routine_care", "self_care"].includes(raw)) return raw;
  return "routine_care";
}

const VALIDATION_PROMPT = `You are a medical input validator.
Check if the following text is a valid clinical/medical patient description (symptoms, history, age, gender, or any health concern).
Invalid inputs include: random characters, empty strings, unrelated topics, or pure nonsense.
Return ONLY valid JSON. No explanation. No markdown.
{"valid": true} or {"valid": false}`;

const SOAP_SYSTEM_PROMPT = `You are a clinical triage assistant for first-contact healthcare workers in resource-constrained settings.

Convert patient input into SOAP format and triage decision.

Rules:
- Keep each field short (1–2 lines)
- Identify ONLY patient-specific red flags (e.g. "SpO2 < 92%", "Altered consciousness"). If none, return []
- If a field has no information, write "unknown"
- Be clinically conservative — when in doubt, escalate

Allowed decisions:
- "Refer urgently" (life-threatening or serious, needs referral NOW or within hours)
- "Manage locally" (can be handled at primary care level)

Severity levels:
- "high" — life-threatening or organ-threatening
- "medium" — significant illness needing prompt attention
- "low" — mild, manageable condition

Return ONLY valid JSON. No explanation. No markdown.

{
  "S": "",
  "O": "",
  "A": "",
  "P": "",
  "red_flags": [],
  "decision": "Refer urgently | Manage locally",
  "confidence": 0,
  "severity": "low | medium | high",
  "summary": ""
}`;

router.post("/medai/analyze-symptoms", async (req, res): Promise<void> => {
  const parsed = AnalyzeSymptomsBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { symptoms, patientId } = parsed.data;

  if (!symptoms || symptoms.trim().length < 5) {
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
        { role: "user", content: symptoms },
      ],
      response_format: { type: "json_object" },
    });
    const validationText = validationResponse.choices[0]?.message?.content ?? '{"valid":true}';
    const validation = JSON.parse(validationText) as { valid?: boolean };
    isValidInput = validation.valid !== false;
  } catch {
    // If validation fails, allow through — better to over-process than reject valid input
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

  // ─── Layer 2: Main SOAP Analysis ────────────────────────────────────────
  let aiResult: Record<string, unknown> = {};
  try {
    const response = await openai.chat.completions.create({
      model: "gpt-5.4",
      max_completion_tokens: 1024,
      messages: [
        { role: "system", content: SOAP_SYSTEM_PROMPT },
        { role: "user", content: `Patient: ${symptoms}` },
      ],
      response_format: { type: "json_object" },
    });
    const content = response.choices[0]?.message?.content ?? "{}";
    aiResult = JSON.parse(content) as Record<string, unknown>;
  } catch (err) {
    // ─── Layer 3: Final Defense ──────────────────────────────────────────
    req.log.error({ err }, "AI SOAP analysis failed");
    aiResult = {};
  }

  // Map AI output fields (S/O/A/P) → our schema, with safe defaults
  const subjective = String(aiResult.S ?? aiResult.subjective ?? FALLBACK_RESULT.subjective);
  const objective = String(aiResult.O ?? aiResult.objective ?? FALLBACK_RESULT.objective);
  const assessment = String(aiResult.A ?? aiResult.assessment ?? FALLBACK_RESULT.assessment);
  const plan = String(aiResult.P ?? aiResult.plan ?? FALLBACK_RESULT.plan);
  const redFlags = Array.isArray(aiResult.red_flags)
    ? (aiResult.red_flags as string[])
    : Array.isArray(aiResult.redFlags)
    ? (aiResult.redFlags as string[])
    : [];
  const rawDecision = String(aiResult.decision ?? aiResult.triageDecision ?? "Manage locally");
  const triageDecision = mapDecision(rawDecision);
  const confidence = Math.min(100, Math.max(0, Number(aiResult.confidence ?? 0)));
  const severity = ["low", "medium", "high"].includes(String(aiResult.severity))
    ? String(aiResult.severity)
    : confidence >= 70 && triageDecision === "refer_immediately"
    ? "high"
    : triageDecision === "urgent_care"
    ? "medium"
    : "low";
  const summary = String(aiResult.summary ?? FALLBACK_RESULT.summary);

  const [record] = await db
    .insert(caseRecordsTable)
    .values({
      patientId: patientId ?? null,
      symptoms,
      subjective,
      objective,
      assessment,
      plan,
      triageDecision,
      confidence,
      redFlags,
      summary,
      severity,
    })
    .returning();

  const result = AnalyzeSymptomsResponse.parse({
    ...record,
    createdAt: record.createdAt.toISOString(),
  });

  res.json(result);
});

export default router;
