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

function mapDecision(raw: string): string {
  const lower = String(raw).toLowerCase().trim();
  if (lower.includes("refer")) return "refer_immediately";
  if (lower.includes("manage") || lower.includes("local")) return "routine_care";
  if (["refer_immediately", "urgent_care", "routine_care", "self_care"].includes(raw)) return raw;
  return "routine_care";
}

// Truncate a string to at most `maxWords` words
function cap(text: string, maxWords = 15): string {
  const words = String(text).trim().split(/\s+/);
  return words.length <= maxWords ? String(text).trim() : words.slice(0, maxWords).join(" ") + "…";
}

const VALIDATION_PROMPT = `You are a medical input validator.
Check if the following text is a valid clinical/medical patient description (symptoms, history, age, gender, or any health concern).
Invalid inputs include: random characters, empty strings, unrelated topics, or pure nonsense.
Return ONLY valid JSON. No explanation. No markdown.
{"valid": true} or {"valid": false}`;

const SOAP_SYSTEM_PROMPT = `You are a clinical triage AI. Output ONLY a JSON object — nothing else.

RULES (read carefully):
- Output starts with { and ends with }. No text before or after. No markdown. No code fences.
- "decision": write EXACTLY "Manage locally" OR EXACTLY "Refer urgently" — no other value.
- "confidence": integer 0–100. No decimal. No percent sign. Example: 85 not 85% not 85.0
- Every text field: maximum 15 words. Be concise.
- "red_flags": list ONLY flags present in THIS case. Empty array [] if none.
- DO NOT invent or assume any data not stated in the input (e.g. vitals, age, gender). If missing, write "not provided".

EXAMPLE OUTPUT (copy this structure exactly):
{"S":"45M, chest pain 2h, radiating to left arm.","O":"BP 160/100, diaphoretic, SpO2 95%.","A":"Suspected acute MI.","P":"Aspirin, ECG, IV access, urgent referral.","red_flags":["chest pain radiating to arm","diaphoresis"],"decision":"Refer urgently","confidence":92,"severity":"high"}

NOW output JSON for the patient below:`;

router.post("/medai/analyze-symptoms", async (req, res): Promise<void> => {
  const parsed = AnalyzeSymptomsBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { symptoms, patientId } = parsed.data;

  if (!symptoms || symptoms.trim().length < 5) {
    res.status(400).json({ error: true, message: "Invalid or insufficient input", confidence: 0 });
    return;
  }

  // ─── Layer 1: Input Validation Pre-check ────────────────────────────────
  let isValidInput = true;
  try {
    const validationResponse = await openai.chat.completions.create({
      model: "gpt-4o-mini",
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
    isValidInput = true;
  }

  if (!isValidInput) {
    res.status(400).json({ error: true, message: "Invalid or insufficient input", confidence: 0 });
    return;
  }

  // ─── Layer 2: Main SOAP Analysis ────────────────────────────────────────
  let aiResult: Record<string, unknown> = {};
  try {
    const response = await openai.chat.completions.create({
      model: "gpt-4o",
      max_completion_tokens: 400,
      messages: [
        { role: "system", content: SOAP_SYSTEM_PROMPT },
        { role: "user", content: symptoms },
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

  // Map AI output fields → our schema, with safe defaults and word caps
  const subjective = cap(String(aiResult.S ?? aiResult.subjective ?? FALLBACK_RESULT.subjective));
  const objective = cap(String(aiResult.O ?? aiResult.objective ?? FALLBACK_RESULT.objective));
  const assessment = cap(String(aiResult.A ?? aiResult.assessment ?? FALLBACK_RESULT.assessment));
  const plan = cap(String(aiResult.P ?? aiResult.plan ?? FALLBACK_RESULT.plan));

  const redFlags = Array.isArray(aiResult.red_flags)
    ? (aiResult.red_flags as string[])
    : Array.isArray(aiResult.redFlags)
    ? (aiResult.redFlags as string[])
    : [];

  const rawDecision = String(aiResult.decision ?? "Manage locally");
  const triageDecision = mapDecision(rawDecision);

  // Enforce integer 0–100: strip "%" or decimal, clamp, then round
  const rawConfidence = String(aiResult.confidence ?? "0").replace(/%/g, "").trim();
  const confidence = Math.min(100, Math.max(0, Math.round(parseFloat(rawConfidence) || 0)));

  const severity = ["low", "medium", "high"].includes(String(aiResult.severity))
    ? (String(aiResult.severity) as "low" | "medium" | "high")
    : triageDecision === "refer_immediately"
    ? "high"
    : "low";

  const summary = "";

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
