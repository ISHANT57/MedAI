import { useState } from "react";
import { useCheckPrescription } from "@workspace/api-client-react";
import { Pill, ShieldCheck, ShieldAlert, AlertTriangle, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

const SEVERITY_CONFIG = {
  high:   { card: "bg-destructive/10 border-destructive text-destructive", badge: "destructive" as const },
  medium: { card: "bg-warning/10 border-warning/60 text-warning-foreground", badge: "secondary" as const },
  low:    { card: "bg-muted border-border text-muted-foreground", badge: "outline" as const },
};

const OVERALL_SEVERITY_BADGE: Record<string, { label: string; variant: "destructive" | "secondary" | "outline" }> = {
  high:   { label: "High Risk",   variant: "destructive" },
  medium: { label: "Medium Risk", variant: "secondary" },
  low:    { label: "Low Risk",    variant: "outline" },
};

const TYPE_LABELS: Record<string, string> = {
  duplicate:        "Duplicate Ingredient",
  overdose:         "Overdose Risk",
  interaction:      "Drug Interaction",
  contraindication: "Contraindication",
  general:          "General Warning",
};

export default function PrescriptionPage() {
  const [prescription, setPrescription] = useState("");
  const checkMutation = useCheckPrescription();

  const handleCheck = () => {
    if (!prescription.trim()) return;
    checkMutation.mutate({ data: { prescription } });
  };

  const result = checkMutation.data;
  const overallSeverity = result ? (OVERALL_SEVERITY_BADGE[result.severity] ?? OVERALL_SEVERITY_BADGE.low) : null;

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
            onClick={handleCheck}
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
          <Card className={result.safe ? "border-green-400 bg-green-50" : "border-destructive bg-destructive/5"}>
            <CardContent className="p-5 flex items-start gap-4">
              {result.safe
                ? <ShieldCheck className="w-10 h-10 text-green-600 flex-shrink-0 mt-0.5" />
                : <ShieldAlert className="w-10 h-10 text-destructive flex-shrink-0 mt-0.5" />
              }
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <p className={`text-lg font-bold ${result.safe ? "text-green-700" : "text-destructive"}`}>
                    {result.safe ? "Prescription Appears Safe" : "Safety Issues Detected"}
                  </p>
                  {overallSeverity && (
                    <Badge variant={overallSeverity.variant}>{overallSeverity.label}</Badge>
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
                  const cfg = SEVERITY_CONFIG[w.severity as keyof typeof SEVERITY_CONFIG] ?? SEVERITY_CONFIG.low;
                  return (
                    <Card key={i} className={`border ${cfg.card}`}>
                      <CardContent className="p-4">
                        <div className="flex items-start justify-between gap-4 flex-wrap">
                          <div className="flex items-center gap-2">
                            <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                            <span className="font-semibold text-sm">
                              {TYPE_LABELS[w.type] ?? w.type}
                            </span>
                          </div>
                          <Badge variant={cfg.badge} className="capitalize">
                            {w.severity} severity
                          </Badge>
                        </div>
                        <p className="text-sm mt-2 leading-snug">{w.message}</p>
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
