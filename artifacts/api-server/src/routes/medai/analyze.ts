import { Router, type IRouter } from "express";
import { openai } from "@workspace/integrations-openai-ai-server";
import { db, caseRecordsTable } from "@workspace/db";
import { AnalyzeSymptomsBody, AnalyzeSymptomsResponse } from "@workspace/api-zod";

const router: IRouter = Router();

const FALLBACK_RESULT = {
  subjective: "unknown",
  objective: "not provided",
  assessment: "unknown",
  plan: "Seek immediate clinical review",
  triageDecision: "routine_care" as const,
  confidence: 0,
  redFlags: [],
  summary: "",
  severity: "low" as const,
};

function mapDecision(raw: string): string {
  const lower = String(raw).toLowerCase().trim();
  if (lower.includes("refer")) return "refer_immediately";
  if (lower.includes("manage") || lower.includes("local")) return "routine_care";
  if (["refer_immediately", "urgent_care", "routine_care", "self_care"].includes(raw)) return raw;
  return "routine_care";
}

function cap(text: string, maxWords = 15): string {
  const words = String(text).trim().split(/\s+/);
  return words.length <= maxWords ? String(text).trim() : words.slice(0, maxWords).join(" ") + "…";
}

// ─── Strict JSON field validation ────────────────────────────────────────────
const VALID_DECISIONS = new Set(["Manage locally", "Refer urgently"]);

interface ValidationResult {
  valid: boolean;
  issues: string[];
}

function validateAIOutput(raw: Record<string, unknown>): ValidationResult {
  const issues: string[] = [];

  for (const field of ["S", "O", "A", "P"] as const) {
    if (typeof raw[field] !== "string" || String(raw[field]).trim() === "") {
      issues.push(`Missing or empty field: ${field}`);
    }
  }

  const decision = raw.decision;
  if (typeof decision !== "string" || !VALID_DECISIONS.has(decision.trim())) {
    issues.push(`Invalid decision: "${String(decision)}" — must be "Manage locally" or "Refer urgently"`);
  }

  const conf = raw.confidence;
  const confNum = typeof conf === "number" ? conf : parseFloat(String(conf ?? ""));
  if (isNaN(confNum) || confNum < 0 || confNum > 100) {
    issues.push(`Invalid confidence: "${String(conf)}" — must be integer 0–100`);
  } else if (!Number.isInteger(confNum)) {
    issues.push(`Non-integer confidence: ${confNum} — will be rounded`);
  }

  return { valid: issues.length === 0, issues };
}

// ─── Hallucination detection ─────────────────────────────────────────────────
// Extract all numeric tokens from a string
function extractNumbers(text: string): Set<string> {
  return new Set((text.match(/\d+(?:\.\d+)?/g) ?? []).map((n) => parseFloat(n).toString()));
}

function detectHallucinations(aiOutput: Record<string, unknown>, originalInput: string): string[] {
  const inputNumbers = extractNumbers(originalInput);
  const warnings: string[] = [];

  const fieldsToCheck: Array<[string, string]> = [
    ["O", "Objective"],
    ["S", "Subjective"],
    ["A", "Assessment"],
    ["P", "Plan"],
  ];

  for (const [key, label] of fieldsToCheck) {
    const fieldText = String(aiOutput[key] ?? "");
    const fieldNumbers = extractNumbers(fieldText);
    const invented: string[] = [];
    for (const num of fieldNumbers) {
      if (!inputNumbers.has(num)) invented.push(num);
    }
    if (invented.length > 0) {
      warnings.push(`${label} field contains values not in original input: ${invented.join(", ")}`);
    }
  }

  return warnings;
}

// ─── Prompts ─────────────────────────────────────────────────────────────────
const VALIDATION_PROMPT = `You are a medical input validator.
Check if the following text is a valid clinical/medical patient description (symptoms, history, age, gender, or any health concern).
Invalid inputs include: random characters, empty strings, unrelated topics, or pure nonsense.
Return ONLY valid JSON. No explanation. No markdown.
{"valid": true} or {"valid": false}`;

const SOAP_SYSTEM_PROMPT = `You are a clinical triage AI trained on WHO Emergency Triage Assessment and Treatment (ETAT) guidelines.
Output ONLY a JSON object — nothing else.

STRICT OUTPUT RULES:
- Output starts with { and ends with }. No text before or after. No markdown. No code fences. No headings.
- "decision": EXACTLY "Manage locally" OR EXACTLY "Refer urgently" — no other value accepted.
- "confidence": integer 0–100. No decimal. No percent sign. Example: 85
- Every text field: maximum 15 words. Concise clinical language only.
- "red_flags": ONLY flags explicitly present in THIS case. Empty array [] if none.
- NEVER invent or assume data not in the input. If vitals or any data are absent, write "No vitals provided".

CLINICAL TRIAGE CRITERIA — refer urgently if ANY of the following are present:
• SpO2 < 92%
• Respiratory rate > 30/min or < 10/min
• Heart rate > 120/min or < 50/min
• Systolic BP < 90 mmHg
• Temperature > 39.5°C with neck stiffness or rash (meningitis)
• Altered consciousness / AVPU < Alert
• Signs of shock: cold extremities, weak rapid pulse, confusion
• Severe dehydration: sunken eyes, unable to drink, no skin turgor
• Active convulsions or post-ictal state
• Chest pain with radiation / diaphoresis / dyspnea
• Severe abdominal rigidity or peritoneal signs
• qSOFA ≥ 2: RR ≥ 22, altered mentation, SBP ≤ 100 (sepsis risk)
• Pregnancy with bleeding, severe pain, or pre-eclampsia signs
• Pediatric: grunting, severe chest indrawing, unable to feed

MANAGE LOCALLY if:
• Mild fever (<39°C) without danger signs
• Simple URTI without respiratory distress
• Mild diarrhea without dehydration
• Minor wounds, mild pain, stable chronic condition follow-up

EXAMPLE OUTPUT:
{"S":"45M, chest pain 2h, radiating to left arm, diaphoretic.","O":"No vitals provided.","A":"Suspected acute MI.","P":"Aspirin, ECG, IV access, urgent referral.","red_flags":["chest pain radiating to arm","diaphoresis"],"decision":"Refer urgently","confidence":92,"severity":"high"}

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

  // ─── Layer 1: Input Validation Pre-check ─────────────────────────────────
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

  // ─── Layer 2: Main SOAP Analysis ─────────────────────────────────────────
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
    // ─── Layer 3: Final Defense ───────────────────────────────────────────
    req.log.error({ err }, "AI SOAP analysis failed");
    aiResult = {};
  }

  // ─── Layer 3b: Strict JSON field validation ───────────────────────────────
  const structureCheck = validateAIOutput(aiResult);
  if (!structureCheck.valid) {
    req.log.warn({ issues: structureCheck.issues }, "AI output failed field validation");
  }

  // ─── Layer 4: Hallucination Detection ────────────────────────────────────
  const hallucinationWarnings = detectHallucinations(aiResult, symptoms);
  if (hallucinationWarnings.length > 0) {
    req.log.warn({ hallucinationWarnings }, "Potential hallucinations detected in AI output");
  }

  // Map AI output fields → schema, with safe defaults and word caps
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

  const rawConfidence = String(aiResult.confidence ?? "0").replace(/%/g, "").trim();
  const confidence = Math.min(100, Math.max(0, Math.round(parseFloat(rawConfidence) || 0)));

  const severity = ["low", "medium", "high"].includes(String(aiResult.severity))
    ? (String(aiResult.severity) as "low" | "medium" | "high")
    : triageDecision === "refer_immediately"
    ? "high"
    : "low";

  // Store hallucination warnings in summary field (repurposed as validation log)
  const summary = hallucinationWarnings.length > 0
    ? `VALIDATION: ${hallucinationWarnings.join(" | ")}`
    : "";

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
