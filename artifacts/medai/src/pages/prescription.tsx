import { useState } from "react";
import { useCheckPrescription } from "@workspace/api-client-react";
import { Pill, ShieldCheck, ShieldAlert, AlertTriangle, CheckCircle2, FlaskConical } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";

// ─── Severity → explicit color classes ───────────────────────────────────────
const SEVERITY_STYLES = {
  high:   { card: "bg-red-50 border-red-400",     text: "text-red-700",     badge: "bg-red-100 text-red-700 border border-red-300"     },
  medium: { card: "bg-amber-50 border-amber-400",  text: "text-amber-700",   badge: "bg-amber-100 text-amber-700 border border-amber-300" },
  low:    { card: "bg-green-50 border-green-300",  text: "text-green-700",   badge: "bg-green-100 text-green-700 border border-green-300" },
};

const OVERALL_SEVERITY_STYLES = {
  high:   { label: "High Risk",   style: "bg-red-100 text-red-700 border border-red-300"       },
  medium: { label: "Medium Risk", style: "bg-amber-100 text-amber-700 border border-amber-300" },
  low:    { label: "Low Risk",    style: "bg-green-100 text-green-700 border border-green-300"  },
};

const TYPE_LABELS: Record<string, string> = {
  duplicate:        "Duplicate Ingredient",
  overdose:         "Overdose Risk",
  interaction:      "Drug Interaction",
  contraindication: "Contraindication",
  general:          "General Warning",
};

// ─── One-click demo cases ─────────────────────────────────────────────────────
const DEMO_CASES = [
  {
    label: "Safe List",
    tag: "safe",
    tagStyle: "bg-green-100 text-green-700",
    text: "Metformin 500mg BD\nAmlodipine 5mg OD\nOmeprazole 20mg OD",
  },
  {
    label: "Aspirin + Warfarin",
    tag: "high risk",
    tagStyle: "bg-red-100 text-red-700",
    text: "Aspirin 75mg OD\nWarfarin 5mg OD\nAtorvastatin 20mg OD",
  },
  {
    label: "Duplicate NSAIDs",
    tag: "duplicate",
    tagStyle: "bg-amber-100 text-amber-700",
    text: "Ibuprofen 400mg TDS\nDiclofenac 50mg BD\nParacetamol 1g QID",
  },
  {
    label: "Overdose Risk",
    tag: "overdose",
    tagStyle: "bg-red-100 text-red-700",
    text: "Paracetamol 1g QID\nCo-codamol 30/500 QID\nNight Nurse (paracetamol 1g) OD",
  },
];

export default function PrescriptionPage() {
  const [prescription, setPrescription] = useState("");
  const checkMutation = useCheckPrescription();

  const handleCheck = (text?: string) => {
    const input = text ?? prescription;
    if (!input.trim()) return;
    if (text) setPrescription(text);
    checkMutation.mutate({ data: { prescription: input } });
  };

  const result = checkMutation.data;
  const overallSev = result
    ? (OVERALL_SEVERITY_STYLES[result.severity as keyof typeof OVERALL_SEVERITY_STYLES] ?? OVERALL_SEVERITY_STYLES.low)
    : null;

  return (
    <div className="p-8 max-w-4xl mx-auto w-full space-y-6">
      <div>
        <h1 className="text-3xl font-bold flex items-center gap-2">
          <Pill className="w-8 h-8 text-primary" />
          Prescription Safety Checker
        </h1>
        <p className="text-muted-foreground mt-2">
          Detect duplicate ingredients, overdose risks, drug interactions, and contraindications before prescribing.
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
              onClick={() => handleCheck(demo.text)}
              disabled={checkMutation.isPending}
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
          <CardTitle>Medication List</CardTitle>
          <CardDescription>
            Enter all medications with doses and frequencies. One per line for best results.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Textarea
            placeholder={"e.g.\nAspirin 75mg OD\nIbuprofen 400mg TDS\nWarfarin 5mg OD\nOmeprazole 20mg BD"}
            className="min-h-[180px] font-mono text-sm"
            value={prescription}
            onChange={(e) => setPrescription(e.target.value)}
          />
          <Button
            onClick={() => handleCheck()}
            disabled={!prescription.trim() || checkMutation.isPending}
            className="w-full sm:w-auto"
          >
            {checkMutation.isPending ? "Checking Safety..." : "Check Prescription"}
          </Button>
        </CardContent>
      </Card>

      {checkMutation.isPending && (
        <Card className="bg-muted border-none">
          <CardContent className="p-12 flex flex-col items-center justify-center text-muted-foreground">
            <Pill className="w-12 h-12 mb-4 animate-bounce text-primary/40" />
            <p className="font-medium">Scanning medications for interactions and risks...</p>
            <p className="text-sm mt-1">Running validation and safety analysis</p>
          </CardContent>
        </Card>
      )}

      {result && !checkMutation.isPending && (
        <div className="space-y-4 animate-in fade-in slide-in-from-bottom-4">
          {/* Overall verdict */}
          <Card className={`border-2 ${result.safe ? "border-green-400 bg-green-50" : "border-red-400 bg-red-50"}`}>
            <CardContent className="p-5 flex items-start gap-4">
              {result.safe
                ? <ShieldCheck className="w-10 h-10 text-green-600 flex-shrink-0 mt-0.5" />
                : <ShieldAlert className="w-10 h-10 text-red-600 flex-shrink-0 mt-0.5" />
              }
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <p className={`text-lg font-bold ${result.safe ? "text-green-700" : "text-red-700"}`}>
                    {result.safe ? "Prescription Appears Safe" : "Safety Issues Detected"}
                  </p>
                  {overallSev && (
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${overallSev.style}`}>
                      {overallSev.label}
                    </span>
                  )}
                </div>
                <p className="text-sm mt-1 text-muted-foreground">{result.adviceSummary}</p>
              </div>
            </CardContent>
          </Card>

          {/* Issue list */}
          {result.warnings && result.warnings.length > 0 && (
            <div className="space-y-3">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                {result.warnings.length} Issue{result.warnings.length !== 1 ? "s" : ""} Found
              </h2>
              {result.warnings.map(
                (w: { type: string; severity: string; message: string; medicines: string[] }, i: number) => {
                  const cfg = SEVERITY_STYLES[w.severity as keyof typeof SEVERITY_STYLES] ?? SEVERITY_STYLES.low;
                  return (
                    <Card key={i} className={`border ${cfg.card}`}>
                      <CardContent className="p-4">
                        <div className="flex items-start justify-between gap-4 flex-wrap">
                          <div className={`flex items-center gap-2 ${cfg.text}`}>
                            <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                            <span className="font-semibold text-sm">
                              {TYPE_LABELS[w.type] ?? w.type}
                            </span>
                          </div>
                          <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${cfg.badge}`}>
                            {w.severity} severity
                          </span>
                        </div>
                        <p className={`text-sm mt-2 leading-snug ${cfg.text}`}>{w.message}</p>
                        {w.medicines && w.medicines.length > 0 && (
                          <div className="mt-3 flex flex-wrap gap-2">
                            {w.medicines.map((m: string, mi: number) => (
                              <span key={mi} className="text-xs font-mono bg-background/60 border rounded px-2 py-0.5">
                                {m}
                              </span>
                            ))}
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  );
                }
              )}
            </div>
          )}

          {result.safe && (!result.warnings || result.warnings.length === 0) && (
            <Card className="border-green-300 bg-green-50">
              <CardContent className="p-5 flex items-center gap-3 text-green-700">
                <CheckCircle2 className="w-6 h-6 flex-shrink-0" />
                <p className="text-sm font-medium">
                  No interactions, duplications, or overdose risks identified.
                </p>
              </CardContent>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
