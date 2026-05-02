import { useState } from "react";
import { useCheckPrescription } from "@workspace/api-client-react";
import {
  Pill, ShieldCheck, ShieldAlert, AlertTriangle,
  CheckCircle2, FlaskConical, Loader2, ArrowRightLeft,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { PageHeader } from "@/components/page-header";

// ─── Severity config ──────────────────────────────────────────────────────────
const SEVERITY_STYLES = {
  high:   {
    card:  "border-l-4 border-l-red-500 bg-red-50 border border-red-200",
    text:  "text-red-700",
    badge: "bg-red-100 text-red-700 border border-red-300",
    icon:  "text-red-600",
    accent:"bg-red-100",
  },
  medium: {
    card:  "border-l-4 border-l-amber-500 bg-amber-50 border border-amber-200",
    text:  "text-amber-700",
    badge: "bg-amber-100 text-amber-700 border border-amber-300",
    icon:  "text-amber-600",
    accent:"bg-amber-100",
  },
  low:    {
    card:  "border-l-4 border-l-green-500 bg-green-50 border border-green-200",
    text:  "text-green-700",
    badge: "bg-green-100 text-green-700 border border-green-300",
    icon:  "text-green-600",
    accent:"bg-green-100",
  },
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

const DEMO_CASES = [
  { label: "Safe List",        tag: "safe",      tagStyle: "bg-green-100 text-green-700", text: "Metformin 500mg BD\nAmlodipine 5mg OD\nOmeprazole 20mg OD" },
  { label: "Aspirin + Warfarin", tag: "high risk", tagStyle: "bg-red-100 text-red-700",   text: "Aspirin 75mg OD\nWarfarin 5mg OD\nAtorvastatin 20mg OD" },
  { label: "Duplicate NSAIDs", tag: "duplicate", tagStyle: "bg-amber-100 text-amber-700", text: "Ibuprofen 400mg TDS\nDiclofenac 50mg BD\nParacetamol 1g QID" },
  { label: "Overdose Risk",    tag: "overdose",  tagStyle: "bg-red-100 text-red-700",     text: "Paracetamol 1g QID\nCo-codamol 30/500 QID\nNight Nurse (paracetamol 1g) OD" },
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
    <div className="p-6 max-w-4xl mx-auto w-full space-y-6">
      <PageHeader
        icon={<Pill />}
        iconGradient="from-emerald-400 to-teal-600"
        title="Prescription Safety Checker"
        description="Detect duplicate ingredients, overdose risks, drug interactions, and contraindications before prescribing."
        badge={{ label: "Safety Check", color: "green" }}
      />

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
              className="flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium hover:bg-muted hover:shadow-sm transition-all disabled:opacity-50 active:scale-95"
            >
              <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${demo.tagStyle}`}>{demo.tag}</span>
              {demo.label}
            </button>
          ))}
        </div>
      </div>

      {/* Input card */}
      <Card className="rounded-2xl shadow-sm">
        <CardHeader>
          <CardTitle className="text-base">Medication List</CardTitle>
          <CardDescription className="text-sm">
            Enter all medications with doses and frequencies. One per line for best results.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Textarea
            placeholder={"e.g.\nAspirin 75mg OD\nIbuprofen 400mg TDS\nWarfarin 5mg OD\nOmeprazole 20mg BD"}
            className="min-h-[180px] font-mono text-sm rounded-xl"
            value={prescription}
            onChange={(e) => setPrescription(e.target.value)}
          />
          <Button
            onClick={() => handleCheck()}
            disabled={!prescription.trim() || checkMutation.isPending}
            className="w-full sm:w-auto rounded-xl gap-2 active:scale-95 transition-transform"
          >
            {checkMutation.isPending ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" /> Checking Safety...
              </>
            ) : (
              "Check Prescription"
            )}
          </Button>
        </CardContent>
      </Card>

      {/* Loading */}
      {checkMutation.isPending && (
        <Card className="bg-muted/50 border-dashed rounded-2xl">
          <CardContent className="p-12 flex flex-col items-center justify-center text-muted-foreground gap-4">
            <div className="relative">
              <Loader2 className="w-10 h-10 animate-spin text-primary/50" />
            </div>
            <div className="text-center">
              <p className="font-medium text-sm">Scanning medications for interactions and risks...</p>
              <p className="text-xs mt-1">Running pharmacological safety analysis</p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Results */}
      {result && !checkMutation.isPending && (
        <div className="space-y-4 animate-in fade-in slide-in-from-bottom-4">

          {/* Verdict card */}
          <Card className={`rounded-2xl shadow-md border-2 ${result.safe ? "border-green-300 bg-gradient-to-r from-green-50 to-emerald-50" : "border-red-300 bg-gradient-to-r from-red-50 to-rose-50"}`}>
            <CardContent className="p-5 flex items-start gap-5">
              <div className={`w-12 h-12 rounded-2xl flex items-center justify-center flex-shrink-0 shadow-sm ${result.safe ? "bg-green-100" : "bg-red-100"}`}>
                {result.safe
                  ? <ShieldCheck className="w-7 h-7 text-green-600" />
                  : <ShieldAlert className="w-7 h-7 text-red-600" />
                }
              </div>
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
                <p className="text-sm mt-1 text-muted-foreground leading-snug">{result.adviceSummary}</p>
              </div>
            </CardContent>
          </Card>

          {/* Issue list */}
          {result.warnings && result.warnings.length > 0 && (
            <div className="space-y-3">
              <h2 className="text-xs font-bold uppercase tracking-widest text-muted-foreground px-1">
                {result.warnings.length} Issue{result.warnings.length !== 1 ? "s" : ""} Found
              </h2>
              {result.warnings.map(
                (w: { type: string; severity: string; message: string; description?: string; medicines?: string[]; alternative?: string }, i: number) => {
                  const cfg = SEVERITY_STYLES[w.severity as keyof typeof SEVERITY_STYLES] ?? SEVERITY_STYLES.low;
                  return (
                    <Card key={i} className={`rounded-2xl shadow-sm hover:shadow-md transition-shadow ${cfg.card}`}>
                      <CardContent className="p-4">
                        <div className="flex items-start justify-between gap-4 flex-wrap">
                          <div className={`flex items-center gap-2 ${cfg.text}`}>
                            <div className={`p-1 rounded-lg ${cfg.accent}`}>
                              <AlertTriangle className="w-3.5 h-3.5" />
                            </div>
                            <span className="font-bold text-sm">
                              {TYPE_LABELS[w.type] ?? w.type}
                            </span>
                          </div>
                          <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${cfg.badge}`}>
                            {w.severity} severity
                          </span>
                        </div>
                        <p className={`text-sm mt-2.5 leading-relaxed ${cfg.text}`}>{w.description ?? w.message}</p>
                        {w.medicines && w.medicines.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 mt-2">
                            {w.medicines.map((m, mi) => (
                              <span key={mi} className={`text-[11px] font-mono font-medium px-2 py-0.5 rounded-md ${cfg.accent} ${cfg.text}`}>
                                {m}
                              </span>
                            ))}
                          </div>
                        )}
                        {w.alternative && (
                          <div className="mt-3 flex items-start gap-2 rounded-lg border border-green-300 bg-green-50 px-3 py-2">
                            <ArrowRightLeft className="w-3.5 h-3.5 mt-0.5 flex-shrink-0 text-green-600" />
                            <div>
                              <p className="text-[11px] font-bold uppercase tracking-wider text-green-600 mb-0.5">Safer Alternative</p>
                              <p className="text-xs text-green-800 font-medium leading-snug">{w.alternative}</p>
                            </div>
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
            <Card className="rounded-2xl border-green-300 bg-gradient-to-r from-green-50 to-emerald-50 shadow-sm">
              <CardContent className="p-5 flex items-center gap-3 text-green-700">
                <div className="w-8 h-8 rounded-xl bg-green-100 flex items-center justify-center flex-shrink-0">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <p className="text-sm font-semibold">
                  No interactions, duplications, or overdose risks identified. Safe to prescribe.
                </p>
              </CardContent>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
