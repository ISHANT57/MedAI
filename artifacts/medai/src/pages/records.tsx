import { useListCaseRecords, useListPrescriptionRecords } from "@workspace/api-client-react";
import { History, Stethoscope, Pill, AlertTriangle, ShieldAlert, ShieldCheck } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const TRIAGE_CONFIG: Record<string, { label: string; variant: "destructive" | "secondary" | "outline" | "default" }> = {
  refer_immediately: { label: "Refer Immediately", variant: "destructive" },
  urgent_care:       { label: "Urgent Care",       variant: "secondary" },
  routine_care:      { label: "Routine Care",       variant: "default" },
  self_care:         { label: "Self Care",          variant: "outline" },
};

const SEVERITY_DOT: Record<string, string> = {
  high:   "bg-destructive",
  medium: "bg-warning",
  low:    "bg-green-500",
};

function formatDate(iso: string) {
  return new Date(iso).toLocaleString(undefined, {
    month: "short", day: "numeric", hour: "2-digit", minute: "2-digit",
  });
}

export default function RecordsPage() {
  const { data: caseRecords = [], isLoading: casesLoading } = useListCaseRecords(undefined);
  const { data: rxRecords = [], isLoading: rxLoading } = useListPrescriptionRecords(undefined);

  return (
    <div className="p-8 max-w-5xl mx-auto w-full space-y-6">
      <div>
        <h1 className="text-3xl font-bold flex items-center gap-2">
          <History className="w-8 h-8 text-primary" />
          History & Records
        </h1>
        <p className="text-muted-foreground mt-2">
          Complete audit trail of AI case analyses and prescription safety checks.
        </p>
      </div>

      <Tabs defaultValue="cases">
        <TabsList className="mb-4">
          <TabsTrigger value="cases" className="gap-2">
            <Stethoscope className="w-4 h-4" />
            Case Records
            {caseRecords.length > 0 && (
              <Badge variant="secondary" className="ml-1 text-xs">{caseRecords.length}</Badge>
            )}
          </TabsTrigger>
          <TabsTrigger value="prescriptions" className="gap-2">
            <Pill className="w-4 h-4" />
            Prescription Checks
            {rxRecords.length > 0 && (
              <Badge variant="secondary" className="ml-1 text-xs">{rxRecords.length}</Badge>
            )}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="cases">
          {casesLoading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((i) => <Card key={i} className="animate-pulse bg-muted border-none h-24" />)}
            </div>
          ) : caseRecords.length === 0 ? (
            <Card className="border-dashed">
              <div className="p-16 flex flex-col items-center text-center text-muted-foreground">
                <Stethoscope className="w-12 h-12 mb-4 opacity-30" />
                <p className="font-medium">No case records yet.</p>
                <p className="text-sm mt-1">Run an AI case analysis to see records here.</p>
              </div>
            </Card>
          ) : (
            <div className="space-y-3">
              {caseRecords.map((record) => {
                const triageCfg = TRIAGE_CONFIG[record.triageDecision] ?? { label: record.triageDecision, variant: "outline" as const };
                const severityDot = SEVERITY_DOT[record.severity ?? "low"] ?? SEVERITY_DOT.low;
                return (
                  <Card key={record.id} className="hover:shadow-sm transition-shadow">
                    <CardContent className="p-4">
                      <div className="flex items-start justify-between gap-4 flex-wrap">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-1">
                            <span className={`w-2 h-2 rounded-full flex-shrink-0 ${severityDot}`} />
                            <p className="text-sm font-medium text-foreground line-clamp-2">{record.symptoms}</p>
                          </div>
                          {record.summary && (
                            <p className="text-xs text-muted-foreground ml-4 line-clamp-1">{record.summary}</p>
                          )}
                        </div>
                        <div className="flex flex-col items-end gap-1.5 flex-shrink-0">
                          <Badge variant={triageCfg.variant}>{triageCfg.label}</Badge>
                          <div className="flex items-center gap-2 text-xs text-muted-foreground">
                            <span className="font-mono">{record.confidence}% confidence</span>
                            {record.redFlagsCount > 0 && (
                              <span className="flex items-center gap-1 text-destructive">
                                <AlertTriangle className="w-3 h-3" />
                                {record.redFlagsCount} flag{record.redFlagsCount !== 1 ? "s" : ""}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                      <p className="text-xs text-muted-foreground mt-3">{formatDate(record.createdAt)}</p>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>

        <TabsContent value="prescriptions">
          {rxLoading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((i) => <Card key={i} className="animate-pulse bg-muted border-none h-20" />)}
            </div>
          ) : rxRecords.length === 0 ? (
            <Card className="border-dashed">
              <div className="p-16 flex flex-col items-center text-center text-muted-foreground">
                <Pill className="w-12 h-12 mb-4 opacity-30" />
                <p className="font-medium">No prescription checks yet.</p>
                <p className="text-sm mt-1">Run a prescription safety check to see records here.</p>
              </div>
            </Card>
          ) : (
            <div className="space-y-3">
              {rxRecords.map((record) => (
                <Card key={record.id} className="hover:shadow-sm transition-shadow">
                  <CardContent className="p-4">
                    <div className="flex items-start justify-between gap-4 flex-wrap">
                      <p className="text-sm font-mono line-clamp-2 flex-1 text-foreground whitespace-pre-line">
                        {record.prescription}
                      </p>
                      <div className="flex flex-col items-end gap-1 flex-shrink-0">
                        {record.safe ? (
                          <Badge variant="outline" className="text-green-700 border-green-400 bg-green-50">
                            <ShieldCheck className="w-3 h-3 mr-1" /> Safe
                          </Badge>
                        ) : (
                          <Badge variant="destructive">
                            <ShieldAlert className="w-3 h-3 mr-1" /> Issues Found
                          </Badge>
                        )}
                        {record.warningsCount > 0 && (
                          <span className="text-xs text-destructive flex items-center gap-1">
                            <AlertTriangle className="w-3 h-3" />
                            {record.warningsCount} warning{record.warningsCount !== 1 ? "s" : ""}
                          </span>
                        )}
                      </div>
                    </div>
                    <p className="text-xs text-muted-foreground mt-3">{formatDate(record.createdAt)}</p>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
