import { useState, useRef, useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  Stethoscope, AlertTriangle, ShieldAlert, CheckCircle2,
  FlaskConical, Mic, MicOff, Download, Brain, Languages,
  TrendingUp, Zap, Cpu, PhoneCall, MapPin, ThumbsUp, ThumbsDown,
} from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { VitalsPanel } from "@/components/vitals-panel";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";

// ─── Language dictionary ──────────────────────────────────────────────────────
const LANG = {
  en: {
    title: "AI Case Builder",
    subtitle: "Generate structured clinical SOAP notes and triage decisions from free-text symptoms.",
    placeholder: "e.g. 45M presenting with breathlessness for 2 days, accompanied by fever of 39°C. Known diabetic. SpO2 reading at 94%.",
    analyzeBtn: "Analyze Case",
    analyzingBtn: "Analyzing...",
    demoLabel: "Demo cases — click to load",
    triageDecision: "Triage Decision",
    soapNote: "SOAP Note",
    redFlags: "Red Flags",
    noRedFlags: "No red flags identified.",
    whyDecision: "Why this decision?",
    confidence: "Confidence",
    lowConfWarning: "⚠ Low confidence — review recommended",
    downloadReferral: "Download Referral PDF",
    refer: "Refer urgently",
    manage: "Manage locally",
    highRiskAlert: "🚨 High-Risk Case — Urgent referral required",
    validationOk: "AI-generated clinical interpretation based on provided input",
    validationWarn: "Validation warning",
  },
  hi: {
    title: "AI केस बिल्डर",
    subtitle: "मरीज के लक्षणों से SOAP नोट और ट्रायज निर्णय तैयार करें।",
    placeholder: "जैसे: 45 वर्षीय पुरुष, 2 दिन से सांस लेने में कठिनाई, बुखार 39°C, मधुमेह रोगी।",
    analyzeBtn: "केस विश्लेषण करें",
    analyzingBtn: "विश्लेषण हो रहा है...",
    demoLabel: "डेमो केस — क्लिक करें",
    triageDecision: "ट्रायज निर्णय",
    soapNote: "SOAP नोट",
    redFlags: "रेड फ्लैग",
    noRedFlags: "कोई रेड फ्लैग नहीं मिला।",
    whyDecision: "यह निर्णय क्यों?",
    confidence: "आत्मविश्वास",
    lowConfWarning: "⚠ कम आत्मविश्वास — समीक्षा अनुशंसित",
    downloadReferral: "रेफरल PDF डाउनलोड करें",
    refer: "तुरंत रेफर करें",
    manage: "स्थानीय उपचार करें",
    highRiskAlert: "🚨 उच्च जोखिम केस — तत्काल रेफरल आवश्यक",
    validationOk: "प्रदान किए गए इनपुट के आधार पर AI-जनित नैदानिक व्याख्या",
    validationWarn: "सत्यापन चेतावनी",
  },
} as const;
type Lang = keyof typeof LANG;

// ─── Severity / triage styles ─────────────────────────────────────────────────
const SEVERITY_STYLES = {
  high:   { badge: "bg-red-100 text-red-700 border border-red-300 font-semibold",     label: { en: "High Risk",   hi: "उच्च जोखिम"  } },
  medium: { badge: "bg-amber-100 text-amber-700 border border-amber-300 font-semibold", label: { en: "Medium Risk", hi: "मध्यम जोखिम" } },
  low:    { badge: "bg-green-100 text-green-700 border border-green-300 font-semibold", label: { en: "Low Risk",    hi: "कम जोखिम"    } },
};
const TRIAGE_CONFIG: Record<string, { color: string; text: string }> = {
  refer_immediately: { color: "border-red-400 bg-red-50",     text: "text-red-700"   },
  urgent_care:       { color: "border-red-400 bg-red-50",     text: "text-red-700"   },
  routine_care:      { color: "border-green-400 bg-green-50", text: "text-green-700" },
  self_care:         { color: "border-green-400 bg-green-50", text: "text-green-700" },
};

// ─── Demo cases ───────────────────────────────────────────────────────────────
const DEMO_CASES = [
  { label: "Viral Fever",        tag: "low",    tagStyle: "bg-green-100 text-green-700", text: "25-year-old female. Mild fever for 1 day. No cough, no difficulty breathing, no vomiting. Eating and drinking normally." },
  { label: "Chest Pain",         tag: "urgent", tagStyle: "bg-red-100 text-red-700",     text: "52-year-old male. Severe central chest pain for 2 hours, radiating to left arm. Diaphoretic and nauseated. Known hypertensive." },
  { label: "Child Dehydration",  tag: "urgent", tagStyle: "bg-red-100 text-red-700",     text: "3-year-old child. Vomiting and diarrhea for 2 days. Lethargic, sunken eyes, no tears when crying, skin pinch very slow to return." },
  { label: "Mild URTI",          tag: "low",    tagStyle: "bg-green-100 text-green-700", text: "30-year-old male. Runny nose and mild sore throat for 2 days. No fever. No difficulty breathing. No known allergies." },
];

// ─── SOAP field definitions ───────────────────────────────────────────────────
const SOAP_FIELDS = [
  { key: "subjective" as const, label: "S — Subjective", borderColor: "border-l-blue-400",  bg: "bg-blue-50/60 dark:bg-blue-950/30",  labelColor: "text-blue-700 dark:text-blue-400"  },
  { key: "objective"  as const, label: "O — Objective",  borderColor: "border-l-slate-400", bg: "bg-slate-50/70 dark:bg-slate-800/30", labelColor: "text-slate-600 dark:text-slate-400" },
  { key: "assessment" as const, label: "A — Assessment", borderColor: "border-l-amber-400", bg: "bg-amber-50/60 dark:bg-amber-950/30", labelColor: "text-amber-700 dark:text-amber-400" },
  { key: "plan"       as const, label: "P — Plan",       borderColor: "border-l-green-400", bg: "bg-green-50/60 dark:bg-green-950/30", labelColor: "text-green-700 dark:text-green-400" },
];

// ─── Hallucination detection ──────────────────────────────────────────────────
function extractNumbers(text: string): Set<string> {
  return new Set((text.match(/\d+(?:\.\d+)?/g) ?? []).map((n) => parseFloat(n).toString()));
}
function fieldHasInventedData(fieldText: string, inputText: string): boolean {
  const inputNums = extractNumbers(inputText);
  for (const num of extractNumbers(fieldText)) {
    if (!inputNums.has(num)) return true;
  }
  return false;
}

// ─── Confidence bar ───────────────────────────────────────────────────────────
function ConfidenceBar({ value, lang }: { value: number; lang: Lang }) {
  const t = LANG[lang];
  const pct = Math.min(100, Math.max(0, value));
  const color = pct >= 80 ? "bg-green-500" : pct >= 60 ? "bg-amber-400" : "bg-red-500";
  const textColor = pct >= 80 ? "text-green-700" : pct >= 60 ? "text-amber-700" : "text-red-700";
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-muted-foreground">{t.confidence}</span>
        <span className={`font-bold font-mono ${textColor}`}>{pct}%</span>
      </div>
      <div className="h-2 rounded-full bg-muted overflow-hidden">
        <div className={`h-full rounded-full transition-all duration-700 ${color}`} style={{ width: `${pct}%` }} />
      </div>
      {pct < 60 && (
        <p className="text-xs text-red-600 font-medium flex items-center gap-1">
          <AlertTriangle className="w-3 h-3" /> {t.lowConfWarning}
        </p>
      )}
    </div>
  );
}

// ─── Explainable AI panel ─────────────────────────────────────────────────────
function WhyDecision({
  redFlags, severity, triageDecision, confidence, lang,
}: {
  redFlags: string[]; severity: string; triageDecision: string; confidence: number; lang: Lang;
}) {
  const t = LANG[lang];
  const isUrgent = triageDecision === "refer_immediately" || triageDecision === "urgent_care";
  const factors: string[] = [];
  if (redFlags.length > 0)
    factors.push(`${redFlags.length} red flag${redFlags.length > 1 ? "s" : ""} detected: ${redFlags.slice(0, 2).join("; ")}${redFlags.length > 2 ? "…" : ""}`);
  if (severity === "high")   factors.push("Overall case severity classified as HIGH — requires escalation.");
  if (severity === "medium") factors.push("Moderate clinical concern — monitoring required.");
  if (isUrgent && redFlags.length === 0) factors.push("Clinical presentation pattern consistent with urgent referral criteria.");
  if (confidence >= 85) factors.push(`AI confidence is high (${confidence}%) — supporting this decision.`);
  if (confidence < 70)  factors.push(`AI confidence is lower (${confidence}%) — consider adding more clinical detail.`);
  if (!isUrgent && redFlags.length === 0) factors.push("No danger signs or red flags identified — safe for community management.");
  return (
    <Card className="border-indigo-200 bg-indigo-50/50">
      <CardHeader className="pb-3">
        <CardTitle className="text-sm flex items-center gap-2 text-indigo-800">
          <Brain className="w-4 h-4" /> {t.whyDecision}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="space-y-2">
          {factors.map((f, i) => (
            <li key={i} className="flex items-start gap-2 text-sm text-indigo-900">
              <Zap className="w-3.5 h-3.5 mt-0.5 flex-shrink-0 text-indigo-500" />
              {f}
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

// ─── PDF generator ────────────────────────────────────────────────────────────
async function downloadReferralPDF(params: {
  symptoms: string; decision: string; severity: string; confidence: number;
  redFlags: string[]; soap: { subjective: string; objective: string; assessment: string; plan: string };
}) {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF();
  const margin = 20; let y = margin;
  const line = (text: string, size = 11, bold = false) => {
    doc.setFontSize(size); doc.setFont("helvetica", bold ? "bold" : "normal");
    const lines = doc.splitTextToSize(text, 170);
    doc.text(lines, margin, y); y += lines.length * (size * 0.45) + 2;
  };
  const gap = (n = 6) => { y += n; };
  const rule = () => { doc.setDrawColor(180); doc.line(margin, y, 190, y); gap(4); };
  doc.setFillColor(239, 68, 68); doc.rect(0, 0, 210, 22, "F");
  doc.setTextColor(255, 255, 255);
  line("URGENT REFERRAL LETTER — MedAI Clinical Decision Support", 14, true);
  doc.setTextColor(0, 0, 0); y = 30;
  line(`Date: ${new Date().toLocaleString()}`, 10); gap(); rule();
  line("PATIENT PRESENTATION", 12, true); gap(3); line(params.symptoms); gap(); rule();
  line("CLINICAL DECISION", 12, true); gap(3);
  line(`Decision: ${params.decision}`, 11, true);
  line(`Severity: ${params.severity.toUpperCase()}`);
  line(`AI Confidence: ${params.confidence}%`); gap(); rule();
  if (params.redFlags.length > 0) {
    line("RED FLAGS IDENTIFIED", 12, true); gap(3);
    params.redFlags.forEach((f) => line(`• ${f}`)); gap(); rule();
  }
  line("SOAP NOTE SUMMARY", 12, true); gap(3);
  line("Subjective:", 10, true); line(params.soap.subjective, 10); gap(2);
  line("Objective:",  10, true); line(params.soap.objective,  10); gap(2);
  line("Assessment:", 10, true); line(params.soap.assessment, 10); gap(2);
  line("Plan:",       10, true); line(params.soap.plan,       10); gap(); rule();
  line("Generated by MedAI Clinical Decision Support System", 9);
  line("This referral is AI-assisted. Final clinical decision rests with the treating physician.", 9);
  doc.save(`referral-${Date.now()}.pdf`);
}

// ─── Voice input ──────────────────────────────────────────────────────────────
interface SREvent { results: { [i: number]: { [i: number]: { transcript: string } } } }
interface SRInstance {
  lang: string; interimResults: boolean; maxAlternatives: number;
  onresult: ((e: SREvent) => void) | null;
  onend: (() => void) | null; onerror: (() => void) | null;
  start(): void; stop(): void;
}
interface SRConstructor { new(): SRInstance }
type AnyWindow = Window & { SpeechRecognition?: SRConstructor; webkitSpeechRecognition?: SRConstructor };

function useVoiceInput(onResult: (text: string) => void) {
  const [listening, setListening] = useState(false);
  const recogRef = useRef<SRInstance | null>(null);
  const toggle = useCallback(() => {
    const w = window as unknown as AnyWindow;
    const SR = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!SR) { alert("Voice input not supported in this browser."); return; }
    if (listening) { recogRef.current?.stop(); setListening(false); return; }
    const recog = new SR();
    recog.lang = "en-IN"; recog.interimResults = false; recog.maxAlternatives = 1;
    recog.onresult = (e: SREvent) => { onResult(e.results[0][0].transcript); };
    recog.onend = () => setListening(false);
    recog.onerror = () => setListening(false);
    recog.start(); recogRef.current = recog; setListening(true);
  }, [listening, onResult]);
  return { listening, toggle };
}

// ─── Streaming analysis hook ──────────────────────────────────────────────────
interface CaseResult {
  id: number; symptoms: string; subjective: string; objective: string;
  assessment: string; plan: string; triageDecision: string; severity: string;
  confidence: number; redFlags: string[]; summary: string;
  patientId?: number | null; createdAt: string;
}

type StreamStatus = "idle" | "streaming" | "structuring" | "done" | "error";
interface StreamState {
  status: StreamStatus;
  narrative: string;
  record: CaseResult | null;
  error?: string;
}

function useStreamAnalysis() {
  const [state, setState] = useState<StreamState>({ status: "idle", narrative: "", record: null });
  const queryClient = useQueryClient();

  const analyze = useCallback(async (symptoms: string, patientId?: number | null) => {
    setState({ status: "streaming", narrative: "", record: null });
    try {
      const response = await fetch("/api/medai/analyze-symptoms/stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ symptoms, patientId }),
      });
      if (!response.ok || !response.body) {
        setState({ status: "error", narrative: "", record: null, error: "Request failed" });
        return;
      }
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          try {
            const event = JSON.parse(line.slice(6)) as Record<string, unknown>;
            if (event.type === "chunk") {
              setState((s) => ({ ...s, narrative: s.narrative + (event.text as string) }));
            } else if (event.type === "thinking") {
              setState((s) => ({ ...s, status: "structuring" }));
            } else if (event.type === "done") {
              setState({ status: "done", narrative: "", record: event.record as CaseResult });
              void queryClient.invalidateQueries();
            } else if (event.type === "error") {
              setState({ status: "error", narrative: "", record: null, error: event.message as string });
            }
          } catch { /* malformed chunk */ }
        }
      }
    } catch {
      setState({ status: "error", narrative: "", record: null, error: "Connection failed" });
    }
  }, [queryClient]);

  const reset = () => setState({ status: "idle", narrative: "", record: null });
  return { state, analyze, reset };
}

// ─── Main page ────────────────────────────────────────────────────────────────
export default function AnalyzePage() {
  const [symptoms, setSymptoms]       = useState("");
  const [vitalsString, setVitalsString] = useState("");
  const [lang, setLang]               = useState<Lang>("en");
  const [feedback, setFeedback]       = useState<"positive" | "negative" | null>(null);
  const { state, analyze, reset }     = useStreamAnalysis();
  const t = LANG[lang];

  const isActive = state.status === "streaming" || state.status === "structuring";
  const result   = state.status === "done" ? state.record : null;

  const handleAnalyze = (text?: string) => {
    const base = text ?? symptoms;
    if (!base.trim()) return;
    if (text) setSymptoms(text);
    const fullInput = base + vitalsString;
    reset();
    setFeedback(null);
    void analyze(fullInput);
  };

  const { listening, toggle: toggleVoice } = useVoiceInput((text) => {
    setSymptoms((prev) => (prev ? prev + " " + text : text));
  });

  const triageCfg    = result ? (TRIAGE_CONFIG[result.triageDecision] ?? TRIAGE_CONFIG.routine_care) : null;
  const severityStyle = result ? (SEVERITY_STYLES[result.severity as keyof typeof SEVERITY_STYLES] ?? SEVERITY_STYLES.low) : null;
  const isUrgent     = result ? (result.triageDecision === "refer_immediately" || result.triageDecision === "urgent_care") : false;
  const triageLabel  = isUrgent ? t.refer : t.manage;

  const suspiciousFields = result
    ? SOAP_FIELDS.filter((f) => fieldHasInventedData(result[f.key] ?? "", symptoms))
    : [];
  const backendWarnings = result?.summary?.startsWith("VALIDATION:")
    ? result.summary.replace("VALIDATION:", "").trim() : null;
  const hasWarnings = suspiciousFields.length > 0 || !!backendWarnings;

  const ANALYSIS_STEPS = ["Reading case", "SOAP analysis", "Triage decision", "Red flags", "Saving"];

  return (
    <div className="p-6 max-w-5xl mx-auto w-full space-y-6">
      <PageHeader
        icon={<Stethoscope />}
        iconGradient="from-blue-500 to-blue-700"
        title={t.title}
        description={t.subtitle}
        badge={{ label: "AI Powered", color: "blue" }}
        actions={
          <button
            onClick={() => setLang(lang === "en" ? "hi" : "en")}
            className="flex items-center gap-2 rounded-xl border px-3 py-1.5 text-sm font-medium hover:bg-muted transition-colors"
          >
            <Languages className="w-4 h-4" />
            {lang === "en" ? "हिन्दी" : "English"}
          </button>
        }
      />

      {/* Demo cases */}
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2 flex items-center gap-1.5">
          <FlaskConical className="w-3.5 h-3.5" /> {t.demoLabel}
        </p>
        <div className="flex flex-wrap gap-2">
          {DEMO_CASES.map((demo) => (
            <button
              key={demo.label}
              onClick={() => handleAnalyze(demo.text)}
              disabled={isActive}
              className="flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium hover:bg-muted transition-colors disabled:opacity-50"
            >
              <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${demo.tagStyle}`}>{demo.tag}</span>
              {demo.label}
            </button>
          ))}
        </div>
      </div>

      {/* Input card */}
      <Card>
        <CardHeader>
          <CardTitle>Patient Presentation</CardTitle>
          <CardDescription>
            Enter patient demographics, history, and current symptoms. Be as specific as possible.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="relative">
            <Textarea
              placeholder={t.placeholder}
              className="min-h-[150px] font-mono text-sm pr-12"
              value={symptoms}
              onChange={(e) => setSymptoms(e.target.value)}
            />
            <button
              type="button"
              onClick={toggleVoice}
              title={listening ? "Stop recording" : "Voice input"}
              className={`absolute bottom-3 right-3 p-2 rounded-full transition-colors ${
                listening ? "bg-red-100 text-red-600 animate-pulse" : "bg-muted text-muted-foreground hover:bg-muted/80"
              }`}
            >
              {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>
          </div>
          {listening && (
            <p className="text-xs text-red-600 flex items-center gap-1.5 animate-pulse">
              <span className="w-2 h-2 rounded-full bg-red-500 inline-block" /> Listening... speak now
            </p>
          )}

          {/* Vitals panel */}
          <VitalsPanel onChange={(str) => setVitalsString(str)} />

          <Button
            onClick={() => handleAnalyze()}
            disabled={!symptoms.trim() || isActive}
            className="w-full sm:w-auto"
          >
            {isActive ? t.analyzingBtn : t.analyzeBtn}
          </Button>
        </CardContent>
      </Card>

      {/* ── Live Streaming Card ───────────────────────────────────────────── */}
      {(state.status === "streaming" || state.status === "structuring") && (
        <Card className="border-sky-200 bg-gradient-to-br from-sky-50 to-indigo-50 shadow-md">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm flex items-center gap-2.5 text-sky-800">
              <span className="relative flex h-2.5 w-2.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-sky-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-sky-500" />
              </span>
              <Cpu className="w-4 h-4 text-sky-600" />
              {state.status === "streaming" ? "AI Reading Patient Case..." : "Structuring clinical analysis..."}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {state.narrative && (
              <div className="rounded-xl bg-white/70 border border-sky-100 px-4 py-3.5 shadow-sm">
                <p className="text-sm text-sky-900 leading-relaxed font-medium whitespace-pre-wrap">
                  {state.narrative}
                  {state.status === "streaming" && (
                    <span className="inline-block w-0.5 h-4 bg-sky-500 ml-0.5 animate-pulse align-middle" />
                  )}
                </p>
              </div>
            )}
            {state.status === "structuring" && (
              <div className="flex items-center gap-2 flex-wrap pt-1">
                {ANALYSIS_STEPS.map((step, i) => (
                  <span
                    key={step}
                    className="px-2.5 py-1 rounded-full bg-sky-100 text-sky-700 text-[11px] font-semibold animate-pulse"
                    style={{ animationDelay: `${i * 120}ms` }}
                  >
                    {step}
                  </span>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* ── Results ───────────────────────────────────────────────────────── */}
      {result && state.status === "done" && (
        <div className="space-y-4 animate-in fade-in slide-in-from-bottom-4">

          {/* High-risk pulse alert */}
          {isUrgent && (
            <div className="flex items-center gap-3 rounded-lg border-2 border-red-400 bg-red-50 px-4 py-3">
              <span className="relative flex h-3 w-3 flex-shrink-0">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-3 w-3 bg-red-500" />
              </span>
              <p className="text-sm font-bold text-red-700">{t.highRiskAlert}</p>
            </div>
          )}

          {/* Validation banner */}
          {hasWarnings ? (
            <div className="flex items-start gap-3 rounded-lg border border-amber-400 bg-amber-50 px-4 py-3 text-sm text-amber-800">
              <ShieldAlert className="w-4 h-4 mt-0.5 shrink-0 text-amber-600" />
              <div>
                <p className="font-semibold">{t.validationWarn}</p>
                <p className="mt-0.5">
                  {suspiciousFields.length > 0
                    ? `${suspiciousFields.map((f) => f.label).join(", ")} may contain values not present in the original input.`
                    : backendWarnings}
                </p>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2 rounded-lg border border-green-300 bg-green-50 px-4 py-2.5 text-sm text-green-700">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{t.validationOk}</span>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* SOAP Note */}
            <div className="md:col-span-2 space-y-4">
              <Card>
                <CardHeader className="pb-3 border-b">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <CardTitle>{t.soapNote}</CardTitle>
                    {severityStyle && (
                      <span className={`rounded-full px-2.5 py-0.5 text-xs ${severityStyle.badge}`}>
                        {severityStyle.label[lang]}
                      </span>
                    )}
                  </div>
                  <div className="pt-2">
                    <ConfidenceBar value={result.confidence} lang={lang} />
                  </div>
                </CardHeader>
                <CardContent className="pt-4 space-y-3">
                  {SOAP_FIELDS.map(({ key, label, borderColor, bg, labelColor }) => {
                    const isSuspicious = suspiciousFields.some((f) => f.key === key);
                    return (
                      <div
                        key={key}
                        className={`border-l-4 rounded-r-lg px-4 py-3 ${isSuspicious ? "border-l-amber-400 bg-amber-50 border border-amber-200" : `${borderColor} ${bg}`}`}
                      >
                        <h3 className={`font-bold text-[10px] uppercase tracking-widest mb-1.5 flex items-center gap-1.5 ${isSuspicious ? "text-amber-700" : labelColor}`}>
                          {label}
                          {isSuspicious && (
                            <span className="inline-flex items-center gap-1 normal-case tracking-normal font-medium text-[10px]">
                              <AlertTriangle className="w-3 h-3" /> possible invented data
                            </span>
                          )}
                        </h3>
                        <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">{result[key]}</p>
                      </div>
                    );
                  })}
                </CardContent>
              </Card>

              <WhyDecision
                redFlags={result.redFlags ?? []}
                severity={result.severity}
                triageDecision={result.triageDecision}
                confidence={result.confidence}
                lang={lang}
              />
            </div>

            {/* Sidebar */}
            <div className="space-y-4">
              {triageCfg && (
                <Card className={`border-2 ${triageCfg.color}`}>
                  <CardContent className="pt-5 pb-4 px-5">
                    <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground mb-2">{t.triageDecision}</p>
                    <p className={`text-2xl font-bold leading-tight ${triageCfg.text}`}>{triageLabel}</p>
                    {severityStyle && (
                      <span className={`inline-block mt-2 rounded-full px-2.5 py-0.5 text-xs font-semibold ${severityStyle.badge}`}>
                        {severityStyle.label[lang]}
                      </span>
                    )}
                  </CardContent>
                </Card>
              )}

              {result.redFlags && result.redFlags.length > 0 ? (
                <Card className="border-red-300">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm flex items-center gap-2 text-red-700">
                      <AlertTriangle className="w-4 h-4" /> {t.redFlags} ({result.redFlags.length})
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <ul className="list-disc pl-4 space-y-1.5 text-sm text-red-700 font-medium">
                      {result.redFlags.map((flag: string, i: number) => <li key={i}>{flag}</li>)}
                    </ul>
                  </CardContent>
                </Card>
              ) : (
                <Card className="border-green-300 bg-green-50">
                  <CardContent className="p-4 text-sm text-green-700 font-medium">{t.noRedFlags}</CardContent>
                </Card>
              )}

              {isUrgent && (
                <>
                  <Button
                    variant="destructive"
                    className="w-full gap-2"
                    onClick={() =>
                      downloadReferralPDF({
                        symptoms,
                        decision: triageLabel,
                        severity: result.severity,
                        confidence: result.confidence,
                        redFlags: result.redFlags ?? [],
                        soap: {
                          subjective: result.subjective,
                          objective:  result.objective,
                          assessment: result.assessment,
                          plan:       result.plan,
                        },
                      })
                    }
                  >
                    <Download className="w-4 h-4" /> {t.downloadReferral}
                  </Button>

                  {/* Emergency Action Panel */}
                  <Card className="border-2 border-red-500 bg-gradient-to-br from-red-600 to-rose-700 text-white shadow-lg">
                    <CardHeader className="pb-2">
                      <CardTitle className="text-sm flex items-center gap-2">
                        <PhoneCall className="w-4 h-4 animate-pulse" />
                        Emergency Actions
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-2">
                      <a
                        href="tel:108"
                        className="flex w-full items-center gap-2 rounded-xl bg-white/20 px-3 py-2.5 text-sm font-semibold transition-colors hover:bg-white/30 active:scale-95"
                      >
                        <PhoneCall className="w-4 h-4 flex-shrink-0" />
                        Call Ambulance (108)
                      </a>
                      <a
                        href="https://www.google.com/maps/search/nearest+hospital"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex w-full items-center gap-2 rounded-xl bg-white/20 px-3 py-2.5 text-sm font-semibold transition-colors hover:bg-white/30 active:scale-95"
                      >
                        <MapPin className="w-4 h-4 flex-shrink-0" />
                        Find Nearest Hospital
                      </a>
                    </CardContent>
                  </Card>
                </>
              )}

              <Card className="bg-muted/40 border-dashed">
                <CardContent className="p-4">
                  <div className="flex items-center gap-2 mb-2">
                    <TrendingUp className="w-4 h-4 text-muted-foreground" />
                    <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Analysis Quality</span>
                  </div>
                  <ConfidenceBar value={result.confidence} lang={lang} />
                </CardContent>
              </Card>
            </div>
          </div>

          {/* Feedback row */}
          <Card className="border-dashed">
            <CardContent className="p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-3">
                Was this analysis helpful?
              </p>
              <div className="flex gap-3 flex-wrap">
                <button
                  onClick={() => setFeedback("positive")}
                  className={`flex items-center gap-2 rounded-xl border px-4 py-2 text-sm font-medium transition-colors ${
                    feedback === "positive"
                      ? "bg-green-100 border-green-400 text-green-700"
                      : "border-border hover:bg-muted"
                  }`}
                >
                  <ThumbsUp className="w-4 h-4" /> Accurate
                </button>
                <button
                  onClick={() => setFeedback("negative")}
                  className={`flex items-center gap-2 rounded-xl border px-4 py-2 text-sm font-medium transition-colors ${
                    feedback === "negative"
                      ? "bg-red-100 border-red-400 text-red-700"
                      : "border-border hover:bg-muted"
                  }`}
                >
                  <ThumbsDown className="w-4 h-4" /> Needs review
                </button>
              </div>
              {feedback && (
                <p className="text-xs text-muted-foreground mt-2">
                  {feedback === "positive"
                    ? "✓ Thank you — feedback recorded."
                    : "✓ Flagged for clinical review. Thank you."}
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Error state */}
      {state.status === "error" && (
        <Card className="border-red-200 bg-red-50">
          <CardContent className="p-6 flex items-center gap-3 text-red-700">
            <AlertTriangle className="w-5 h-5 shrink-0" />
            <div>
              <p className="font-semibold">Analysis failed</p>
              <p className="text-sm mt-0.5">{state.error ?? "Please try again."}</p>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
