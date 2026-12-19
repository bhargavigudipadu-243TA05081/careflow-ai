import { useState } from 'react';
import { CheckCircle2, FileText } from 'lucide-react';
import { useI18n } from '../../i18n';
import { apiRequest } from '../../api';
import type { BootstrapPayload } from '../../types';

export function DischargeModule({
  data,
  onRefresh,
  onToast,
}: {
  data: BootstrapPayload;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, isError?: boolean) => void;
}) {
  const { t, lang } = useI18n();
  const { user, patients, dischargeDrafts } = data;
  const [selectedPid, setSelectedPid] = useState(patients[0]?.patientId || '');
  const [busy, setBusy] = useState(false);

  const canDraft = user.role === 'doctor' || user.role === 'staff' || user.role === 'admin';
  const canApprove = user.role === 'doctor';

  async function handleGenerate() {
    if (!selectedPid) return;
    setBusy(true);
    try {
      await apiRequest('/api/ai/discharge-draft', {
        method: 'POST',
        body: JSON.stringify({ patientId: selectedPid, language: lang }),
      });
      await onRefresh();
      onToast(t.common.successSaved);
    } catch (err) {
      onToast(err instanceof Error ? err.message : t.common.errorGeneric, true);
    } finally {
      setBusy(false);
    }
  }

  async function handleApprove(draftId: string) {
    setBusy(true);
    try {
      await apiRequest(`/api/discharge/${draftId}/approve`, {
        method: 'PATCH',
        body: JSON.stringify({}),
      });
      await onRefresh();
      onToast(t.common.successSaved);
    } catch (err) {
      onToast(err instanceof Error ? err.message : t.common.errorGeneric, true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6 animate-view-in">
      <div>
        <h2 className="text-2xl font-bold text-white">{t.discharge.title}</h2>
        <p className="text-sm text-slate-400 mt-1">{t.discharge.subtitle}</p>
      </div>

      {canDraft && patients.length > 0 && (
        <div className="glass-surface rounded-xl p-5 flex flex-wrap items-center gap-3">
          <select
            value={selectedPid}
            onChange={(e) => setSelectedPid(e.target.value)}
            className="rounded-lg bg-slate-950/80 border border-slate-700 px-3 py-2 text-sm text-white"
          >
            {patients.map((p) => (
              <option key={p.patientId} value={p.patientId}>
                {p.name} ({p.patientId})
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleGenerate()}
            className="inline-flex items-center gap-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 px-4 py-2 text-sm font-semibold text-slate-950 cursor-pointer disabled:opacity-60"
          >
            <FileText className="w-4 h-4" />
            {busy ? t.discharge.generating : t.discharge.generateDraft}
          </button>
        </div>
      )}

      {dischargeDrafts.length === 0 ? (
        <div className="glass-surface rounded-xl p-6 text-sm text-slate-400">{t.common.noData}</div>
      ) : (
        <div className="space-y-5">
          {dischargeDrafts.map((draft) => (
            <article key={draft.id} className="glass-surface rounded-xl p-6 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800 pb-4">
                <div>
                  <div className="text-xs font-mono text-cyan-300 tabular-nums">{draft.patientId} · {draft.language.toUpperCase()}</div>
                  <h3 className="text-lg font-semibold text-white mt-0.5">{draft.patientName}</h3>
                </div>
                <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                  draft.approved ? 'text-emerald-300' : 'text-amber-300'
                }`}>
                  {draft.approved && <CheckCircle2 className="w-4 h-4" />}
                  {draft.approved ? `${t.discharge.approvedStatus} (${draft.approvedBy})` : t.discharge.draftStatus}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-sm">
                <div>
                  <h4 className="text-xs font-semibold text-slate-400 mb-1">{t.discharge.summary}</h4>
                  <p className="text-slate-200 leading-relaxed">{draft.summary}</p>
                </div>
                <div>
                  <h4 className="text-xs font-semibold text-slate-400 mb-1">{t.discharge.patientInstructions}</h4>
                  <p className="text-slate-200 leading-relaxed">{draft.patientInstructions}</p>
                </div>
                <div>
                  <h4 className="text-xs font-semibold text-slate-400 mb-1">{t.discharge.medicationSchedule}</h4>
                  <p className="text-slate-200 leading-relaxed">{draft.medicationSchedule}</p>
                </div>
                <div>
                  <h4 className="text-xs font-semibold text-slate-400 mb-1">{t.discharge.followUpInstructions}</h4>
                  <p className="text-slate-200 leading-relaxed">{draft.followUpInstructions}</p>
                </div>
              </div>

              <div className="rounded-lg border border-rose-500/35 bg-rose-950/30 p-3 text-xs text-rose-200">
                <span className="font-semibold">{t.discharge.warningSigns}: </span>
                {draft.warningSigns}
              </div>

              {canApprove && !draft.approved && (
                <div className="flex justify-end pt-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleApprove(draft.id)}
                    className="rounded-lg bg-emerald-500 hover:bg-emerald-400 px-5 py-2 text-sm font-semibold text-slate-950 cursor-pointer"
                  >
                    {t.discharge.approveBtn}
                  </button>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
