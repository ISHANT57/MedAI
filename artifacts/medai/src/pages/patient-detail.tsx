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

const TRIAGE_CONFIG: Record<string, { label: string; style: string }> = {
  refer_immediately: { label: "Refer urgently",  style: "bg-red-100 text-red-700 border border-red-300"       },
  urgent_care:       { label: "Refer urgently",  style: "bg-red-100 text-red-700 border border-red-300"       },
  routine_care:      { label: "Manage locally",  style: "bg-green-100 text-green-700 border border-green-300" },
  self_care:         { label: "Manage locally",  style: "bg-green-100 text-green-700 border border-green-300" },
};

// Rule-based emergency advice derived from patient data (no API call needed)
function buildEmergencyAdvice(
  conditions: string[],
  allergies: string[],
  medications: string[]
): string {
  const parts: string[] = [];
  if (allergies.length > 0)
    parts.push(`Avoid ${allergies.join(", ")}.`);
  if (conditions.some((c) => /diabet/i.test(c)))
    parts.push("Monitor blood glucose regularly.");
  if (conditions.some((c) => /hypertens|blood pressure/i.test(c)))
    parts.push("Monitor BP; avoid NSAIDs.");
  if (conditions.some((c) => /asthma|copd|respiratory/i.test(c)))
    parts.push("Keep rescue inhaler available.");
  if (conditions.some((c) => /epilep|seizure/i.test(c)))
    parts.push("Seizure precautions in place.");
  if (conditions.some((c) => /cardiac|heart|coronary/i.test(c)))
    parts.push("Cardiac monitoring if acutely unwell.");
  if (medications.some((m) => /warfarin|heparin|aspirin|clopidogrel/i.test(m)))
    parts.push("On anticoagulants — bleeding risk.");
  if (parts.length === 0)
    parts.push("No specific emergency precautions identified.");
  return parts.join(" ");
}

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
      <Card className="border-2 border-red-300 bg-red-50">
        <CardHeader className="pb-3 border-b border-red-200">
          <CardTitle className="text-red-700 flex items-center gap-2">
            <ShieldAlert className="w-5 h-5" />
            Emergency Summary Card
          </CardTitle>
        </CardHeader>
        <CardContent className="pt-5 space-y-5">
          {/* Emergency advice banner */}
          <div className="rounded-md bg-white border border-red-200 px-4 py-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-red-600 mb-1">Emergency Advice</p>
            <p className="text-sm font-medium text-red-800">
              {buildEmergencyAdvice(
                patient.conditions ?? [],
                patient.allergies ?? [],
                patient.currentMedications ?? []
              )}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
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
              {patient.allergies && patient.allergies.length > 0 && (
                <div>
                  <p className="text-xs uppercase tracking-wider text-muted-foreground flex items-center gap-1 mb-2">
                    <AlertTriangle className="w-3 h-3 text-destructive" /> Allergies
                  </p>
                  <div className="flex flex-wrap gap-1">
                    {patient.allergies.map((a, i) => (
                      <span key={i} className="rounded-full px-2.5 py-0.5 text-xs font-semibold bg-red-100 text-red-700 border border-red-300">
                        {a}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-4">
              {patient.conditions && patient.conditions.length > 0 && (
                <div>
                  <p className="text-xs uppercase tracking-wider text-muted-foreground mb-2">Conditions</p>
                  <div className="flex flex-wrap gap-1">
                    {patient.conditions.map((c, i) => (
                      <Badge key={i} variant="secondary">{c}</Badge>
                    ))}
                  </div>
                </div>
              )}
              {patient.currentMedications && patient.currentMedications.length > 0 && (
                <div>
                  <p className="text-xs uppercase tracking-wider text-muted-foreground flex items-center gap-1 mb-2">
                    <Pill className="w-3 h-3" /> Current Medications
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {patient.currentMedications.map((m, i) => (
                      <span key={i} className="text-xs font-mono bg-white border rounded px-2 py-1">{m}</span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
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
                        <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${triageCfg.style}`}>{triageCfg.label}</span>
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
