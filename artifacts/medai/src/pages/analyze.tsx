import { useState } from "react";
import { useAnalyzeSymptoms } from "@workspace/api-client-react";
import { Stethoscope, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

const TRIAGE_CONFIG: Record<string, { label: string; color: string; text: string }> = {
  refer_immediately: { label: "Refer Immediately", color: "border-destructive bg-destructive/5", text: "text-destructive" },
  urgent_care:       { label: "Urgent Care",       color: "border-warning/60 bg-warning/5",      text: "text-warning-foreground" },
  routine_care:      { label: "Routine Care",       color: "border-primary/40 bg-primary/5",      text: "text-primary" },
  self_care:         { label: "Self Care",          color: "border-green-400 bg-green-50",         text: "text-green-700" },
};

const SEVERITY_BADGE: Record<string, { label: string; variant: "destructive" | "secondary" | "outline" }> = {
  high:   { label: "High Severity",   variant: "destructive" },
  medium: { label: "Medium Severity", variant: "secondary" },
  low:    { label: "Low Severity",    variant: "outline" },
};

export default function AnalyzePage() {
  const [symptoms, setSymptoms] = useState("");
  const analyzeMutation = useAnalyzeSymptoms();

  const handleAnalyze = () => {
    if (!symptoms.trim()) return;
    analyzeMutation.mutate({ data: { symptoms } });
  };

  const result = analyzeMutation.data;
  const triageCfg = result ? (TRIAGE_CONFIG[result.triageDecision] ?? TRIAGE_CONFIG.routine_care) : null;
  const severityCfg = result ? (SEVERITY_BADGE[result.severity] ?? SEVERITY_BADGE.low) : null;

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
            onClick={handleAnalyze}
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
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 animate-in fade-in slide-in-from-bottom-4">
          {/* SOAP Note */}
          <div className="md:col-span-2 space-y-4">
            <Card>
              <CardHeader className="pb-3 border-b">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <CardTitle>SOAP Note</CardTitle>
                  <div className="flex items-center gap-2">
                    {severityCfg && (
                      <Badge variant={severityCfg.variant}>{severityCfg.label}</Badge>
                    )}
                    <Badge variant="outline" className="font-mono text-xs">
                      {result.confidence}% confidence
                    </Badge>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="pt-6 space-y-5">
                {(["subjective", "objective", "assessment", "plan"] as const).map((field) => (
                  <div key={field}>
                    <h3 className="font-semibold text-xs uppercase tracking-wider text-muted-foreground mb-1.5">
                      {field === "subjective" ? "S — Subjective"
                        : field === "objective" ? "O — Objective"
                        : field === "assessment" ? "A — Assessment"
                        : "P — Plan"}
                    </h3>
                    <p className="text-sm leading-relaxed">{result[field]}</p>
                  </div>
                ))}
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
                  <p className="text-sm mt-2 text-muted-foreground leading-snug">{result.summary}</p>
                </CardContent>
              </Card>
            )}

            {result.redFlags && result.redFlags.length > 0 && (
              <Card className="border-destructive/50">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm flex items-center gap-2 text-destructive">
                    <AlertTriangle className="w-4 h-4" />
                    Red Flags ({result.redFlags.length})
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <ul className="list-disc pl-4 space-y-1.5 text-sm text-destructive font-medium">
                    {result.redFlags.map((flag: string, i: number) => (
                      <li key={i}>{flag}</li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            )}

            {(!result.redFlags || result.redFlags.length === 0) && (
              <Card className="border-green-300 bg-green-50">
                <CardContent className="p-4 text-sm text-green-700 font-medium">
                  No patient-specific red flags identified.
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
