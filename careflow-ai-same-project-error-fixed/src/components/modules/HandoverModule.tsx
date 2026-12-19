import { useState, type FormEvent } from 'react';
import { ClipboardCheck, AlertTriangle } from 'lucide-react';
import { useI18n } from '../../i18n';
import { apiRequest } from '../../api';
import { VoiceDictationButton } from '../VoiceDictationButton';
import type { BootstrapPayload } from '../../types';

interface HandoverResult {
  handoverSummary: string;
  keyRisks: string[];
  suggestedFocus: string[];
}

export function HandoverModule({
  data,
  onRefresh,
  onToast,
}: {
  data: BootstrapPayload;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, isError?: boolean) => void;
}) {
  const { t, lang } = useI18n();
  const { patients, reports } = data;
  const [selectedPid, setSelectedPid] = useState(patients[0]?.patientId || '');
  const [busy, setBusy] = useState(false);
  const [savingNote, setSavingNote] = useState(false);
  const [handoverNote, setHandoverNote] = useState('');
  const [result, setResult] = useState<HandoverResult | null>(null);

  const patient = patients.find((p) => p.patientId === selectedPid) || patients[0];
  const patientReports = patient ? reports.filter((r) => r.patientId === patient.patientId) : [];

  async function generateHandover() {
    if (!patient) return;
    setBusy(true);
    setResult(null);
    try {
      const res = await apiRequest<HandoverResult>('/api/ai/handover', {
        method: 'POST',
        body: JSON.stringify({ patientId: patient.patientId, language: lang }),
      });
      setResult(res);
    } catch (err) {
      onToast(err instanceof Error ? err.message : t.common.errorGeneric, true);
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveHandoverNote(e: FormEvent) {
    e.preventDefault();
    if (!patient || !handoverNote.trim()) return;
    setSavingNote(true);
    try {
      await apiRequest(`/api/patients/${patient.patientId}/handover-note`, {
        method: 'POST',
        body: JSON.stringify({ note: handoverNote.trim() }),
      });
      setHandoverNote('');
      await onRefresh();
      onToast(t.common.successSaved);
    } catch (err) {
      onToast(err instanceof Error ? err.message : t.common.errorGeneric, true);
    } finally {
      setSavingNote(false);
    }
  }

  return (
    <div className="space-y-6 animate-view-in">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-white">{t.handover.title}</h2>
          <p className="text-sm text-slate-400 mt-1">{t.handover.subtitle}</p>
        </div>
        {patients.length > 0 && (
          <select
            value={patient?.patientId || ''}
            onChange={(e) => { setSelectedPid(e.target.value); setResult(null); }}
            className="rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
          >
            {patients.map((p) => (
              <option key={p.patientId} value={p.patientId}>
                {p.name} ({p.patientId})
              </option>
            ))}
          </select>
        )}
      </div>

      {patient && (
        <>
          <div className="glass-surface rounded-xl p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800 pb-4">
              <div>
                <div className="text-xs font-mono text-cyan-300 tabular-nums">{patient.patientId}</div>
                <h3 className="text-xl font-semibold text-white">{patient.name}</h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  {patient.age} · {patient.gender} · {t.auth.bloodGroup}: {patient.bloodGroup} · {t.journey[patient.journeyStage]}
                </p>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => void generateHandover()}
                className="inline-flex items-center gap-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 px-4 py-2 text-sm font-semibold text-slate-950 cursor-pointer disabled:opacity-60"
              >
                <ClipboardCheck className="w-4 h-4" />
                {busy ? t.handover.generating : t.handover.generateBtn}
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5 text-sm">
              <div>
                <div className="text-xs font-semibold text-rose-300 mb-1">{t.profile.allergies}</div>
                <div className="text-slate-100">{patient.allergies.join(', ') || '—'}</div>
              </div>
              <div>
                <div className="text-xs font-semibold text-slate-400 mb-1">{t.handover.prevDiagnoses}</div>
                <div className="text-slate-200">{patient.previousDiagnoses.join(', ') || '—'}</div>
              </div>
              <div>
                <div className="text-xs font-semibold text-amber-300 mb-1">{t.handover.pendingInv}</div>
                <div className="text-slate-200">{patient.pendingInvestigations.join(', ') || '—'}</div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-4 border-t border-slate-800">
              <div>
                <h4 className="text-sm font-semibold text-white mb-2">{t.profile.medications}</h4>
                {patient.currentMedications.length === 0 ? (
                  <p className="text-xs text-slate-400">{t.common.noData}</p>
                ) : (
                  <ul className="space-y-2 text-sm text-slate-200">
                    {patient.currentMedications.map((m) => (
                      <li key={m.name} className="border-b border-slate-800/70 pb-2">
                        <div className="font-medium text-white">{m.name}</div>
                        <div className="text-xs text-slate-400">{m.schedule} · {m.approvedBy}</div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div>
                <h4 className="text-sm font-semibold text-white mb-2">{t.handover.prevConsultations}</h4>
                {patient.previousConsultations.length === 0 ? (
                  <p className="text-xs text-slate-400">{t.common.noData}</p>
                ) : (
                  <ul className="space-y-2 text-sm text-slate-200">
                    {patient.previousConsultations.map((c, idx) => (
                      <li key={`${c.date}-${idx}`} className="border-b border-slate-800/70 pb-2">
                        <div className="text-xs text-cyan-300 tabular-nums">{c.date} · {c.doctorName} ({c.department})</div>
                        <div className="text-xs text-slate-300 mt-0.5">{c.note}</div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            <div className="pt-4 border-t border-slate-800">
              <h4 className="text-sm font-semibold text-white mb-2">{t.reports.abnormalValues}</h4>
              {patientReports.flatMap((r) => r.abnormalFindings).length === 0 ? (
                <p className="text-xs text-slate-400">{t.common.noData}</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {patientReports.flatMap((r) =>
                    r.abnormalFindings.map((f, idx) => (
                      <div key={`${r.id}-${f.test}-${idx}`} className="rounded-lg border border-slate-800 bg-slate-950/60 p-3">
                        <div className="text-xs text-slate-400">{f.test}</div>
                        <div className="text-sm font-semibold text-rose-300 tabular-nums mt-0.5">
                          {f.value} {f.unit}
                        </div>
                        <div className="text-[11px] text-slate-500 tabular-nums">Ref: {f.referenceRange}</div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          </div>

          <form onSubmit={handleSaveHandoverNote} className="glass-surface rounded-xl p-6 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-sm font-semibold text-white">{t.voice.handoverNoteLabel}</label>
              <VoiceDictationButton
                onTranscript={(phrase) =>
                  setHandoverNote((prev) => (prev ? `${prev} ${phrase}` : phrase))
                }
                onError={(msg) => onToast(msg, true)}
              />
            </div>
            <textarea
              rows={3}
              required
              value={handoverNote}
              onChange={(e) => setHandoverNote(e.target.value)}
              placeholder={t.voice.handoverNotePlaceholder}
              className="w-full rounded-lg bg-slate-950/80 border border-slate-700 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
            />
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingNote || !handoverNote.trim()}
                className="rounded-lg bg-emerald-500 hover:bg-emerald-400 px-4 py-2 text-sm font-semibold text-slate-950 cursor-pointer disabled:opacity-50"
              >
                {t.voice.saveHandoverNote}
              </button>
            </div>
          </form>

          {result && (
            <div className="glass-surface rounded-xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-cyan-300">{t.handover.handoverResult}</h3>
                <span className="text-xs text-slate-400">{t.common.clinicianReviewNote}</span>
              </div>
              <p className="text-sm text-slate-100 leading-relaxed whitespace-pre-wrap">{result.handoverSummary}</p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-slate-800">
                <div>
                  <h4 className="text-xs font-semibold text-rose-300 mb-2 flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    {t.handover.keyRisks}
                  </h4>
                  <ul className="list-disc list-inside space-y-1 text-xs text-slate-200">
                    {result.keyRisks.map((risk) => (
                      <li key={risk}>{risk}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h4 className="text-xs font-semibold text-emerald-300 mb-2">{t.handover.suggestedFocus}</h4>
                  <ul className="list-disc list-inside space-y-1 text-xs text-slate-200">
                    {result.suggestedFocus.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
