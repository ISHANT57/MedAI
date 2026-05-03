import { useState, useMemo } from "react";
import { useListCaseRecords, useListPrescriptionRecords } from "@workspace/api-client-react";
import { Link } from "wouter";
import {
  History, Stethoscope, Pill, AlertTriangle,
  ShieldAlert, ShieldCheck, Search, Filter,
  ChevronDown, ChevronUp, ArrowRight,
} from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

// ── helpers ──────────────────────────────────────────────────────────────────

const TRIAGE: Record<string, { label: string; style: string }> = {
  refer_immediately: { label: "Refer urgently",  style: "bg-red-100 text-red-700 border border-red-300"       },
  urgent_care:       { label: "Refer urgently",  style: "bg-red-100 text-red-700 border border-red-300"       },
  routine_care:      { label: "Manage locally",  style: "bg-green-100 text-green-700 border border-green-300" },
  self_care:         { label: "Manage locally",  style: "bg-green-100 text-green-700 border border-green-300" },
};

const SEV: Record<string, { dot: string; badge: string; label: string }> = {
  high:   { dot: "bg-red-500",    badge: "bg-red-100 text-red-700 border border-red-300",       label: "High"   },
  medium: { dot: "bg-amber-400",  badge: "bg-amber-100 text-amber-700 border border-amber-300", label: "Medium" },
  low:    { dot: "bg-green-500",  badge: "bg-green-100 text-green-700 border border-green-300", label: "Low"    },
};

function formatDate(iso: string) {
  return new Date(iso).toLocaleString(undefined, {
    month: "short", day: "numeric", year: "numeric",
    hour: "2-digit", minute: "2-digit",
  });
}

function ConfidenceBar({ value }: { value: number }) {
  const color = value >= 85 ? "bg-green-500" : value >= 70 ? "bg-amber-400" : "bg-red-500";
  return (
    <div className="flex items-center gap-2 mt-2">
      <div className="flex-1 h-1.5 rounded-full bg-muted overflow-hidden">
        <div className={`h-full rounded-full ${color}`} style={{ width: `${value}%` }} />
      </div>
      <span className="text-xs font-mono text-muted-foreground w-10 text-right">{value}%</span>
    </div>
  );
}

function SummaryStrip({ items }: { items: { label: string; value: number; color?: string }[] }) {
  return (
    <div className="flex gap-4 flex-wrap mb-4">
      {items.map((it) => (
        <div key={it.label} className="flex items-center gap-1.5">
          <span className={`text-lg font-bold ${it.color ?? "text-foreground"}`}>{it.value}</span>
          <span className="text-xs text-muted-foreground">{it.label}</span>
        </div>
      ))}
    </div>
  );
}

// ── Case record card ─────────────────────────────────────────────────────────

function CaseCard({ record }: { record: {
  id: number; symptoms: string; triageDecision: string;
  confidence: number; redFlagsCount: number; summary: string;
  severity: string; createdAt: string; patientId?: number | null;
}}) {
  const [open, setOpen] = useState(false);
  const triage = TRIAGE[record.triageDecision] ?? { label: record.triageDecision, style: "bg-muted text-foreground border" };
  const sev    = SEV[record.severity] ?? SEV.low;
  const isUrgent = record.triageDecision === "refer_immediately" || record.triageDecision === "urgent_care";

  const leftBorder = sev.dot === "bg-red-500"   ? "border-l-red-400"
                   : sev.dot === "bg-amber-400"  ? "border-l-amber-400"
                   : "border-l-green-400";

  return (
    <Card className={`border-l-4 ${leftBorder} hover:shadow-md transition-all duration-200 bg-card`}>
      <CardContent className="p-0">
        {/* Header row */}
        <button
          className="w-full text-left p-4 flex items-start gap-3"
          onClick={() => setOpen((o) => !o)}
        >
          <span className={`mt-1.5 w-2 h-2 rounded-full flex-shrink-0 ${sev.dot}`} />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-foreground line-clamp-2 leading-snug">
              {record.symptoms}
            </p>
            <ConfidenceBar value={Math.round(record.confidence)} />
          </div>
          <div className="flex flex-col items-end gap-1.5 flex-shrink-0 ml-3">
            <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${triage.style}`}>
              {triage.label}
            </span>
            <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${sev.badge}`}>
              {sev.label}
            </span>
            {record.redFlagsCount > 0 && (
              <span className="flex items-center gap-1 text-xs text-red-600 font-medium">
                <AlertTriangle className="w-3 h-3" />
                {record.redFlagsCount} flag{record.redFlagsCount !== 1 ? "s" : ""}
              </span>
            )}
          </div>
          <span className="text-muted-foreground ml-2 flex-shrink-0 mt-1">
            {open ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </span>
        </button>

        {/* Expanded details */}
        {open && (
          <div className="px-4 pb-4 border-t pt-3 space-y-3 bg-muted/30">
            {record.summary && (
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground mb-1">Summary</p>
                <p className="text-sm text-foreground leading-relaxed">{record.summary}</p>
              </div>
            )}
            <div className="flex items-center justify-between flex-wrap gap-2 pt-1 border-t border-border/40">
              <p className="text-xs text-muted-foreground">
                Record #{record.id}{record.patientId ? ` · Patient #${record.patientId}` : ""}
              </p>
              <p className="text-xs text-muted-foreground">{formatDate(record.createdAt)}</p>
            </div>
          </div>
        )}

        {/* Footer date when collapsed */}
        {!open && (
          <div className="px-4 pb-3">
            <p className="text-xs text-muted-foreground">#{record.id} · {formatDate(record.createdAt)}</p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// ── Prescription record card ─────────────────────────────────────────────────

function RxCard({ record }: { record: {
  id: number; prescription: string; warningsCount: number;
  safe: boolean; createdAt: string; patientId?: number | null;
}}) {
  const [open, setOpen] = useState(false);
  const lines = record.prescription.split("\n").filter(Boolean);

  return (
    <Card className={`border-l-4 hover:shadow-md transition-all duration-200 bg-card ${!record.safe ? "border-l-red-400" : "border-l-green-400"}`}>
      <CardContent className="p-0">
        <button
          className="w-full text-left p-4 flex items-start gap-3"
          onClick={() => setOpen((o) => !o)}
        >
          {/* Safe / unsafe icon */}
          <span className={`mt-0.5 flex-shrink-0 ${record.safe ? "text-green-600" : "text-red-600"}`}>
            {record.safe
              ? <ShieldCheck className="w-5 h-5" />
              : <ShieldAlert className="w-5 h-5" />}
          </span>

          <div className="flex-1 min-w-0">
            <p className="text-sm font-mono text-foreground line-clamp-2 leading-snug">
              {lines[0]}{lines.length > 1 ? ` +${lines.length - 1} more` : ""}
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              {lines.length} medication{lines.length !== 1 ? "s" : ""}
            </p>
          </div>

          <div className="flex flex-col items-end gap-1.5 flex-shrink-0 ml-3">
            {record.safe ? (
              <span className="rounded-full px-2.5 py-0.5 text-xs font-semibold bg-green-100 text-green-700 border border-green-300">
                Safe
              </span>
            ) : (
              <span className="rounded-full px-2.5 py-0.5 text-xs font-semibold bg-red-100 text-red-700 border border-red-300">
                Issues Found
              </span>
            )}
            {record.warningsCount > 0 && (
              <span className="flex items-center gap-1 text-xs text-amber-700 font-medium">
                <AlertTriangle className="w-3 h-3" />
                {record.warningsCount} warning{record.warningsCount !== 1 ? "s" : ""}
              </span>
            )}
          </div>
          <span className="text-muted-foreground ml-2 flex-shrink-0 mt-1">
            {open ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </span>
        </button>

        {/* Expanded — full med list */}
        {open && (
          <div className="px-4 pb-4 border-t pt-3 space-y-3 bg-muted/30">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">Medications</p>
              <ul className="space-y-1">
                {lines.map((l, i) => (
                  <li key={i} className="text-sm font-mono text-foreground bg-background border rounded px-3 py-1.5">
                    {l}
                  </li>
                ))}
              </ul>
            </div>
            <div className="flex items-center justify-between flex-wrap gap-2">
              <p className="text-xs text-muted-foreground">
                Record #{record.id}{record.patientId ? ` · Patient #${record.patientId}` : ""}
              </p>
              <p className="text-xs text-muted-foreground">{formatDate(record.createdAt)}</p>
            </div>
          </div>
        )}

        {!open && (
          <div className="px-4 pb-3">
            <p className="text-xs text-muted-foreground">#{record.id} · {formatDate(record.createdAt)}</p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// ── Main page ────────────────────────────────────────────────────────────────

export default function RecordsPage() {
  const { data: caseRecords = [], isLoading: casesLoading } = useListCaseRecords(undefined);
  const { data: rxRecords = [],   isLoading: rxLoading }    = useListPrescriptionRecords(undefined);

  const [caseSearch,    setCaseSearch]    = useState("");
  const [caseSeverity,  setCaseSeverity]  = useState("all");
  const [rxSearch,      setRxSearch]      = useState("");
  const [rxSafety,      setRxSafety]      = useState("all");

  // Filtered case records
  const filteredCases = useMemo(() => {
    return caseRecords.filter((r) => {
      const matchSev = caseSeverity === "all" || r.severity === caseSeverity;
      const matchSearch = !caseSearch ||
        r.symptoms.toLowerCase().includes(caseSearch.toLowerCase()) ||
        (r.summary ?? "").toLowerCase().includes(caseSearch.toLowerCase());
      return matchSev && matchSearch;
    });
  }, [caseRecords, caseSeverity, caseSearch]);

  // Filtered prescription records
  const filteredRx = useMemo(() => {
    return rxRecords.filter((r) => {
      const matchSafety = rxSafety === "all" || (rxSafety === "safe" ? r.safe : !r.safe);
      const matchSearch = !rxSearch || r.prescription.toLowerCase().includes(rxSearch.toLowerCase());
      return matchSafety && matchSearch;
    });
  }, [rxRecords, rxSafety, rxSearch]);

  // Case summary stats
  const caseStats = useMemo(() => ({
    total: caseRecords.length,
    high: caseRecords.filter((r) => r.severity === "high").length,
    medium: caseRecords.filter((r) => r.severity === "medium").length,
    referrals: caseRecords.filter((r) => r.triageDecision === "refer_immediately" || r.triageDecision === "urgent_care").length,
  }), [caseRecords]);

  const rxStats = useMemo(() => ({
    total: rxRecords.length,
    unsafe: rxRecords.filter((r) => !r.safe).length,
    warnings: rxRecords.reduce((s, r) => s + r.warningsCount, 0),
  }), [rxRecords]);

  return (
    <div className="p-8 max-w-5xl mx-auto w-full space-y-8">
      <PageHeader
        icon={<History />}
        iconGradient="from-amber-400 to-orange-500"
        title="History & Records"
        description="Complete audit trail of AI case analyses and prescription safety checks."
      />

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

        {/* ── Case Records tab ── */}
        <TabsContent value="cases" className="space-y-4">
          {!casesLoading && caseRecords.length > 0 && (
            <>
              <SummaryStrip items={[
                { label: "Total",    value: caseStats.total },
                { label: "High risk", value: caseStats.high,     color: "text-red-600"   },
                { label: "Medium",   value: caseStats.medium,    color: "text-amber-600" },
                { label: "Referrals",value: caseStats.referrals, color: "text-red-600"   },
              ]} />

              {/* Filters */}
              <div className="flex gap-2 flex-wrap">
                <div className="relative flex-1 min-w-48">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input
                    placeholder="Search symptoms or summary…"
                    className="pl-9 h-9 text-sm"
                    value={caseSearch}
                    onChange={(e) => setCaseSearch(e.target.value)}
                  />
                </div>
                <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
                  <Filter className="w-4 h-4" />
                  {(["all", "high", "medium", "low"] as const).map((s) => (
                    <button
                      key={s}
                      onClick={() => setCaseSeverity(s)}
                      className={`rounded-full px-3 py-1 text-xs font-medium transition-colors border ${
                        caseSeverity === s
                          ? s === "high"   ? "bg-red-100 text-red-700 border-red-300"
                          : s === "medium" ? "bg-amber-100 text-amber-700 border-amber-300"
                          : s === "low"    ? "bg-green-100 text-green-700 border-green-300"
                          :                  "bg-primary text-primary-foreground border-primary"
                          : "bg-card text-muted-foreground border-border hover:border-primary/40 hover:text-primary"
                      }`}
                    >
                      {s.charAt(0).toUpperCase() + s.slice(1)}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          {casesLoading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((i) => <Card key={i} className="animate-pulse bg-muted border-none h-20" />)}
            </div>
          ) : caseRecords.length === 0 ? (
            <Card className="border-dashed">
              <div className="p-16 flex flex-col items-center text-center text-muted-foreground">
                <Stethoscope className="w-12 h-12 mb-4 opacity-30" />
                <p className="font-medium">No case records yet.</p>
                <p className="text-sm mt-1 mb-4">Run an AI case analysis to see records here.</p>
                <Link href="/analyze">
                  <button className="inline-flex items-center gap-2 text-sm text-primary font-medium hover:underline">
                    Go to AI Case Builder <ArrowRight className="w-4 h-4" />
                  </button>
                </Link>
              </div>
            </Card>
          ) : filteredCases.length === 0 ? (
            <p className="text-sm text-muted-foreground py-8 text-center">No records match the current filters.</p>
          ) : (
            <div className="space-y-3">
              {filteredCases.map((record) => (
                <CaseCard key={record.id} record={record} />
              ))}
            </div>
          )}
        </TabsContent>

        {/* ── Prescription Checks tab ── */}
        <TabsContent value="prescriptions" className="space-y-4">
          {!rxLoading && rxRecords.length > 0 && (
            <>
              <SummaryStrip items={[
                { label: "Total",    value: rxStats.total },
                { label: "Unsafe",   value: rxStats.unsafe,    color: "text-red-600"   },
                { label: "Warnings", value: rxStats.warnings,  color: "text-amber-600" },
              ]} />

              {/* Filters */}
              <div className="flex gap-2 flex-wrap">
                <div className="relative flex-1 min-w-48">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input
                    placeholder="Search medications…"
                    className="pl-9 h-9 text-sm"
                    value={rxSearch}
                    onChange={(e) => setRxSearch(e.target.value)}
                  />
                </div>
                <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
                  <Filter className="w-4 h-4" />
                  {(["all", "safe", "unsafe"] as const).map((s) => (
                    <button
                      key={s}
                      onClick={() => setRxSafety(s)}
                      className={`rounded-full px-3 py-1 text-xs font-medium transition-colors border ${
                        rxSafety === s
                          ? s === "safe"   ? "bg-green-100 text-green-700 border-green-300"
                          : s === "unsafe" ? "bg-red-100 text-red-700 border-red-300"
                          :                  "bg-primary text-primary-foreground border-primary"
                          : "bg-card text-muted-foreground border-border hover:border-primary/40 hover:text-primary"
                      }`}
                    >
                      {s.charAt(0).toUpperCase() + s.slice(1)}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          {rxLoading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((i) => <Card key={i} className="animate-pulse bg-muted border-none h-16" />)}
            </div>
          ) : rxRecords.length === 0 ? (
            <Card className="border-dashed">
              <div className="p-16 flex flex-col items-center text-center text-muted-foreground">
                <Pill className="w-12 h-12 mb-4 opacity-30" />
                <p className="font-medium">No prescription checks yet.</p>
                <p className="text-sm mt-1 mb-4">Run a prescription safety check to see records here.</p>
                <Link href="/prescription">
                  <button className="inline-flex items-center gap-2 text-sm text-primary font-medium hover:underline">
                    Go to Prescription Checker <ArrowRight className="w-4 h-4" />
                  </button>
                </Link>
              </div>
            </Card>
          ) : filteredRx.length === 0 ? (
            <p className="text-sm text-muted-foreground py-8 text-center">No records match the current filters.</p>
          ) : (
            <div className="space-y-3">
              {filteredRx.map((record) => (
                <RxCard key={record.id} record={record} />
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
