import { useGetPatient, useListCaseRecords, useListPrescriptionRecords } from "@workspace/api-client-react";
import { useParams, Link } from "wouter";
import {
  ArrowLeft,
  User,
  AlertTriangle,
  Pill,
  Stethoscope,
  Phone,
  Droplets,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

const TRIAGE_CONFIG: Record<string, { label: string; variant: "destructive" | "secondary" | "outline" | "default" }> = {
  refer_immediately: { label: "Refer Immediately", variant: "destructive" },
  urgent_care: { label: "Urgent Care", variant: "secondary" },
  routine_care: { label: "Routine Care", variant: "default" },
  self_care: { label: "Self Care", variant: "outline" },
};

function formatDate(iso: string) {
  return new Date(iso).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function PatientDetailPage() {
  const params = useParams<{ id: string }>();
  const id = parseInt(params.id ?? "0", 10);
  const { data: patient, isLoading } = useGetPatient(id);
  const { data: caseRecords = [] } = useListCaseRecords({ patientId: id });
  const { data: rxRecords = [] } = useListPrescriptionRecords({ patientId: id });

  if (isLoading) {
    return (
      <div className="p-8 max-w-4xl mx-auto w-full space-y-6">
        <Skeleton className="h-8 w-48" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-32" />
          ))}
        </div>
      </div>
    );
  }

  if (!patient) {
    return (
      <div className="p-8 max-w-4xl mx-auto w-full">
        <Card>
          <CardContent className="p-16 text-center text-muted-foreground">
            Patient not found.{" "}
            <Link href="/patients" className="text-primary underline">
              Back to registry
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="p-8 max-w-4xl mx-auto w-full space-y-6">
      <div className="flex items-center gap-4">
        <Link href="/patients">
          <Button variant="ghost" size="icon">
            <ArrowLeft className="w-5 h-5" />
          </Button>
        </Link>
        <div>
          <h1 className="text-3xl font-bold">{patient.name}</h1>
          <p className="text-muted-foreground capitalize">
            {patient.gender}, {patient.age} years old
          </p>
        </div>
      </div>

      {/* Emergency Summary Card */}
      <Card className="border-2 border-primary/40 bg-primary/5">
        <CardHeader>
          <CardTitle className="text-primary flex items-center gap-2">
            <User className="w-5 h-5" />
            Emergency Summary Card
          </CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-6">
          <div className="space-y-4">
            {patient.bloodGroup && (
              <div className="flex items-center gap-3">
                <Droplets className="w-5 h-5 text-red-500 flex-shrink-0" />
                <div>
                  <p className="text-xs uppercase tracking-wider text-muted-foreground">Blood Group</p>
                  <p className="font-bold text-lg">{patient.bloodGroup}</p>
                </div>
              </div>
            )}
            {patient.emergencyContact && (
              <div className="flex items-center gap-3">
                <Phone className="w-5 h-5 text-primary flex-shrink-0" />
                <div>
                  <p className="text-xs uppercase tracking-wider text-muted-foreground">Emergency Contact</p>
                  <p className="font-medium">{patient.emergencyContact}</p>
                </div>
              </div>
            )}
          </div>

          <div className="space-y-4">
            {patient.allergies && patient.allergies.length > 0 && (
              <div>
                <p className="text-xs uppercase tracking-wider text-muted-foreground flex items-center gap-1 mb-2">
                  <AlertTriangle className="w-3 h-3 text-destructive" /> Allergies
                </p>
                <div className="flex flex-wrap gap-1">
                  {patient.allergies.map((a, i) => (
                    <Badge key={i} variant="outline" className="text-destructive border-destructive/40 font-medium">
                      {a}
                    </Badge>
                  ))}
                </div>
              </div>
            )}
            {patient.conditions && patient.conditions.length > 0 && (
              <div>
                <p className="text-xs uppercase tracking-wider text-muted-foreground mb-2">Conditions</p>
                <div className="flex flex-wrap gap-1">
                  {patient.conditions.map((c, i) => (
                    <Badge key={i} variant="secondary">
                      {c}
                    </Badge>
                  ))}
                </div>
              </div>
            )}
          </div>

          {patient.currentMedications && patient.currentMedications.length > 0 && (
            <div className="sm:col-span-2">
              <p className="text-xs uppercase tracking-wider text-muted-foreground flex items-center gap-1 mb-2">
                <Pill className="w-3 h-3" /> Current Medications
              </p>
              <div className="flex flex-wrap gap-2">
                {patient.currentMedications.map((m, i) => (
                  <span
                    key={i}
                    className="text-xs font-mono bg-background border rounded px-2 py-1"
                  >
                    {m}
                  </span>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Quick Actions */}
      <div className="flex gap-3 flex-wrap">
        <Link href={`/analyze`}>
          <Button variant="outline" className="gap-2">
            <Stethoscope className="w-4 h-4" /> New Case Analysis
          </Button>
        </Link>
        <Link href={`/prescription`}>
          <Button variant="outline" className="gap-2">
            <Pill className="w-4 h-4" /> Check Prescription
          </Button>
        </Link>
      </div>

      {/* Case Records */}
      {caseRecords.length > 0 && (
        <div>
          <h2 className="text-lg font-semibold mb-3 flex items-center gap-2">
            <Stethoscope className="w-5 h-5 text-primary" />
            Case History ({caseRecords.length})
          </h2>
          <div className="space-y-3">
            {caseRecords.map((record) => {
              const triageCfg = TRIAGE_CONFIG[record.triageDecision] ?? { label: record.triageDecision, variant: "outline" as const };
              return (
                <Card key={record.id}>
                  <CardContent className="p-4">
                    <div className="flex items-start justify-between gap-4 flex-wrap">
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-foreground line-clamp-2">{record.symptoms}</p>
                        {record.summary && (
                          <p className="text-xs text-muted-foreground mt-1">{record.summary}</p>
                        )}
                      </div>
                      <div className="flex flex-col items-end gap-1">
                        <Badge variant={triageCfg.variant}>{triageCfg.label}</Badge>
                        <span className="text-xs text-muted-foreground font-mono">{record.confidence}% confidence</span>
                      </div>
                    </div>
                    <p className="text-xs text-muted-foreground mt-2">{formatDate(record.createdAt)}</p>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      )}

      {/* Prescription Records */}
      {rxRecords.length > 0 && (
        <div>
          <h2 className="text-lg font-semibold mb-3 flex items-center gap-2">
            <Pill className="w-5 h-5 text-primary" />
            Prescription History ({rxRecords.length})
          </h2>
          <div className="space-y-3">
            {rxRecords.map((record) => (
              <Card key={record.id}>
                <CardContent className="p-4">
                  <div className="flex items-start justify-between gap-4 flex-wrap">
                    <p className="text-sm font-mono line-clamp-2 flex-1 text-foreground whitespace-pre-line">
                      {record.prescription}
                    </p>
                    <div>
                      {record.safe ? (
                        <Badge variant="outline" className="text-green-700 border-green-400 bg-green-50">
                          <ShieldCheck className="w-3 h-3 mr-1" /> Safe
                        </Badge>
                      ) : (
                        <Badge variant="destructive">
                          <ShieldAlert className="w-3 h-3 mr-1" /> {record.warningsCount} Issue{record.warningsCount !== 1 ? "s" : ""}
                        </Badge>
                      )}
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground mt-2">{formatDate(record.createdAt)}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
