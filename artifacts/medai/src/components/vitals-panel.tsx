import { useState, useEffect } from "react";
import { Activity, ChevronDown, ChevronUp, AlertTriangle, CheckCircle2 } from "lucide-react";

export interface VitalsData {
  sbp?: string; dbp?: string; hr?: string;
  spo2?: string; temp?: string; rr?: string; glucose?: string;
}

interface Flag { label: string; level: "ok" | "warn" | "danger" }

function flagSBP(v: number): Flag {
  if (v < 90)  return { label: "Hypotension",   level: "danger" };
  if (v > 160) return { label: "Hypertension",   level: "danger" };
  if (v > 140) return { label: "Elevated BP",    level: "warn"   };
  return              { label: "Normal",          level: "ok"     };
}
function flagHR(v: number): Flag {
  if (v < 50)  return { label: "Bradycardia",    level: "danger" };
  if (v > 120) return { label: "Severe tachy",   level: "danger" };
  if (v > 100) return { label: "Tachycardia",    level: "warn"   };
  if (v < 60)  return { label: "Low HR",         level: "warn"   };
  return              { label: "Normal",          level: "ok"     };
}
function flagSpO2(v: number): Flag {
  if (v < 90)  return { label: "Hypoxia",        level: "danger" };
  if (v < 95)  return { label: "Low SpO2",       level: "warn"   };
  return              { label: "Normal",          level: "ok"     };
}
function flagTemp(v: number): Flag {
  if (v >= 39.5) return { label: "High fever",   level: "danger" };
  if (v >= 38.0) return { label: "Fever",        level: "warn"   };
  if (v < 36.0)  return { label: "Hypothermia",  level: "warn"   };
  return               { label: "Normal",         level: "ok"     };
}
function flagRR(v: number): Flag {
  if (v > 24)  return { label: "Resp. distress", level: "danger" };
  if (v > 20)  return { label: "Tachypnoea",     level: "warn"   };
  if (v < 12)  return { label: "Bradypnoea",     level: "warn"   };
  return              { label: "Normal",          level: "ok"     };
}
function flagGlucose(v: number): Flag {
  if (v < 70)   return { label: "Hypoglycaemia", level: "danger" };
  if (v > 300)  return { label: "Severe hyper",  level: "danger" };
  if (v > 200)  return { label: "Hyperglycaemia",level: "warn"   };
  if (v > 140)  return { label: "Elevated",      level: "warn"   };
  return               { label: "Normal",         level: "ok"     };
}

const FLAG_STYLES = {
  ok:     "bg-green-100 text-green-700",
  warn:   "bg-amber-100 text-amber-700",
  danger: "bg-red-100 text-red-700",
};

interface FieldProps {
  label: string; unit: string; value: string;
  placeholder: string; min: number; max: number;
  flag?: Flag;
  onChange: (v: string) => void;
}

function VitalField({ label, unit, value, placeholder, flag, onChange }: FieldProps) {
  return (
    <div className="space-y-1">
      <label className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
        {label}
      </label>
      <div className="flex items-center gap-1.5">
        <input
          type="number"
          value={value}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
          className="w-full rounded-lg border bg-background px-2.5 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 transition"
        />
        <span className="text-xs text-muted-foreground shrink-0">{unit}</span>
      </div>
      {flag && value && (
        <span className={`inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded-full ${FLAG_STYLES[flag.level]}`}>
          {flag.level !== "ok" && <AlertTriangle className="w-2.5 h-2.5" />}
          {flag.level === "ok" && <CheckCircle2 className="w-2.5 h-2.5" />}
          {flag.label}
        </span>
      )}
    </div>
  );
}

interface VitalsPanelProps {
  onChange: (vitalsString: string, hasAbnormal: boolean) => void;
}

export function VitalsPanel({ onChange }: VitalsPanelProps) {
  const [open, setOpen] = useState(false);
  const [vitals, setVitals] = useState<VitalsData>({});

  const set = (k: keyof VitalsData) => (v: string) =>
    setVitals((prev) => ({ ...prev, [k]: v }));

  const flags = {
    sbp:     vitals.sbp     ? flagSBP(parseFloat(vitals.sbp))         : undefined,
    hr:      vitals.hr      ? flagHR(parseFloat(vitals.hr))           : undefined,
    spo2:    vitals.spo2    ? flagSpO2(parseFloat(vitals.spo2))       : undefined,
    temp:    vitals.temp    ? flagTemp(parseFloat(vitals.temp))       : undefined,
    rr:      vitals.rr      ? flagRR(parseFloat(vitals.rr))           : undefined,
    glucose: vitals.glucose ? flagGlucose(parseFloat(vitals.glucose)) : undefined,
  };

  const hasAbnormal = Object.values(flags).some((f) => f && f.level !== "ok");

  useEffect(() => {
    const parts: string[] = [];
    if (vitals.sbp || vitals.dbp)
      parts.push(`BP ${vitals.sbp ?? "?"}/${vitals.dbp ?? "?"} mmHg`);
    if (vitals.hr)      parts.push(`HR ${vitals.hr} bpm`);
    if (vitals.spo2)    parts.push(`SpO2 ${vitals.spo2}%`);
    if (vitals.temp)    parts.push(`Temp ${vitals.temp}°C`);
    if (vitals.rr)      parts.push(`RR ${vitals.rr}/min`);
    if (vitals.glucose) parts.push(`Glucose ${vitals.glucose} mg/dL`);
    onChange(parts.length ? `\nVITALS: ${parts.join(" | ")}` : "", hasAbnormal);
  }, [vitals, hasAbnormal]);

  const filledCount = Object.values(vitals).filter(Boolean).length;

  return (
    <div className="rounded-xl border border-dashed border-border overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center justify-between px-4 py-2.5 text-sm font-medium text-muted-foreground hover:bg-muted/50 transition-colors"
      >
        <span className="flex items-center gap-2">
          <Activity className="w-4 h-4" />
          Patient Vitals
          {filledCount > 0 && (
            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${hasAbnormal ? "bg-red-100 text-red-700" : "bg-green-100 text-green-700"}`}>
              {filledCount} entered{hasAbnormal ? " · Abnormal" : ""}
            </span>
          )}
        </span>
        {open ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
      </button>

      {open && (
        <div className="px-4 pb-4 pt-1 border-t bg-muted/20 space-y-4">
          <p className="text-[11px] text-muted-foreground pt-2">
            Vitals are automatically injected into the AI prompt for higher accuracy.
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
            <div className="space-y-1">
              <label className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                BP (Sys / Dia)
              </label>
              <div className="flex items-center gap-1">
                <input
                  type="number" value={vitals.sbp ?? ""} placeholder="120"
                  onChange={(e) => set("sbp")(e.target.value)}
                  className="w-full rounded-lg border bg-background px-2.5 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                />
                <span className="text-muted-foreground text-xs">/</span>
                <input
                  type="number" value={vitals.dbp ?? ""} placeholder="80"
                  onChange={(e) => set("dbp")(e.target.value)}
                  className="w-full rounded-lg border bg-background px-2.5 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                />
              </div>
              {flags.sbp && vitals.sbp && (
                <span className={`inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded-full ${FLAG_STYLES[flags.sbp.level]}`}>
                  {flags.sbp.level !== "ok" ? <AlertTriangle className="w-2.5 h-2.5" /> : <CheckCircle2 className="w-2.5 h-2.5" />}
                  {flags.sbp.label}
                </span>
              )}
            </div>

            <VitalField label="Heart Rate" unit="bpm" value={vitals.hr ?? ""} placeholder="72" min={30} max={300} flag={flags.hr} onChange={set("hr")} />
            <VitalField label="SpO₂" unit="%" value={vitals.spo2 ?? ""} placeholder="98" min={50} max={100} flag={flags.spo2} onChange={set("spo2")} />
            <VitalField label="Temperature" unit="°C" value={vitals.temp ?? ""} placeholder="37.0" min={30} max={42} flag={flags.temp} onChange={set("temp")} />
            <VitalField label="Resp. Rate" unit="/min" value={vitals.rr ?? ""} placeholder="16" min={5} max={60} flag={flags.rr} onChange={set("rr")} />
            <VitalField label="Blood Glucose" unit="mg/dL" value={vitals.glucose ?? ""} placeholder="100" min={20} max={700} flag={flags.glucose} onChange={set("glucose")} />
          </div>

          {hasAbnormal && (
            <div className="flex items-center gap-2 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              Abnormal vitals detected — AI will factor these into triage
            </div>
          )}
        </div>
      )}
    </div>
  );
}
