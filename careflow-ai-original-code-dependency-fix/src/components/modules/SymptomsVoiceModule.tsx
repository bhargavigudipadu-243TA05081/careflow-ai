import { useRef, useState, type FormEvent } from 'react';
import { Mic, MicOff, AlertTriangle } from 'lucide-react';
import { useI18n } from '../../i18n';
import { apiRequest } from '../../api';
import type { SymptomCheckResult } from '../../types';

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  onresult: ((ev: { results: ArrayLike<{ 0: { transcript: string } }> }) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export function SymptomsVoiceModule({
  onRefresh,
  onToast,
}: {
  onRefresh: () => Promise<void>;
  onToast: (msg: string, isError?: boolean) => void;
}) {
  const { t, lang } = useI18n();
  const [symptoms, setSymptoms] = useState('');
  const [duration, setDuration] = useState('2 days');
  const [severity, setSeverity] = useState<'mild' | 'moderate' | 'severe'>('moderate');
  const [listening, setListening] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<SymptomCheckResult | null>(null);
  const [error, setError] = useState('');
  const recRef = useRef<SpeechRecognitionInstance | null>(null);

  function toggleVoice() {
    if (listening && recRef.current) {
      recRef.current.stop();
      setListening(false);
      return;
    }
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const Ctor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Ctor) {
      onToast(t.symptoms.voiceUnsupported, true);
      return;
    }
    const rec = new Ctor();
    rec.lang = lang === 'te' ? 'te-IN' : lang === 'hi' ? 'hi-IN' : 'en-IN';
    rec.interimResults = false;
    rec.onresult = (ev) => {
      const spoken = ev.results?.[0]?.[0]?.transcript || '';
      if (spoken) {
        setSymptoms((prev) => (prev ? `${prev} ${spoken}` : spoken));
      }
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    recRef.current = rec;
    setListening(true);
    rec.start();
  }

  async function handleAnalyze(e: FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await apiRequest<SymptomCheckResult>('/api/ai/symptoms', {
        method: 'POST',
        body: JSON.stringify({ symptoms, duration, severity, language: lang }),
      });
      setResult(res);
      if (res.alertCreated) {
        await onRefresh();
        onToast(t.symptoms.autoAlertNote);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t.common.errorGeneric);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6 animate-view-in">
      <div>
        <h2 className="text-2xl font-bold text-white">{t.symptoms.title}</h2>
        <p className="text-sm text-slate-400 mt-1">{t.symptoms.subtitle}</p>
      </div>

      <div className="rounded-xl border border-amber-500/35 bg-amber-950/30 p-4 text-xs text-amber-200 leading-relaxed">
        {t.alerts.emergencyDisclaimer}
      </div>

      <form onSubmit={handleAnalyze} className="glass-surface rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="text-sm font-medium text-white">{t.symptoms.inputLabel}</label>
          <button
            type="button"
            onClick={toggleVoice}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium border transition-colors cursor-pointer ${
              listening
                ? 'border-rose-400/60 bg-rose-500/20 text-rose-200'
                : 'border-cyan-400/40 bg-cyan-500/15 text-cyan-200 hover:bg-cyan-500/25'
            }`}
          >
            {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            {listening ? t.symptoms.voiceStop : t.symptoms.voiceStart}
          </button>
        </div>

        <textarea
          rows={4}
          required
          value={symptoms}
          onChange={(e) => setSymptoms(e.target.value)}
          placeholder={t.symptoms.inputPlaceholder}
          className="w-full rounded-lg bg-slate-950/80 border border-slate-700 px-3.5 py-3 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs text-slate-400 mb-1.5">{t.symptoms.durationLabel}</label>
            <input
              type="text"
              value={duration}
              onChange={(e) => setDuration(e.target.value)}
              className="w-full rounded-lg bg-slate-950/80 border border-slate-700 px-3 py-2 text-sm text-white"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1.5">{t.symptoms.severityLabel}</label>
            <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-slate-950/80 border border-slate-700">
              {(['mild', 'moderate', 'severe'] as const).map((level) => (
                <button
                  key={level}
                  type="button"
                  onClick={() => setSeverity(level)}
                  className={`py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    severity === level ? 'bg-cyan-500/25 text-cyan-200' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {level === 'mild'
                    ? t.symptoms.severityMild
                    : level === 'moderate'
                      ? t.symptoms.severityModerate
                      : t.symptoms.severitySevere}
                </button>
              ))}
            </div>
          </div>
        </div>

        {error && (
          <div className="rounded-lg border border-rose-500/40 bg-rose-950/40 p-3 text-xs text-rose-200">{error}</div>
        )}

        <div className="flex items-center justify-between gap-4 pt-1">
          <span className="text-xs text-slate-400">{t.common.clinicianReviewNote}</span>
          <button
            type="submit"
            disabled={busy}
            className="rounded-lg bg-cyan-500 hover:bg-cyan-400 px-5 py-2.5 text-sm font-semibold text-slate-950 cursor-pointer disabled:opacity-60 whitespace-nowrap"
          >
            {busy ? t.symptoms.analyzing : t.symptoms.analyzeBtn}
          </button>
        </div>
      </form>

      {result && (
        <div className="glass-surface rounded-xl p-6 space-y-5">
          {result.emergencyWarning && (
            <div className="rounded-lg border border-rose-500/60 bg-rose-950/50 p-4 flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-rose-300 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-semibold text-rose-200">{t.symptoms.emergencyTitle}</h3>
                <p className="text-xs text-rose-100 mt-1">{result.emergencyInstructions || t.alerts.emergencyDisclaimer}</p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 border-b border-slate-800 pb-4">
            <div>
              <div className="text-xs text-slate-400">{t.symptoms.suggestedDept}</div>
              <div className="text-lg font-semibold text-cyan-300 mt-1">{result.suggestedDepartment}</div>
            </div>
            <div>
              <div className="text-xs text-slate-400">{t.common.priority}</div>
              <div className={`text-lg font-semibold mt-1 ${
                result.urgency === 'critical' || result.urgency === 'high' ? 'text-rose-300' : 'text-emerald-300'
              }`}>
                {t.alerts[result.urgency]}
              </div>
            </div>
          </div>

          <div>
            <h4 className="text-sm font-semibold text-white mb-1.5">{t.symptoms.guidanceTitle}</h4>
            <p className="text-sm text-slate-200 leading-relaxed">{result.guidance}</p>
          </div>

          <div>
            <h4 className="text-sm font-semibold text-white mb-2">{t.symptoms.followUpTitle}</h4>
            <ul className="space-y-1.5 text-sm text-slate-300 list-disc list-inside">
              {result.followUpQuestions.map((q) => (
                <li key={q}>{q}</li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
