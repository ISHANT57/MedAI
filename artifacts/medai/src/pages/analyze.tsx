import { useState, useRef, useCallback } from "react";
import { useAnalyzeSymptoms } from "@workspace/api-client-react";
import {
  Stethoscope, AlertTriangle, ShieldAlert, CheckCircle2,
  FlaskConical, Mic, MicOff, Download, Brain, Languages,
  TrendingUp, Zap,
} from "lucide-react";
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
    analyzingBtn: "Analyzing Case...",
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
    validationOk: "Output validated — no invented data detected.",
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
    validationOk: "आउटपुट सत्यापित — कोई असत्य डेटा नहीं मिला।",
    validationWarn: "सत्यापन चेतावनी",
  },
} as const;
type Lang = keyof typeof LANG;

// ─── Severity styles ──────────────────────────────────────────────────────────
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
  { key: "subjective" as const, label: "S — Subjective" },
  { key: "objective"  as const, label: "O — Objective"  },
  { key: "assessment" as const, label: "A — Assessment"  },
  { key: "plan"       as const, label: "P — Plan"        },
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
        <div className={`h-full rounded-full transition-all ${color}`} style={{ width: `${pct}%` }} />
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
  redFlags: string[];
  severity: string;
  triageDecision: string;
  confidence: number;
  lang: Lang;
}) {
  const t = LANG[lang];
  const isUrgent = triageDecision === "refer_immediately" || triageDecision === "urgent_care";
  const factors: string[] = [];

  if (redFlags.length > 0)
    factors.push(`${redFlags.length} red flag${redFlags.length > 1 ? "s" : ""} detected: ${redFlags.slice(0, 2).join("; ")}${redFlags.length > 2 ? "…" : ""}`);
  if (severity === "high")
    factors.push("Overall case severity classified as HIGH — requires escalation.");
  if (severity === "medium")
    factors.push("Moderate clinical concern — monitoring required.");
  if (isUrgent && redFlags.length === 0)
    factors.push("Clinical presentation pattern consistent with urgent referral criteria.");
  if (confidence >= 85)
    factors.push(`AI confidence is high (${confidence}%) — supporting this decision.`);
  if (confidence < 70)
    factors.push(`AI confidence is lower (${confidence}%) — consider adding more clinical detail.`);
  if (!isUrgent && redFlags.length === 0)
    factors.push("No danger signs or red flags identified — safe for community management.");

  return (
    <Card className="border-indigo-200 bg-indigo-50/50">
      <CardHeader className="pb-3">
        <CardTitle className="text-sm flex items-center gap-2 text-indigo-800">
          <Brain className="w-4 h-4" />
          {t.whyDecision}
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
  symptoms: string;
  decision: string;
  severity: string;
  confidence: number;
  redFlags: string[];
  soap: { subjective: string; objective: string; assessment: string; plan: string };
}) {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF();
  const margin = 20;
  let y = margin;

  const line = (text: string, size = 11, bold = false) => {
    doc.setFontSize(size);
    doc.setFont("helvetica", bold ? "bold" : "normal");
    const lines = doc.splitTextToSize(text, 170);
    doc.text(lines, margin, y);
    y += lines.length * (size * 0.45) + 2;
  };
  const gap = (n = 6) => { y += n; };
  const rule = () => { doc.setDrawColor(180); doc.line(margin, y, 190, y); gap(4); };

  // Header
  doc.setFillColor(239, 68, 68);
  doc.rect(0, 0, 210, 22, "F");
  doc.setTextColor(255, 255, 255);
  line("URGENT REFERRAL LETTER — MedAI Clinical Decision Support", 14, true);
  doc.setTextColor(0, 0, 0);
  y = 30;

  line(`Date: ${new Date().toLocaleString()}`, 10);
  gap();
  rule();

  line("PATIENT PRESENTATION", 12, true);
  gap(3);
  line(params.symptoms);
  gap();
  rule();

  line("CLINICAL DECISION", 12, true);
  gap(3);
  line(`Decision: ${params.decision}`, 11, true);
  line(`Severity: ${params.severity.toUpperCase()}`);
  line(`AI Confidence: ${params.confidence}%`);
  gap();
  rule();

  if (params.redFlags.length > 0) {
    line("RED FLAGS IDENTIFIED", 12, true);
    gap(3);
    params.redFlags.forEach((f) => line(`• ${f}`));
    gap();
    rule();
  }

  line("SOAP NOTE SUMMARY", 12, true);
  gap(3);
  line("Subjective:", 10, true); line(params.soap.subjective, 10); gap(2);
  line("Objective:",  10, true); line(params.soap.objective,  10); gap(2);
  line("Assessment:", 10, true); line(params.soap.assessment, 10); gap(2);
  line("Plan:",       10, true); line(params.soap.plan,       10);
  gap();
  rule();

  line("Generated by MedAI Clinical Decision Support System", 9);
  line("This referral is AI-assisted. Final clinical decision rests with the treating physician.", 9);

  doc.save(`referral-${Date.now()}.pdf`);
}

// ─── Voice input — minimal inline types to avoid @types/wicg-speech-api dep ──
interface SREvent { results: { [i: number]: { [i: number]: { transcript: string } } } }
interface SRInstance {
  lang: string; interimResults: boolean; maxAlternatives: number;
  onresult: ((e: SREvent) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  start(): void; stop(): void;
}
interface SRConstructor { new(): SRInstance }
type AnyWindow = Window & {
  SpeechRecognition?: SRConstructor;
  webkitSpeechRecognition?: SRConstructor;
};

function useVoiceInput(onResult: (text: string) => void) {
  const [listening, setListening] = useState(false);
  const recogRef = useRef<SRInstance | null>(null);

  const toggle = useCallback(() => {
    const w = window as unknown as AnyWindow;
    const SR = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!SR) { alert("Voice input not supported in this browser."); return; }

    if (listening) {
      recogRef.current?.stop();
      setListening(false);
      return;
    }

    const recog = new SR();
    recog.lang = "en-IN";
    recog.interimResults = false;
    recog.maxAlternatives = 1;
    recog.onresult = (e: SREvent) => { onResult(e.results[0][0].transcript); };
    recog.onend = () => setListening(false);
    recog.onerror = () => setListening(false);
    recog.start();
    recogRef.current = recog;
    setListening(true);
  }, [listening, onResult]);

  return { listening, toggle };
}

// ─── Main page ────────────────────────────────────────────────────────────────
export default function AnalyzePage() {
  const [symptoms, setSymptoms] = useState("");
  const [lang, setLang] = useState<Lang>("en");
  const analyzeMutation = useAnalyzeSymptoms();
  const t = LANG[lang];

  const handleAnalyze = (text?: string) => {
    const input = text ?? symptoms;
    if (!input.trim()) return;
    if (text) setSymptoms(text);
    analyzeMutation.mutate({ data: { symptoms: input } });
  };

  const { listening, toggle: toggleVoice } = useVoiceInput((text) => {
    setSymptoms((prev) => (prev ? prev + " " + text : text));
  });

  const result = analyzeMutation.data;
  const triageCfg = result ? (TRIAGE_CONFIG[result.triageDecision] ?? TRIAGE_CONFIG.routine_care) : null;
  const severityStyle = result ? (SEVERITY_STYLES[result.severity as keyof typeof SEVERITY_STYLES] ?? SEVERITY_STYLES.low) : null;
  const isUrgent = result ? (result.triageDecision === "refer_immediately" || result.triageDecision === "urgent_care") : false;
  const triageLabel = isUrgent ? t.refer : t.manage;

  const suspiciousFields = result
    ? SOAP_FIELDS.filter((f) => fieldHasInventedData(result[f.key] ?? "", symptoms))
    : [];
  const backendWarnings = result?.summary?.startsWith("VALIDATION:")
    ? result.summary.replace("VALIDATION:", "").trim()
    : null;
  const hasWarnings = suspiciousFields.length > 0 || !!backendWarnings;

  return (
    <div className="p-6 max-w-5xl mx-auto w-full space-y-6">
      {/* Header + Language toggle */}
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-3xl font-bold flex items-center gap-2">
            <Stethoscope className="w-8 h-8 text-primary" />
            {t.title}
          </h1>
          <p className="text-muted-foreground mt-1">{t.subtitle}</p>
        </div>
        <button
          onClick={() => setLang(lang === "en" ? "hi" : "en")}
          className="flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm font-medium hover:bg-muted transition-colors"
        >
          <Languages className="w-4 h-4" />
          {lang === "en" ? "हिन्दी" : "English"}
        </button>
      </div>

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
              disabled={analyzeMutation.isPending}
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
            {/* Voice input button */}
            <button
              type="button"
              onClick={toggleVoice}
              title={listening ? "Stop recording" : "Voice input"}
              className={`absolute bottom-3 right-3 p-2 rounded-full transition-colors ${
                listening
                  ? "bg-red-100 text-red-600 animate-pulse"
                  : "bg-muted text-muted-foreground hover:bg-muted/80"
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
          <Button
            onClick={() => handleAnalyze()}
            disabled={!symptoms.trim() || analyzeMutation.isPending}
            className="w-full sm:w-auto"
          >
            {analyzeMutation.isPending ? t.analyzingBtn : t.analyzeBtn}
          </Button>
        </CardContent>
      </Card>

      {/* Loading */}
      {analyzeMutation.isPending && (
        <Card className="bg-muted border-none">
          <CardContent className="p-12 flex flex-col items-center justify-center text-muted-foreground">
            <Stethoscope className="w-12 h-12 mb-4 animate-bounce text-primary/40" />
            <p className="font-medium">Synthesizing clinical findings...</p>
            <p className="text-sm mt-1">Running validation and SOAP analysis</p>
          </CardContent>
        </Card>
      )}

      {/* Results */}
      {result && !analyzeMutation.isPending && (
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
                  {/* Confidence bar in SOAP header */}
                  <div className="pt-2">
                    <ConfidenceBar value={result.confidence} lang={lang} />
                  </div>
                </CardHeader>
                <CardContent className="pt-5 space-y-5">
                  {SOAP_FIELDS.map(({ key, label }) => {
                    const isSuspicious = suspiciousFields.some((f) => f.key === key);
                    return (
                      <div
                        key={key}
                        className={`rounded-md p-3 -mx-1 transition-colors ${
                          isSuspicious ? "bg-amber-50 border border-amber-300" : ""
                        }`}
                      >
                        <h3 className="font-semibold text-xs uppercase tracking-wider text-muted-foreground mb-1.5 flex items-center gap-1.5">
                          {label}
                          {isSuspicious && (
                            <span className="inline-flex items-center gap-1 text-amber-600 normal-case tracking-normal font-medium text-[10px]">
                              <AlertTriangle className="w-3 h-3" /> possible invented data
                            </span>
                          )}
                        </h3>
                        <p className="text-sm leading-relaxed">{result[key]}</p>
                      </div>
                    );
                  })}
                </CardContent>
              </Card>

              {/* Explainable AI panel */}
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
              {/* Triage decision */}
              {triageCfg && (
                <Card className={`border-2 ${triageCfg.color}`}>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-xs text-muted-foreground uppercase tracking-wider">
                      {t.triageDecision}
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className={`text-xl font-bold ${triageCfg.text}`}>{triageLabel}</p>
                  </CardContent>
                </Card>
              )}

              {/* Red flags */}
              {result.redFlags && result.redFlags.length > 0 ? (
                <Card className="border-red-300">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm flex items-center gap-2 text-red-700">
                      <AlertTriangle className="w-4 h-4" />
                      {t.redFlags} ({result.redFlags.length})
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <ul className="list-disc pl-4 space-y-1.5 text-sm text-red-700 font-medium">
                      {result.redFlags.map((flag: string, i: number) => (
                        <li key={i}>{flag}</li>
                      ))}
                    </ul>
                  </CardContent>
                </Card>
              ) : (
                <Card className="border-green-300 bg-green-50">
                  <CardContent className="p-4 text-sm text-green-700 font-medium">
                    {t.noRedFlags}
                  </CardContent>
                </Card>
              )}

              {/* Referral PDF download — only when urgent */}
              {isUrgent && (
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
                        objective: result.objective,
                        assessment: result.assessment,
                        plan: result.plan,
                      },
                    })
                  }
                >
                  <Download className="w-4 h-4" />
                  {t.downloadReferral}
                </Button>
              )}

              {/* Confidence trend indicator */}
              <Card className="bg-muted/40 border-dashed">
                <CardContent className="p-4">
                  <div className="flex items-center gap-2 mb-2">
                    <TrendingUp className="w-4 h-4 text-muted-foreground" />
                    <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                      Analysis Quality
                    </span>
                  </div>
                  <ConfidenceBar value={result.confidence} lang={lang} />
                </CardContent>
              </Card>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
