import { Check } from 'lucide-react';
import { useI18n } from '../../i18n';
import { apiRequest } from '../../api';
import type { BootstrapPayload, JourneyStage } from '../../types';

const STAGES: JourneyStage[] = [
  'registration',
  'consultation',
  'investigations',
  'treatment',
  'discharge',
  'follow_up',
];

export function JourneyModule({
  data,
  onRefresh,
  onToast,
}: {
  data: BootstrapPayload;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, isError?: boolean) => void;
}) {
  const { t } = useI18n();
  const { user, patients } = data;
  const canEdit = user.role === 'staff' || user.role === 'doctor' || user.role === 'admin';

  async function updateStage(patientId: string, journeyStage: JourneyStage) {
    try {
      await apiRequest(`/api/patients/${patientId}/journey`, {
        method: 'PATCH',
        body: JSON.stringify({ journeyStage }),
      });
      await onRefresh();
      onToast(t.common.successSaved);
    } catch (err) {
      onToast(err instanceof Error ? err.message : t.common.errorGeneric, true);
    }
  }

  return (
    <div className="space-y-6 animate-view-in">
      <div>
        <h2 className="text-2xl font-bold text-white">{t.journey.title}</h2>
        <p className="text-sm text-slate-400 mt-1">{t.journey.subtitle}</p>
      </div>

      <div className="space-y-5">
        {patients.map((patient) => {
          const activeIndex = STAGES.indexOf(patient.journeyStage);
          return (
            <div key={patient.patientId} className="glass-surface rounded-xl p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="text-xs font-mono text-cyan-300 tabular-nums">{patient.patientId}</div>
                  <h3 className="text-lg font-semibold text-white mt-0.5">{patient.name}</h3>
                </div>
                <div className="flex flex-wrap items-center gap-6 text-sm">
                  <div>
                    <div className="text-xs text-slate-400">{t.journey.currentStage}</div>
                    <div className="font-semibold text-cyan-300">{t.journey[patient.journeyStage]}</div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-400">{t.journey.queuePosition}</div>
                    <div className="font-semibold text-white tabular-nums">#{patient.queueNumber}</div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-400">{t.journey.estimatedWait}</div>
                    <div className="font-semibold text-white tabular-nums">{patient.estimatedWaitMinutes} {t.common.minutes}</div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
                {STAGES.map((stage, idx) => {
                  const done = idx < activeIndex;
                  const current = idx === activeIndex;
                  return (
                    <button
                      key={stage}
                      type="button"
                      disabled={!canEdit}
                      onClick={() => canEdit && void updateStage(patient.patientId, stage)}
                      className={`rounded-lg border px-3 py-3 text-left transition-colors ${
                        current
                          ? 'border-cyan-400 bg-cyan-500/20 text-white'
                          : done
                            ? 'border-emerald-500/40 bg-emerald-950/30 text-emerald-200'
                            : 'border-slate-800 bg-slate-950/50 text-slate-400'
                      } ${canEdit ? 'cursor-pointer hover:border-cyan-400/70' : 'cursor-default'}`}
                    >
                      <div className="flex items-center justify-between text-[11px] font-mono tabular-nums mb-1">
                        <span>0{idx + 1}</span>
                        {done && <Check className="w-3.5 h-3.5 text-emerald-300" />}
                      </div>
                      <div className="text-xs font-medium truncate">{t.journey[stage]}</div>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
