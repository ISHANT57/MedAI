import { useState } from "react";
import { useAnalyzeSymptoms } from "@workspace/api-client-react";
import { Stethoscope, AlertTriangle, ShieldCheck, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export default function AnalyzePage() {
  const [symptoms, setSymptoms] = useState("");
  const analyzeMutation = useAnalyzeSymptoms();

  const handleAnalyze = () => {
    if (!symptoms.trim()) return;
    analyzeMutation.mutate({ data: { symptoms } });
  };

  return (
    <div className="p-8 max-w-5xl mx-auto w-full space-y-6">
      <div>
        <h1 className="text-3xl font-bold flex items-center gap-2">
          <Stethoscope className="w-8 h-8 text-primary" />
          AI Case Builder
        </h1>
        <p className="text-muted-foreground mt-2">Generate structured clinical notes and triage decisions from free-text symptoms.</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Patient Presentation</CardTitle>
          <CardDescription>Enter patient demographics, history, and current symptoms.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Textarea 
            placeholder="e.g. 45M presenting with breathlessness for 2 days, accompanied by fever. Known diabetic."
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
        <Card className="animate-pulse bg-muted border-none">
          <CardContent className="p-12 flex flex-col items-center justify-center text-muted-foreground">
            <Stethoscope className="w-12 h-12 mb-4 animate-bounce" />
            <p>Synthesizing clinical findings...</p>
          </CardContent>
        </Card>
      )}

      {analyzeMutation.data && !analyzeMutation.isPending && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 animate-in fade-in slide-in-from-bottom-4">
          <div className="md:col-span-2 space-y-6">
            <Card>
              <CardHeader className="pb-3 border-b">
                <div className="flex items-center justify-between">
                  <CardTitle>SOAP Note</CardTitle>
                  <Badge variant="outline" className="font-mono text-xs">Confidence: {analyzeMutation.data.confidence}%</Badge>
                </div>
              </CardHeader>
              <CardContent className="pt-6 space-y-6">
                <div>
                  <h3 className="font-semibold text-sm uppercase tracking-wider text-muted-foreground mb-2">Subjective</h3>
                  <p className="text-sm leading-relaxed">{analyzeMutation.data.subjective}</p>
                </div>
                <div>
                  <h3 className="font-semibold text-sm uppercase tracking-wider text-muted-foreground mb-2">Objective</h3>
                  <p className="text-sm leading-relaxed">{analyzeMutation.data.objective}</p>
                </div>
                <div>
                  <h3 className="font-semibold text-sm uppercase tracking-wider text-muted-foreground mb-2">Assessment</h3>
                  <p className="text-sm leading-relaxed">{analyzeMutation.data.assessment}</p>
                </div>
                <div>
                  <h3 className="font-semibold text-sm uppercase tracking-wider text-muted-foreground mb-2">Plan</h3>
                  <p className="text-sm leading-relaxed">{analyzeMutation.data.plan}</p>
                </div>
              </CardContent>
            </Card>
          </div>
          
          <div className="space-y-6">
            <Card className={
              analyzeMutation.data.triageDecision === 'refer_immediately' ? 'border-destructive bg-destructive/5' :
              analyzeMutation.data.triageDecision === 'urgent_care' ? 'border-warning bg-warning/5' :
              'border-primary bg-primary/5'
            }>
              <CardHeader>
                <CardTitle className="text-sm text-muted-foreground uppercase tracking-wider">Triage Decision</CardTitle>
              </CardHeader>
              <CardContent>
                <div className={`text-2xl font-bold ${
                  analyzeMutation.data.triageDecision === 'refer_immediately' ? 'text-destructive' :
                  analyzeMutation.data.triageDecision === 'urgent_care' ? 'text-warning-foreground' :
                  'text-primary'
                }`}>
                  {analyzeMutation.data.triageDecision.replace('_', ' ').toUpperCase()}
                </div>
                <p className="text-sm mt-2 font-medium">{analyzeMutation.data.summary}</p>
              </CardContent>
            </Card>

            {analyzeMutation.data.redFlags && analyzeMutation.data.redFlags.length > 0 && (
              <Card className="border-destructive/50">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm flex items-center gap-2 text-destructive">
                    <AlertTriangle className="w-4 h-4" />
                    Red Flags Identified
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <ul className="list-disc pl-4 space-y-1 text-sm text-destructive font-medium">
                    {analyzeMutation.data.redFlags.map((flag: string, i: number) => (
                      <li key={i}>{flag}</li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
