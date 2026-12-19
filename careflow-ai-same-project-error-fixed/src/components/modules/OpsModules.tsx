import { useState, type FormEvent } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, Star } from 'lucide-react';
import { useI18n } from '../../i18n';
import { apiRequest } from '../../api';
import { VoiceDictationButton } from '../VoiceDictationButton';
import { playAlertSound } from '../../alertSound';
import type {
  AlertPriority,
  AlertStatus,
  BootstrapPayload,
  DoctorAvailabilityStatus,
  FeedbackStatus,
} from '../../types';

const AVAILABILITY_OPTIONS: DoctorAvailabilityStatus[] = [
  'available',
  'in_consultation',
  'on_leave',
  'unavailable',
  'emergency_duty',
];

export function AvailabilityModule({
  data,
  onRefresh,
  onToast,
}: {
  data: BootstrapPayload;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, isError?: boolean) => void;
}) {
  const { t } = useI18n();
  const { user, doctors } = data;
  const [busyId, setBusyId] = useState<string | null>(null);

  async function updateStatus(docId: string, availability: DoctorAvailabilityStatus) {
    setBusyId(docId);
    try {
      await apiRequest(`/api/doctors/${docId}/availability`, {
        method: 'PATCH',
        body: JSON.stringify({ availability }),
      });
      await onRefresh();
      onToast(t.availability.statusUpdated);
    } catch (err) {
      onToast(err instanceof Error ? err.message : t.common.errorGeneric, true);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6 animate-view-in">
      <div>
        <h2 className="text-2xl font-bold text-white">{t.availability.title}</h2>
        <p className="text-sm text-slate-400 mt-1">{t.availability.subtitle}</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {doctors.map((doc) => {
          const status = doc.availability || 'available';
          const canEdit = user.role === 'admin' || (user.role === 'doctor' && user.id === doc.id);
          const color =
            status === 'available'
              ? 'text-emerald-300'
              : status === 'emergency_duty'
                ? 'text-rose-300'
                : status === 'in_consultation'
                  ? 'text-amber-300'
                  : 'text-slate-400';

          return (
            <div key={doc.id} className="glass-surface rounded-xl p-6 space-y-4">
              <div>
                <h3 className="text-lg font-semibold text-white">{doc.name}</h3>
                <p className="text-xs text-slate-400 mt-0.5">{doc.department} · {doc.specialty}</p>
              </div>
              <div className="text-sm">
                <span className="text-slate-400 text-xs">{t.common.status}: </span>
                <span className={`font-semibold ${color}`}>{t.availability[status]}</span>
              </div>
              {canEdit && (
                <div className="pt-2 border-t border-slate-800 space-y-2">
                  <label className="block text-xs text-slate-400">{t.availability.updateMyStatus}</label>
                  <select
                    disabled={busyId === doc.id}
                    value={status}
                    onChange={(e) => void updateStatus(doc.id, e.target.value as DoctorAvailabilityStatus)}
                    className="w-full rounded-lg bg-slate-950/80 border border-slate-700 px-3 py-2 text-sm text-white"
                  >
                    {AVAILABILITY_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>{t.availability[opt]}</option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function AlertsModule({
  data,
  onRefresh,
  onToast,
}: {
  data: BootstrapPayload;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, isError?: boolean) => void;
}) {
  const { t } = useI18n();
  const { user, patients, alerts } = data;
  const [symptoms, setSymptoms] = useState('');
  const [priority, setPriority] = useState<AlertPriority>('high');
  const [patientId, setPatientId] = useState(patients[0]?.patientId || '');
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const canManage = user.role === 'doctor' || user.role === 'staff' || user.role === 'admin';

  async function handleRaise(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await apiRequest('/api/alerts', {
        method: 'POST',
        body: JSON.stringify({ patientId: user.patientId || patientId, symptoms, priority }),
      });
      setSymptoms('');
      playAlertSound(priority);
      await onRefresh();
      onToast(t.common.successSaved);
    } catch (err) {
      onToast(err instanceof Error ? err.message : t.common.errorGeneric, true);
    } finally {
      setBusy(false);
    }
  }

  async function handleUpdate(id: string, status: AlertStatus) {
    try {
      const trimmed = (notes[id] || '').trim();
      await apiRequest(`/api/alerts/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status,
          ...(trimmed ? { resolutionNote: trimmed } : { preserveIfEmpty: true }),
        }),
      });
      if (trimmed) {
        setNotes((prev) => ({ ...prev, [id]: '' }));
      }
      await onRefresh();
      onToast(t.common.successSaved);
    } catch (err) {
      onToast(err instanceof Error ? err.message : t.common.errorGeneric, true);
    }
  }

  return (
    <div className="space-y-6 animate-view-in">
      <div>
        <h2 className="text-2xl font-bold text-white">{t.alerts.title}</h2>
        <p className="text-sm text-slate-400 mt-1">{t.alerts.subtitle}</p>
      </div>

      <div className="rounded-xl border border-rose-500/40 bg-rose-950/35 p-4 flex items-start gap-3 text-xs text-rose-100 leading-relaxed">
        <AlertTriangle className="w-5 h-5 text-rose-300 shrink-0" />
        <span>{t.alerts.emergencyDisclaimer}</span>
      </div>

      <form onSubmit={handleRaise} className="glass-surface rounded-xl p-6 space-y-4">
        <h3 className="text-base font-semibold text-white">{t.alerts.reportAlert}</h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {user.role !== 'patient' && (
            <select
              value={patientId}
              onChange={(e) => setPatientId(e.target.value)}
              className="rounded-lg bg-slate-950/80 border border-slate-700 px-3 py-2 text-sm text-white"
            >
              {patients.map((p) => (
                <option key={p.patientId} value={p.patientId}>{p.name} ({p.patientId})</option>
              ))}
            </select>
          )}
          <select
            value={priority}
            onChange={(e) => setPriority(e.target.value as AlertPriority)}
            className="rounded-lg bg-slate-950/80 border border-slate-700 px-3 py-2 text-sm text-white"
          >
            {(['low', 'medium', 'high', 'critical'] as AlertPriority[]).map((p) => (
              <option key={p} value={p}>{t.alerts[p]}</option>
            ))}
          </select>
          <input
            type="text"
            required
            placeholder={t.alerts.symptomsLabel}
            value={symptoms}
            onChange={(e) => setSymptoms(e.target.value)}
            className="rounded-lg bg-slate-950/80 border border-slate-700 px-3 py-2 text-sm text-white placeholder-slate-500"
          />
        </div>
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={busy}
            className="rounded-lg bg-rose-500 hover:bg-rose-400 px-4 py-2 text-sm font-semibold text-white cursor-pointer"
          >
            {t.alerts.reportAlert}
          </button>
        </div>
      </form>

      {alerts.length === 0 ? (
        <div className="glass-surface rounded-xl p-6 text-sm text-slate-400">{t.alerts.noAlerts}</div>
      ) : (
        <div className="space-y-4">
          {alerts.map((alert) => (
            <div key={alert.id} className="glass-surface rounded-xl p-6 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="text-xs font-mono text-cyan-300 tabular-nums">
                    {alert.patientId} · {new Date(alert.createdAt).toLocaleString()}
                  </div>
                  <h3 className="text-lg font-semibold text-white mt-0.5">{alert.patientName}</h3>
                </div>
                <div className="flex items-center gap-4 text-xs font-semibold">
                  <span className={alert.priority === 'critical' || alert.priority === 'high' ? 'text-rose-300' : 'text-amber-300'}>
                    {t.alerts[alert.priority]}
                  </span>
                  <span className="text-slate-300">{t.alerts[alert.status]}</span>
                </div>
              </div>
              <p className="text-sm text-slate-200">{alert.symptoms}</p>
              <div className="text-xs text-slate-400">
                {t.alerts.assignedDoctor}: <span className="text-slate-200">{alert.assignedDoctorName}</span>
              </div>
              {alert.resolutionNote && (
                <div className="text-xs text-emerald-200 bg-emerald-950/30 border border-emerald-500/30 rounded-lg p-2.5">
                  {alert.resolutionNote}
                </div>
              )}
              {canManage && (
                <div className="space-y-2.5 pt-3 border-t border-slate-800">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-xs font-medium text-slate-300">
                      {alert.resolutionNote ? t.voice.editAlertNote : t.alerts.resolutionNote}
                    </label>
                    <VoiceDictationButton
                      compact
                      onTranscript={(phrase) =>
                        setNotes((prev) => ({
                          ...prev,
                          [alert.id]: prev[alert.id] ? `${prev[alert.id]} ${phrase}` : phrase,
                        }))
                      }
                      onError={(msg) => onToast(msg, true)}
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      placeholder={t.alerts.resolutionNote}
                      value={notes[alert.id] ?? ''}
                      onChange={(e) => setNotes((prev) => ({ ...prev, [alert.id]: e.target.value }))}
                      className="flex-1 min-w-[200px] rounded-lg bg-slate-950/80 border border-slate-700 px-3 py-1.5 text-xs text-white placeholder-slate-500"
                    />
                    <button
                      type="button"
                      disabled={!(notes[alert.id] || '').trim()}
                      onClick={() => void handleUpdate(alert.id, alert.status)}
                      className="rounded-lg border border-slate-600 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-cyan-400/50 hover:text-white cursor-pointer disabled:opacity-40"
                    >
                      {t.voice.saveAlertNote}
                    </button>
                    {alert.status !== 'resolved' && (
                      <>
                        <button
                          type="button"
                          onClick={() => void handleUpdate(alert.id, 'acknowledged')}
                          className="rounded-lg border border-amber-400/40 px-3 py-1.5 text-xs font-medium text-amber-200 hover:bg-amber-500/15 cursor-pointer"
                        >
                          {t.alerts.acknowledgeBtn}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleUpdate(alert.id, 'in_review')}
                          className="rounded-lg border border-cyan-400/40 px-3 py-1.5 text-xs font-medium text-cyan-200 hover:bg-cyan-500/15 cursor-pointer"
                        >
                          {t.alerts.reviewBtn}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleUpdate(alert.id, 'resolved')}
                          className="rounded-lg bg-emerald-500 hover:bg-emerald-400 px-3 py-1.5 text-xs font-semibold text-slate-950 cursor-pointer"
                        >
                          {t.alerts.resolveBtn}
                        </button>
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function WorklogModule({
  data,
  onRefresh,
  onToast,
}: {
  data: BootstrapPayload;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, isError?: boolean) => void;
}) {
  const { t } = useI18n();
  const { user, worklogs } = data;
  const [patientsConsulted, setPatientsConsulted] = useState(8);
  const [reportsReviewed, setReportsReviewed] = useState(5);
  const [proceduresCompleted, setProceduresCompleted] = useState(1);
  const [pendingInvestigations, setPendingInvestigations] = useState(2);
  const [followUpsCompleted, setFollowUpsCompleted] = useState(4);
  const [tasksRemaining, setTasksRemaining] = useState(1);
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);

  const totalConsults = worklogs.reduce((s, w) => s + w.patientsConsulted, 0);
  const totalReviews = worklogs.reduce((s, w) => s + w.reportsReviewed, 0);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await apiRequest('/api/worklogs', {
        method: 'POST',
        body: JSON.stringify({
          patientsConsulted,
          reportsReviewed,
          proceduresCompleted,
          pendingInvestigations,
          followUpsCompleted,
          tasksRemaining,
          notes,
        }),
      });
      setNotes('');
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
        <h2 className="text-2xl font-bold text-white">{t.worklog.title}</h2>
        <p className="text-sm text-slate-400 mt-1">{t.worklog.subtitle}</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="glass-surface rounded-xl p-5">
          <div className="text-xs text-slate-400">{t.worklog.totalConsults}</div>
          <div className="text-3xl font-bold text-cyan-300 tabular-nums mt-1">{totalConsults}</div>
        </div>
        <div className="glass-surface rounded-xl p-5">
          <div className="text-xs text-slate-400">{t.worklog.totalReviews}</div>
          <div className="text-3xl font-bold text-emerald-300 tabular-nums mt-1">{totalReviews}</div>
        </div>
      </div>

      {user.role === 'doctor' && (
        <form onSubmit={handleSubmit} className="glass-surface rounded-xl p-6 space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {[
              { label: t.worklog.patientsConsulted, val: patientsConsulted, set: setPatientsConsulted },
              { label: t.worklog.reportsReviewed, val: reportsReviewed, set: setReportsReviewed },
              { label: t.worklog.proceduresCompleted, val: proceduresCompleted, set: setProceduresCompleted },
              { label: t.worklog.pendingInvestigations, val: pendingInvestigations, set: setPendingInvestigations },
              { label: t.worklog.followUpsCompleted, val: followUpsCompleted, set: setFollowUpsCompleted },
              { label: t.worklog.tasksRemaining, val: tasksRemaining, set: setTasksRemaining },
            ].map((field) => (
              <div key={field.label}>
                <label className="block text-[11px] text-slate-400 mb-1">{field.label}</label>
                <input
                  type="number"
                  min={0}
                  value={field.val}
                  onChange={(e) => field.set(Number(e.target.value))}
                  className="w-full rounded-lg bg-slate-950/80 border border-slate-700 px-3 py-2 text-sm text-white tabular-nums"
                />
              </div>
            ))}
          </div>
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-medium text-slate-300">{t.worklog.importantNotes}</label>
              <VoiceDictationButton
                onTranscript={(phrase) =>
                  setNotes((prev) => (prev ? `${prev} ${phrase}` : phrase))
                }
                onError={(msg) => onToast(msg, true)}
              />
            </div>
            <textarea
              rows={3}
              placeholder={t.worklog.importantNotes}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full rounded-lg bg-slate-950/80 border border-slate-700 px-3.5 py-2 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
            />
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={busy}
              className="rounded-lg bg-cyan-500 hover:bg-cyan-400 px-5 py-2 text-sm font-semibold text-slate-950 cursor-pointer"
            >
              {t.worklog.saveEntry}
            </button>
          </div>
        </form>
      )}

      <div className="glass-surface rounded-xl p-6 overflow-x-auto">
        <h3 className="text-base font-semibold text-white mb-4">{t.worklog.historyTitle}</h3>
        <table className="w-full text-sm text-left">
          <thead className="text-xs text-slate-400 border-b border-slate-800">
            <tr>
              <th className="py-2 pr-3 font-medium">{t.common.date}</th>
              <th className="py-2 px-3 font-medium">{t.common.doctor}</th>
              <th className="py-2 px-3 font-medium text-right">{t.worklog.patientsConsulted}</th>
              <th className="py-2 px-3 font-medium text-right">{t.worklog.reportsReviewed}</th>
              <th className="py-2 px-3 font-medium text-right">{t.worklog.proceduresCompleted}</th>
              <th className="py-2 pl-3 font-medium">{t.common.notes}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {worklogs.map((w) => (
              <tr key={w.id}>
                <td className="py-2.5 pr-3 tabular-nums text-cyan-300 whitespace-nowrap">{w.date}</td>
                <td className="py-2.5 px-3 text-white">{w.doctorName}</td>
                <td className="py-2.5 px-3 text-right tabular-nums text-slate-200">{w.patientsConsulted}</td>
                <td className="py-2.5 px-3 text-right tabular-nums text-slate-200">{w.reportsReviewed}</td>
                <td className="py-2.5 px-3 text-right tabular-nums text-slate-200">{w.proceduresCompleted}</td>
                <td className="py-2.5 pl-3 text-slate-400 max-w-xs truncate">{w.notes}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function FeedbackModule({
  data,
  onRefresh,
  onToast,
}: {
  data: BootstrapPayload;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, isError?: boolean) => void;
}) {
  const { t } = useI18n();
  const { user, feedback } = data;
  const [overallRating, setOverallRating] = useState(5);
  const [doctorRating, setDoctorRating] = useState(5);
  const [staffRating, setStaffRating] = useState(5);
  const [waitingTimeRating, setWaitingTimeRating] = useState(4);
  const [suggestions, setSuggestions] = useState('');
  const [complaint, setComplaint] = useState('');
  const [filterStatus, setFilterStatus] = useState<'all' | FeedbackStatus>('all');
  const [busy, setBusy] = useState(false);

  const isAdmin = user.role === 'admin';
  const filtered = feedback.filter((f) => filterStatus === 'all' || f.status === filterStatus);

  const chartData = [
    {
      label: t.feedback.overallRating.split(' ')[0],
      val: feedback.length ? Number((feedback.reduce((s, f) => s + f.overallRating, 0) / feedback.length).toFixed(1)) : 0,
    },
    {
      label: t.roles.doctor,
      val: feedback.length ? Number((feedback.reduce((s, f) => s + f.doctorRating, 0) / feedback.length).toFixed(1)) : 0,
    },
    {
      label: t.roles.staff,
      val: feedback.length ? Number((feedback.reduce((s, f) => s + f.staffRating, 0) / feedback.length).toFixed(1)) : 0,
    },
    {
      label: t.journey.estimatedWait,
      val: feedback.length ? Number((feedback.reduce((s, f) => s + f.waitingTimeRating, 0) / feedback.length).toFixed(1)) : 0,
    },
  ];

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await apiRequest('/api/feedback', {
        method: 'POST',
        body: JSON.stringify({
          overallRating,
          doctorRating,
          staffRating,
          waitingTimeRating,
          suggestions,
          complaint,
        }),
      });
      setSuggestions('');
      setComplaint('');
      await onRefresh();
      onToast(t.feedback.submitted);
    } catch (err) {
      onToast(err instanceof Error ? err.message : t.common.errorGeneric, true);
    } finally {
      setBusy(false);
    }
  }

  async function updateFbStatus(id: string, status: FeedbackStatus) {
    try {
      await apiRequest(`/api/feedback/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await onRefresh();
      onToast(t.common.successSaved);
    } catch (err) {
      onToast(err instanceof Error ? err.message : t.common.errorGeneric, true);
    }
  }

  function RatingRow({ label, value, onChange }: { label: string; value: number; onChange: (n: number) => void }) {
    return (
      <div className="flex items-center justify-between gap-4">
        <span className="text-sm text-slate-200">{label}</span>
        <div className="flex items-center gap-1">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => onChange(n)}
              className="p-1 cursor-pointer"
              aria-label={`${n} / 5`}
            >
              <Star className={`w-5 h-5 ${n <= value ? 'fill-amber-400 text-amber-400' : 'text-slate-600'}`} />
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-view-in">
      <div>
        <h2 className="text-2xl font-bold text-white">{isAdmin ? t.feedback.adminTitle : t.feedback.title}</h2>
        <p className="text-sm text-slate-400 mt-1">{t.feedback.subtitle}</p>
      </div>

      {!isAdmin && (user.role === 'patient' || user.role === 'caregiver') && (
        <form onSubmit={handleSubmit} className="glass-surface rounded-xl p-6 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <RatingRow label={t.feedback.overallRating} value={overallRating} onChange={setOverallRating} />
            <RatingRow label={t.feedback.doctorRating} value={doctorRating} onChange={setDoctorRating} />
            <RatingRow label={t.feedback.staffRating} value={staffRating} onChange={setStaffRating} />
            <RatingRow label={t.feedback.waitingRating} value={waitingTimeRating} onChange={setWaitingTimeRating} />
          </div>
          <textarea
            rows={2}
            placeholder={t.feedback.suggestions}
            value={suggestions}
            onChange={(e) => setSuggestions(e.target.value)}
            className="w-full rounded-lg bg-slate-950/80 border border-slate-700 px-3.5 py-2 text-sm text-white placeholder-slate-500"
          />
          <textarea
            rows={2}
            placeholder={t.feedback.complaint}
            value={complaint}
            onChange={(e) => setComplaint(e.target.value)}
            className="w-full rounded-lg bg-slate-950/80 border border-slate-700 px-3.5 py-2 text-sm text-white placeholder-slate-500"
          />
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={busy}
              className="rounded-lg bg-cyan-500 hover:bg-cyan-400 px-5 py-2 text-sm font-semibold text-slate-950 cursor-pointer"
            >
              {t.feedback.submitBtn}
            </button>
          </div>
        </form>
      )}

      {isAdmin && (
        <div className="glass-surface rounded-xl p-6">
          <h3 className="text-base font-semibold text-white mb-4">{t.feedback.chartTitle}</h3>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={200}>
              <BarChart data={chartData} margin={{ top: 8, right: 12, left: -18, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                <XAxis dataKey="label" tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis domain={[0, 5]} tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ background: '#0f172a', border: '1px solid rgba(148,163,184,0.2)', borderRadius: 8 }} />
                <Bar dataKey="val" name={t.feedback.chartAxisRating} fill="#22d3ee" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      <div className="glass-surface rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-base font-semibold text-white">{t.nav.feedback}</h3>
          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-950/70 border border-slate-800">
            {(['all', 'new', 'reviewed', 'in_action', 'resolved'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setFilterStatus(st)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer ${
                  filterStatus === st ? 'bg-cyan-500/20 text-cyan-200' : 'text-slate-400 hover:text-white'
                }`}
              >
                {st === 'all'
                  ? t.common.all
                  : st === 'new'
                    ? t.feedback.statusNew
                    : st === 'reviewed'
                      ? t.feedback.statusReviewed
                      : st === 'in_action'
                        ? t.feedback.statusInAction
                        : t.feedback.statusResolved}
              </button>
            ))}
          </div>
        </div>

        <div className="divide-y divide-slate-800/80">
          {filtered.map((fb) => (
            <div key={fb.id} className="py-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className="font-medium text-white">{fb.patientName}</span>
                  <span className="text-xs font-mono text-slate-400 ml-2 tabular-nums">{fb.patientId} · {fb.overallRating}/5</span>
                </div>
                {isAdmin ? (
                  <select
                    value={fb.status}
                    onChange={(e) => void updateFbStatus(fb.id, e.target.value as FeedbackStatus)}
                    className="rounded-lg bg-slate-950/80 border border-slate-700 px-2.5 py-1 text-xs text-white"
                  >
                    <option value="new">{t.feedback.statusNew}</option>
                    <option value="reviewed">{t.feedback.statusReviewed}</option>
                    <option value="in_action">{t.feedback.statusInAction}</option>
                    <option value="resolved">{t.feedback.statusResolved}</option>
                  </select>
                ) : (
                  <span className="text-xs text-cyan-300">
                    {fb.status === 'new'
                      ? t.feedback.statusNew
                      : fb.status === 'reviewed'
                        ? t.feedback.statusReviewed
                        : fb.status === 'in_action'
                          ? t.feedback.statusInAction
                          : t.feedback.statusResolved}
                  </span>
                )}
              </div>
              {fb.suggestions && <p className="text-sm text-slate-200">{fb.suggestions}</p>}
              {fb.complaint && <p className="text-xs text-rose-300">{fb.complaint}</p>}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function AdminConsoleModule({
  section,
  data,
  onRefresh,
  onToast,
}: {
  section: 'adminUsers' | 'adminAudit' | 'adminConfig';
  data: BootstrapPayload;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, isError?: boolean) => void;
}) {
  const { t } = useI18n();
  const [hospitalName, setHospitalName] = useState(data.systemConfig.hospitalName);
  const [helpline, setHelpline] = useState(data.systemConfig.emergencyHelpline);
  const [waitMin, setWaitMin] = useState(data.systemConfig.defaultWaitPerPatientMin);
  const [autoEsc, setAutoEsc] = useState(data.systemConfig.enableAutoAlertEscalation);

  async function toggleUserActive(id: string, active: boolean) {
    try {
      await apiRequest(`/api/admin/users/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ active }),
      });
      await onRefresh();
      onToast(t.common.successSaved);
    } catch (err) {
      onToast(err instanceof Error ? err.message : t.common.errorGeneric, true);
    }
  }

  async function saveConfig(e: FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/config', {
        method: 'PATCH',
        body: JSON.stringify({
          hospitalName,
          emergencyHelpline: helpline,
          defaultWaitPerPatientMin: Number(waitMin),
          enableAutoAlertEscalation: autoEsc,
        }),
      });
      await onRefresh();
      onToast(t.common.successSaved);
    } catch (err) {
      onToast(err instanceof Error ? err.message : t.common.errorGeneric, true);
    }
  }

  if (section === 'adminUsers') {
    return (
      <div className="space-y-6 animate-view-in">
        <h2 className="text-2xl font-bold text-white">{t.admin.usersTitle}</h2>
        <div className="glass-surface rounded-xl p-6 overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-xs text-slate-400 border-b border-slate-800">
              <tr>
                <th className="py-2.5 pr-3 font-medium">{t.auth.fullName}</th>
                <th className="py-2.5 px-3 font-medium">{t.auth.email}</th>
                <th className="py-2.5 px-3 font-medium">{t.admin.role}</th>
                <th className="py-2.5 px-3 font-medium">{t.common.status}</th>
                <th className="py-2.5 pl-3 font-medium text-right">{t.common.actions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {data.allUsers.map((u) => (
                <tr key={u.id}>
                  <td className="py-3 pr-3 text-white font-medium">{u.name}</td>
                  <td className="py-3 px-3 text-slate-300">{u.email}</td>
                  <td className="py-3 px-3 text-cyan-300">{t.roles[u.role]}</td>
                  <td className="py-3 px-3">
                    <span className={u.active ? 'text-emerald-300 text-xs' : 'text-rose-300 text-xs'}>
                      {u.active ? t.common.active : t.common.inactive}
                    </span>
                  </td>
                  <td className="py-3 pl-3 text-right">
                    {u.id !== data.user.id && (
                      <button
                        type="button"
                        onClick={() => void toggleUserActive(u.id, !u.active)}
                        className="text-xs font-medium text-cyan-300 hover:text-cyan-200 cursor-pointer"
                      >
                        {t.admin.toggleActive}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (section === 'adminAudit') {
    return (
      <div className="space-y-6 animate-view-in">
        <h2 className="text-2xl font-bold text-white">{t.admin.auditTitle}</h2>
        <div className="glass-surface rounded-xl p-6 overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-xs text-slate-400 border-b border-slate-800">
              <tr>
                <th className="py-2.5 pr-3 font-medium">{t.admin.timestamp}</th>
                <th className="py-2.5 px-3 font-medium">{t.admin.actor}</th>
                <th className="py-2.5 px-3 font-medium">{t.admin.role}</th>
                <th className="py-2.5 px-3 font-medium">{t.admin.action}</th>
                <th className="py-2.5 pl-3 font-medium">{t.admin.target}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {data.auditLogs.map((log) => (
                <tr key={log.id}>
                  <td className="py-2.5 pr-3 text-xs font-mono text-slate-400 tabular-nums whitespace-nowrap">
                    {new Date(log.timestamp).toLocaleString()}
                  </td>
                  <td className="py-2.5 px-3 text-white">{log.actorName}</td>
                  <td className="py-2.5 px-3 text-cyan-300 text-xs">{t.roles[log.actorRole]}</td>
                  <td className="py-2.5 px-3 text-slate-200">{log.action}</td>
                  <td className="py-2.5 pl-3 text-xs font-mono text-slate-400">{log.target}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-view-in">
      <h2 className="text-2xl font-bold text-white">{t.admin.configTitle}</h2>
      <form onSubmit={saveConfig} className="glass-surface rounded-xl p-6 space-y-4 max-w-2xl">
        <div>
          <label className="block text-xs text-slate-400 mb-1.5">{t.admin.hospitalName}</label>
          <input
            type="text"
            value={hospitalName}
            onChange={(e) => setHospitalName(e.target.value)}
            className="w-full rounded-lg bg-slate-950/80 border border-slate-700 px-3.5 py-2 text-sm text-white"
          />
        </div>
        <div>
          <label className="block text-xs text-slate-400 mb-1.5">{t.admin.helpline}</label>
          <input
            type="text"
            value={helpline}
            onChange={(e) => setHelpline(e.target.value)}
            className="w-full rounded-lg bg-slate-950/80 border border-slate-700 px-3.5 py-2 text-sm text-white"
          />
        </div>
        <div>
          <label className="block text-xs text-slate-400 mb-1.5">{t.admin.waitTimePerPatient}</label>
          <input
            type="number"
            min={5}
            max={60}
            value={waitMin}
            onChange={(e) => setWaitMin(Number(e.target.value))}
            className="w-full rounded-lg bg-slate-950/80 border border-slate-700 px-3.5 py-2 text-sm text-white tabular-nums"
          />
        </div>
        <label className="flex items-center gap-3 text-sm text-slate-200 cursor-pointer pt-1">
          <input
            type="checkbox"
            checked={autoEsc}
            onChange={(e) => setAutoEsc(e.target.checked)}
            className="accent-cyan-500 w-4 h-4"
          />
          {t.admin.autoEscalation}
        </label>
        <div className="flex justify-end pt-2">
          <button
            type="submit"
            className="rounded-lg bg-cyan-500 hover:bg-cyan-400 px-5 py-2 text-sm font-semibold text-slate-950 cursor-pointer"
          >
            {t.common.save}
          </button>
        </div>
      </form>
    </div>
  );
}
