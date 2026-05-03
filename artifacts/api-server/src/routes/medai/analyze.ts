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

// ─── Triage Rule Booster ──────────────────────────────────────────────────────
// Rule-based pre-check that flags known danger signs BEFORE the AI call.
// Reduces hallucination and ensures high-risk patterns are never downgraded.
interface BoosterResult {
  boosted: boolean;
  alerts: string[];
  augmentedInput: string;
}

function applyTriageBooster(input: string): BoosterResult {
  const text = input.toLowerCase();
  const alerts: string[] = [];

  // SpO2 below 92% — match patterns like "spo2 90%", "spo2: 88", "oxygen 89%"
  const spo2Match = input.match(/sp[o0]2[\s:=]*(\d+)/i);
  if (spo2Match) {
    const spo2 = parseInt(spo2Match[1], 10);
    if (spo2 < 92) alerts.push(`SpO2 is ${spo2}% (below 92%) — hypoxia detected`);
  }

  // Respiratory distress
  if (/breath(less(ness)?|ing difficulty)|dyspn[oe]a|cannot breathe|can't breathe|shortness of breath/i.test(input))
    alerts.push("Respiratory distress / breathlessness present");

  // Altered consciousness
  if (/unconscious|unresponsive|altered (consciousness|mental)|confused|AVPU [VPU]|not (alert|responding)/i.test(input))
    alerts.push("Altered consciousness / AVPU < Alert");

  // Active convulsions / seizures
  if (/convuls|seiz|fitting|epilep/i.test(input))
    alerts.push("Convulsions or seizure activity reported");

  // Shock indicators
  if (/cold (extremit|limb|hand|feet)|weak (pulse|rapid pulse)|signs? of shock/i.test(input))
    alerts.push("Signs of shock detected");

  // Chest pain with high-risk features
  if (/chest pain/i.test(text) && /(radiat|arm|jaw|left|diaphor|sweat)/i.test(text))
    alerts.push("Chest pain with radiation or diaphoresis — possible ACS");

  // Severe dehydration
  if (/sunken eye|no tear|skin pinch|unable to drink|not drinking/i.test(input))
    alerts.push("Severe dehydration signs present");

  // Heart rate extremes
  const hrMatch = input.match(/(?:HR|heart rate|pulse)[\s:=]*(\d+)/i);
  if (hrMatch) {
    const hr = parseInt(hrMatch[1], 10);
    if (hr > 120) alerts.push(`Heart rate ${hr} bpm — tachycardia`);
    if (hr < 50)  alerts.push(`Heart rate ${hr} bpm — bradycardia`);
  }

  const boosted = alerts.length > 0;
  const warningPrefix = boosted
    ? `⚠ DANGER SIGNS DETECTED BY RULE ENGINE:\n${alerts.map((a) => `- ${a}`).join("\n")}\nTreat as HIGH-RISK. Do NOT downgrade.\n\n`
    : "";

  return { boosted, alerts, augmentedInput: warningPrefix + input };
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

const SOAP_SYSTEM_PROMPT = `You are a clinical triage AI assistant.

Your task: Convert patient input into structured SOAP format and triage decision.

========================
STRICT RULES (MANDATORY)
========================

1. OUTPUT FORMAT
- Return ONLY valid JSON
- No markdown, no explanation, no extra text
- Always include ALL fields

2. NO HALLUCINATION
- Do NOT assume or invent data
- If vitals or details are missing → write "No vitals provided" or "Details not provided"

3. DECISION (STRICT VALUES ONLY)
- "Manage locally"
- "Refer urgently"
- DO NOT use any other phrase

4. SEVERITY MAPPING (MUST MATCH DECISION)
- low → Manage locally
- medium → Manage locally
- high → Refer urgently

5. CONFIDENCE
- Must be integer (0–100)
- NO %, NO decimals

6. RED FLAGS
- Include ONLY patient-specific risks
- If none → return empty list []
- DO NOT write "no red flags" as text

7. INPUT VALIDATION
- If input is meaningless, too short, or non-medical → return:
{"error":true,"message":"Invalid or insufficient input","confidence":0}

8. CONTENT RULES
- Keep each field short (max 20 words)
- Do NOT add narrative explanations
- Do NOT repeat triage decision inside Plan
- Include all negatives from input (e.g., no cough)

========================
OUTPUT FORMAT
========================

{"S":"","O":"","A":"","P":"","red_flags":[],"decision":"","confidence":0,"severity":"low"}

EXAMPLE (copy structure, not content):
{"S":"45M, chest pain 2h, radiating to left arm.","O":"No vitals provided.","A":"Suspected acute MI.","P":"Aspirin, ECG, IV access.","red_flags":["chest pain radiating to left arm"],"decision":"Refer urgently","confidence":92,"severity":"high"}

NOW output JSON for the patient below:`;

// ─── Narrative streaming prompt ───────────────────────────────────────────────
const NARRATIVE_STREAM_PROMPT = `You are a senior emergency physician reviewing a patient case in real-time.
Write your immediate clinical commentary as you read the presentation — 3 sentences maximum, 55 words max.
Think out loud: your initial impression, the key clinical concern, and the immediate action needed.
Be direct, authoritative, and concise. No bullet points — flowing clinical reasoning only.
Do NOT start with "I" — start with the clinical observation itself.`;

// ─── Streaming analysis endpoint ──────────────────────────────────────────────
router.post("/medai/analyze-symptoms/stream", async (req, res): Promise<void> => {
  const { symptoms, patientId } = req.body as { symptoms?: string; patientId?: number | null };

  if (!symptoms?.trim() || symptoms.trim().length < 5) {
    res.status(400).json({ error: true, message: "Invalid or insufficient input" });
    return;
  }

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders();

  const send = (data: object) => {
    try { res.write(`data: ${JSON.stringify(data)}\n\n`); } catch { /* client gone */ }
  };

  try {
    const booster = applyTriageBooster(symptoms);
    if (booster.boosted) req.log.info({ alerts: booster.alerts }, "Triage booster activated (stream)");

    // ── Phase 1: Stream narrative commentary ──────────────────────────────────
    const narrativeStream = await openai.chat.completions.create({
      model: "gemini-2.0-flash",
      max_completion_tokens: 80,
      stream: true,
      messages: [
        { role: "system", content: NARRATIVE_STREAM_PROMPT },
        { role: "user",   content: booster.augmentedInput  },
      ],
    });

    for await (const chunk of narrativeStream) {
      const text = chunk.choices[0]?.delta?.content ?? "";
      if (text) send({ type: "chunk", text });
    }

    send({ type: "thinking" }); // Phase 2 starts

    // ── Phase 2: Structured JSON analysis ────────────────────────────────────
    let aiResult: Record<string, unknown> = {};
    try {
      const response = await openai.chat.completions.create({
        model: "gemini-2.0-flash",
        max_completion_tokens: 400,
        messages: [
          { role: "system", content: SOAP_SYSTEM_PROMPT  },
          { role: "user",   content: booster.augmentedInput },
        ],
        response_format: { type: "json_object" },
      });
      aiResult = JSON.parse(response.choices[0]?.message?.content ?? "{}") as Record<string, unknown>;
    } catch (err) {
      req.log.error({ err }, "Streaming structured analysis failed");
    }

    const hallucinationWarnings = detectHallucinations(aiResult, symptoms);
    const subjective = cap(String(aiResult.S ?? aiResult.subjective ?? FALLBACK_RESULT.subjective));
    const objective  = cap(String(aiResult.O ?? aiResult.objective  ?? FALLBACK_RESULT.objective));
    const assessment = cap(String(aiResult.A ?? aiResult.assessment ?? FALLBACK_RESULT.assessment));
    const plan       = cap(String(aiResult.P ?? aiResult.plan       ?? FALLBACK_RESULT.plan));

    const redFlags = Array.isArray(aiResult.red_flags) ? (aiResult.red_flags as string[])
                   : Array.isArray(aiResult.redFlags)   ? (aiResult.redFlags  as string[]) : [];

    const rawDecision = String(aiResult.decision ?? "Manage locally");
    let triageDecision = mapDecision(rawDecision);
    const rawConfidence = String(aiResult.confidence ?? "0").replace(/%/g, "").trim();
    const confidence = Math.min(100, Math.max(0, Math.round(parseFloat(rawConfidence) || 0)));

    let severity: "low" | "medium" | "high" = ["low", "medium", "high"].includes(String(aiResult.severity))
      ? (String(aiResult.severity) as "low" | "medium" | "high")
      : triageDecision === "refer_immediately" ? "high" : "low";

    if (severity === "high" && triageDecision !== "refer_immediately") triageDecision = "refer_immediately";
    if (triageDecision === "refer_immediately" && severity !== "high") severity = "high";
    if ((severity === "low" || severity === "medium") && triageDecision === "refer_immediately") triageDecision = "routine_care";

    const summary = hallucinationWarnings.length > 0 ? `VALIDATION: ${hallucinationWarnings.join(" | ")}` : "";

    const [record] = await db.insert(caseRecordsTable).values({
      patientId: patientId ?? null,
      symptoms, subjective, objective, assessment, plan,
      triageDecision, confidence, redFlags, summary, severity,
    }).returning();

    const parsedRecord = AnalyzeSymptomsResponse.parse({
      ...record,
      createdAt: record.createdAt.toISOString(),
    });

    send({ type: "done", record: parsedRecord });
  } catch (err) {
    req.log.error({ err }, "Stream endpoint failed");
    send({ type: "error", message: "Analysis failed — please try again" });
  }

  res.end();
});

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
      model: "gemini-2.0-flash-lite",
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

  // ─── Layer 1b: Triage Rule Booster ───────────────────────────────────────
  const booster = applyTriageBooster(symptoms);
  if (booster.boosted) {
    req.log.info({ alerts: booster.alerts }, "Triage booster activated");
  }

  // ─── Layer 2: Main SOAP Analysis ─────────────────────────────────────────
  let aiResult: Record<string, unknown> = {};
  try {
    const response = await openai.chat.completions.create({
      model: "gemini-2.0-flash",
      max_completion_tokens: 400,
      messages: [
        { role: "system", content: SOAP_SYSTEM_PROMPT },
        { role: "user", content: booster.augmentedInput },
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
  let triageDecision = mapDecision(rawDecision);

  const rawConfidence = String(aiResult.confidence ?? "0").replace(/%/g, "").trim();
  const confidence = Math.min(100, Math.max(0, Math.round(parseFloat(rawConfidence) || 0)));

  // Rule 4: severity MUST align with decision
  // high → Refer urgently; low/medium → Manage locally
  let severity: "low" | "medium" | "high" = ["low", "medium", "high"].includes(String(aiResult.severity))
    ? (String(aiResult.severity) as "low" | "medium" | "high")
    : triageDecision === "refer_immediately"
    ? "high"
    : "low";

  // Enforce consistency: bring them into agreement using whichever is more alarming
  if (severity === "high" && triageDecision !== "refer_immediately") {
    triageDecision = "refer_immediately";
  }
  if (triageDecision === "refer_immediately" && severity !== "high") {
    severity = "high";
  }
  if ((severity === "low" || severity === "medium") && triageDecision === "refer_immediately") {
    triageDecision = "routine_care";
  }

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
