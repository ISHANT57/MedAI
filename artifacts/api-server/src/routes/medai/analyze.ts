import { Router, type IRouter } from "express";
import { openai } from "@workspace/integrations-openai-ai-server";
import { db, caseRecordsTable } from "@workspace/db";
import { AnalyzeSymptomsBody, AnalyzeSymptomsResponse } from "@workspace/api-zod";

const router: IRouter = Router();

router.post("/medai/analyze-symptoms", async (req, res): Promise<void> => {
  const parsed = AnalyzeSymptomsBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { symptoms, patientId } = parsed.data;

  const systemPrompt = `You are a clinical decision support AI for first-contact healthcare workers in resource-constrained settings. Analyze the patient description and produce a structured SOAP note with a triage decision.

Respond ONLY with valid JSON in this exact structure:
{
  "subjective": "string — Patient's reported symptoms and history",
  "objective": "string — Observable findings and vital signs (infer from context)",
  "assessment": "string — Clinical assessment and likely diagnosis",
  "plan": "string — Recommended treatment plan and next steps",
  "triageDecision": "refer_immediately" | "urgent_care" | "routine_care" | "self_care",
  "confidence": number (0-100),
  "redFlags": ["array of specific red flag warnings, each as a short string"],
  "summary": "One sentence clinical summary"
}

Triage decision criteria:
- refer_immediately: Life-threatening, needs emergency care NOW
- urgent_care: Serious, needs care within hours
- routine_care: Needs medical attention within days
- self_care: Can be managed at home with guidance

Be clinically rigorous. Include specific red flags like "SpO2 < 92%", "High fever with altered consciousness" etc. Confidence should reflect diagnostic certainty.`;

  const response = await openai.chat.completions.create({
    model: "gpt-5.4",
    max_completion_tokens: 2048,
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: `Patient: ${symptoms}` },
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

  const [record] = await db
    .insert(caseRecordsTable)
    .values({
      patientId: patientId ?? null,
      symptoms,
      subjective: String(aiResult.subjective ?? ""),
      objective: String(aiResult.objective ?? ""),
      assessment: String(aiResult.assessment ?? ""),
      plan: String(aiResult.plan ?? ""),
      triageDecision: String(aiResult.triageDecision ?? "routine_care"),
      confidence: Number(aiResult.confidence ?? 70),
      redFlags: (Array.isArray(aiResult.redFlags) ? aiResult.redFlags : []) as string[],
      summary: String(aiResult.summary ?? ""),
    })
    .returning();

  const result = AnalyzeSymptomsResponse.parse({
    ...record,
    createdAt: record.createdAt.toISOString(),
  });

  res.json(result);
});

export default router;
