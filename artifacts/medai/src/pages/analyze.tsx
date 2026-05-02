import { useState } from "react";
import { useAnalyzeSymptoms } from "@workspace/api-client-react";
import { Stethoscope, AlertTriangle, ShieldAlert, CheckCircle2, FlaskConical } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";

// ─── Severity → explicit color classes ───────────────────────────────────────
const SEVERITY_STYLES = {
  high:   { badge: "bg-red-100 text-red-700 border border-red-300 font-semibold",   label: "High Risk"   },
  medium: { badge: "bg-amber-100 text-amber-700 border border-amber-300 font-semibold", label: "Medium Risk" },
  low:    { badge: "bg-green-100 text-green-700 border border-green-300 font-semibold", label: "Low Risk"    },
};

const TRIAGE_CONFIG: Record<string, { label: string; color: string; text: string }> = {
  refer_immediately: { label: "Refer urgently", color: "border-red-400 bg-red-50",     text: "text-red-700"   },
  urgent_care:       { label: "Refer urgently", color: "border-red-400 bg-red-50",     text: "text-red-700"   },
  routine_care:      { label: "Manage locally", color: "border-green-400 bg-green-50", text: "text-green-700" },
  self_care:         { label: "Manage locally", color: "border-green-400 bg-green-50", text: "text-green-700" },
};

// ─── One-click demo cases ─────────────────────────────────────────────────────
const DEMO_CASES = [
  {
    label: "Viral Fever",
    tag: "low",
    tagStyle: "bg-green-100 text-green-700",
    text: "25-year-old female. Mild fever for 1 day. No cough, no difficulty breathing, no vomiting. Eating and drinking normally.",
  },
  {
    label: "Chest Pain",
    tag: "urgent",
    tagStyle: "bg-red-100 text-red-700",
    text: "52-year-old male. Severe central chest pain for 2 hours, radiating to left arm. Diaphoretic and nauseated. Known hypertensive.",
  },
  {
    label: "Child Dehydration",
    tag: "urgent",
    tagStyle: "bg-red-100 text-red-700",
    text: "3-year-old child. Vomiting and diarrhea for 2 days. Lethargic, sunken eyes, no tears when crying, skin pinch very slow to return.",
  },
  {
    label: "Mild URTI",
    tag: "low",
    tagStyle: "bg-green-100 text-green-700",
    text: "30-year-old male. Runny nose and mild sore throat for 2 days. No fever. No difficulty breathing. No known allergies.",
  },
];

// ─── Hallucination detection ──────────────────────────────────────────────────
function extractNumbers(text: string): Set<string> {
  return new Set((text.match(/\d+(?:\.\d+)?/g) ?? []).map((n) => parseFloat(n).toString()));
}
function fieldHasInventedData(fieldText: string, inputText: string): boolean {
  const inputNums = extractNumbers(inputText);
  for (const num of extractNumbers(fieldText)) {
    if (!inputNums.has(num)) return true;
  }
  return false;
}

const SOAP_FIELDS = [
  { key: "subjective" as const, label: "S — Subjective" },
  { key: "objective"  as const, label: "O — Objective"  },
  { key: "assessment" as const, label: "A — Assessment"  },
  { key: "plan"       as const, label: "P — Plan"        },
];

export default function AnalyzePage() {
  const [symptoms, setSymptoms] = useState("");
  const analyzeMutation = useAnalyzeSymptoms();

  const handleAnalyze = (text?: string) => {
    const input = text ?? symptoms;
    if (!input.trim()) return;
    if (text) setSymptoms(text);
    analyzeMutation.mutate({ data: { symptoms: input } });
  };

  const result = analyzeMutation.data;
  const triageCfg = result ? (TRIAGE_CONFIG[result.triageDecision] ?? TRIAGE_CONFIG.routine_care) : null;
  const severityStyle = result ? (SEVERITY_STYLES[result.severity as keyof typeof SEVERITY_STYLES] ?? SEVERITY_STYLES.low) : null;

  const suspiciousFields = result
    ? SOAP_FIELDS.filter((f) => fieldHasInventedData(result[f.key] ?? "", symptoms))
    : [];
  const backendWarnings =
    result?.summary?.startsWith("VALIDATION:") ? result.summary.replace("VALIDATION:", "").trim() : null;
  const hasWarnings = suspiciousFields.length > 0 || !!backendWarnings;

  return (
    <div className="p-8 max-w-5xl mx-auto w-full space-y-6">
      <div>
        <h1 className="text-3xl font-bold flex items-center gap-2">
          <Stethoscope className="w-8 h-8 text-primary" />
          AI Case Builder
        </h1>
        <p className="text-muted-foreground mt-2">
          Generate structured clinical SOAP notes and triage decisions from free-text symptoms.
        </p>
      </div>

      {/* Demo cases */}
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2 flex items-center gap-1.5">
          <FlaskConical className="w-3.5 h-3.5" /> Demo cases — click to load
        </p>
        <div className="flex flex-wrap gap-2">
          {DEMO_CASES.map((demo) => (
            <button
              key={demo.label}
              onClick={() => handleAnalyze(demo.text)}
              disabled={analyzeMutation.isPending}
              className="flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium hover:bg-muted transition-colors disabled:opacity-50"
            >
              <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${demo.tagStyle}`}>
                {demo.tag}
              </span>
              {demo.label}
            </button>
          ))}
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Patient Presentation</CardTitle>
          <CardDescription>
            Enter patient demographics, history, and current symptoms. Be as specific as possible.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Textarea
            placeholder="e.g. 45M presenting with breathlessness for 2 days, accompanied by fever of 39°C. Known diabetic. SpO2 reading at 94%."
            className="min-h-[150px] font-mono text-sm"
            value={symptoms}
            onChange={(e) => setSymptoms(e.target.value)}
          />
          <Button
            onClick={() => handleAnalyze()}
            disabled={!symptoms.trim() || analyzeMutation.isPending}
            className="w-full sm:w-auto"
          >
            {analyzeMutation.isPending ? "Analyzing Case..." : "Analyze Case"}
          </Button>
        </CardContent>
      </Card>

      {analyzeMutation.isPending && (
        <Card className="bg-muted border-none">
          <CardContent className="p-12 flex flex-col items-center justify-center text-muted-foreground">
            <Stethoscope className="w-12 h-12 mb-4 animate-bounce text-primary/40" />
            <p className="font-medium">Synthesizing clinical findings...</p>
            <p className="text-sm mt-1">Running validation and SOAP analysis</p>
          </CardContent>
        </Card>
      )}

      {result && !analyzeMutation.isPending && (
        <div className="space-y-4 animate-in fade-in slide-in-from-bottom-4">

          {/* Validation banner */}
          {hasWarnings ? (
            <div className="flex items-start gap-3 rounded-lg border border-amber-400 bg-amber-50 px-4 py-3 text-sm text-amber-800">
              <ShieldAlert className="w-4 h-4 mt-0.5 shrink-0 text-amber-600" />
              <div>
                <p className="font-semibold">Validation warning</p>
                <p className="mt-0.5">
                  {suspiciousFields.length > 0
                    ? `${suspiciousFields.map((f) => f.label).join(", ")} may contain values not present in the original input. Review before use.`
                    : backendWarnings}
                </p>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2 rounded-lg border border-green-300 bg-green-50 px-4 py-2.5 text-sm text-green-700">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Output validated — no invented data detected.</span>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* SOAP Note */}
            <div className="md:col-span-2">
              <Card>
                <CardHeader className="pb-3 border-b">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <CardTitle>SOAP Note</CardTitle>
                    <div className="flex items-center gap-2">
                      {severityStyle && (
                        <span className={`rounded-full px-2.5 py-0.5 text-xs ${severityStyle.badge}`}>
                          {severityStyle.label}
                        </span>
                      )}
                      <span className="rounded-full px-2.5 py-0.5 text-xs bg-muted text-muted-foreground border font-mono">
                        Confidence: {result.confidence}
                      </span>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="pt-6 space-y-5">
                  {SOAP_FIELDS.map(({ key, label }) => {
                    const isSuspicious = suspiciousFields.some((f) => f.key === key);
                    return (
                      <div
                        key={key}
                        className={`rounded-md p-3 -mx-1 transition-colors ${
                          isSuspicious ? "bg-amber-50 border border-amber-300" : ""
                        }`}
                      >
                        <h3 className="font-semibold text-xs uppercase tracking-wider text-muted-foreground mb-1.5 flex items-center gap-1.5">
                          {label}
                          {isSuspicious && (
                            <span className="inline-flex items-center gap-1 text-amber-600 normal-case tracking-normal font-medium text-[10px]">
                              <AlertTriangle className="w-3 h-3" /> possible invented data
                            </span>
                          )}
                        </h3>
                        <p className="text-sm leading-relaxed">{result[key]}</p>
                      </div>
                    );
                  })}
                </CardContent>
              </Card>
            </div>

            {/* Sidebar: Triage + Red Flags */}
            <div className="space-y-4">
              {triageCfg && (
                <Card className={`border-2 ${triageCfg.color}`}>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-xs text-muted-foreground uppercase tracking-wider">
                      Triage Decision
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className={`text-xl font-bold ${triageCfg.text}`}>{triageCfg.label}</p>
                  </CardContent>
                </Card>
              )}

              {result.redFlags && result.redFlags.length > 0 ? (
                <Card className="border-red-300">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm flex items-center gap-2 text-red-700">
                      <AlertTriangle className="w-4 h-4" />
                      Red Flags ({result.redFlags.length})
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <ul className="list-disc pl-4 space-y-1.5 text-sm text-red-700 font-medium">
                      {result.redFlags.map((flag: string, i: number) => (
                        <li key={i}>{flag}</li>
                      ))}
                    </ul>
                  </CardContent>
                </Card>
              ) : (
                <Card className="border-green-300 bg-green-50">
                  <CardContent className="p-4 text-sm text-green-700 font-medium">
                    No red flags identified.
                  </CardContent>
                </Card>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
