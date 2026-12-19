import { useState, type FormEvent } from 'react';
import { CalendarPlus } from 'lucide-react';
import { useI18n } from '../../i18n';
import { apiRequest } from '../../api';
import type { AppointmentStatus, BootstrapPayload } from '../../types';

export function AppointmentsModule({
  data,
  onRefresh,
  onToast,
}: {
  data: BootstrapPayload;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, isError?: boolean) => void;
}) {
  const { t } = useI18n();
  const { user, patients, doctors, appointments } = data;
  const [patientId, setPatientId] = useState(patients[0]?.patientId || '');
  const [doctorId, setDoctorId] = useState(doctors[0]?.id || '');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [time, setTime] = useState('11:00 AM');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleBook(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await apiRequest('/api/appointments', {
        method: 'POST',
        body: JSON.stringify({ patientId: user.patientId || patientId, doctorId, date, time, reason }),
      });
      setReason('');
      await onRefresh();
      onToast(t.common.successSaved);
    } catch (err) {
      onToast(err instanceof Error ? err.message : t.common.errorGeneric, true);
    } finally {
      setBusy(false);
    }
  }

  async function handleStatus(id: string, status: AppointmentStatus) {
    try {
      await apiRequest(`/api/appointments/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await onRefresh();
      onToast(t.common.successSaved);
    } catch (err) {
      onToast(err instanceof Error ? err.message : t.common.errorGeneric, true);
    }
  }

  const canBook = user.role !== 'caregiver';
  const canManage = user.role === 'staff' || user.role === 'doctor' || user.role === 'admin';

  return (
    <div className="space-y-6 animate-view-in">
      <div>
        <h2 className="text-2xl font-bold text-white">{t.appointments.title}</h2>
        <p className="text-sm text-slate-400 mt-1">{t.appointments.subtitle}</p>
      </div>

      {canBook && (
        <form onSubmit={handleBook} className="glass-surface rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2 text-white font-semibold">
            <CalendarPlus className="w-4 h-4 text-cyan-300" />
            <h3>{t.appointments.bookNew}</h3>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {user.role !== 'patient' && (
              <select
                value={patientId}
                onChange={(e) => setPatientId(e.target.value)}
                className="rounded-lg bg-slate-950/80 border border-slate-700 px-3 py-2 text-sm text-white"
              >
                {patients.map((p) => (
                  <option key={p.patientId} value={p.patientId}>
                    {p.name} ({p.patientId})
                  </option>
                ))}
              </select>
            )}
            <select
              value={doctorId}
              onChange={(e) => setDoctorId(e.target.value)}
              className="rounded-lg bg-slate-950/80 border border-slate-700 px-3 py-2 text-sm text-white"
            >
              {doctors.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} · {t.availability[d.availability || 'available']}
                </option>
              ))}
            </select>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="rounded-lg bg-slate-950/80 border border-slate-700 px-3 py-2 text-sm text-white"
            />
            <select
              value={time}
              onChange={(e) => setTime(e.target.value)}
              className="rounded-lg bg-slate-950/80 border border-slate-700 px-3 py-2 text-sm text-white"
            >
              {['09:30 AM', '10:30 AM', '11:00 AM', '12:15 PM', '02:00 PM', '03:30 PM', '05:00 PM'].map((slot) => (
                <option key={slot} value={slot}>{slot}</option>
              ))}
            </select>
            <input
              type="text"
              required
              placeholder={t.appointments.reason}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="rounded-lg bg-slate-950/80 border border-slate-700 px-3 py-2 text-sm text-white placeholder-slate-500"
            />
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={busy}
              className="rounded-lg bg-cyan-500 hover:bg-cyan-400 px-5 py-2 text-sm font-semibold text-slate-950 cursor-pointer disabled:opacity-60"
            >
              {t.appointments.bookNew}
            </button>
          </div>
        </form>
      )}

      <div className="glass-surface rounded-xl p-6 overflow-x-auto">
        {appointments.length === 0 ? (
          <p className="text-sm text-slate-400">{t.common.noData}</p>
        ) : (
          <table className="w-full text-sm text-left">
            <thead className="text-xs text-slate-400 border-b border-slate-800">
              <tr>
                <th className="py-2.5 pr-3 font-medium">{t.common.patient}</th>
                <th className="py-2.5 px-3 font-medium">{t.common.doctor}</th>
                <th className="py-2.5 px-3 font-medium">{t.common.date} / {t.common.time}</th>
                <th className="py-2.5 px-3 font-medium">{t.journey.queuePosition}</th>
                <th className="py-2.5 px-3 font-medium">{t.common.status}</th>
                {canManage && <th className="py-2.5 pl-3 font-medium text-right">{t.common.actions}</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {appointments.map((apt) => (
                <tr key={apt.id} className="hover:bg-slate-800/25">
                  <td className="py-3 pr-3">
                    <div className="text-white font-medium">{apt.patientName}</div>
                    <div className="text-xs font-mono text-slate-400 tabular-nums">{apt.patientId} · {apt.reason}</div>
                  </td>
                  <td className="py-3 px-3">
                    <div className="text-slate-200">{apt.doctorName}</div>
                    <div className="text-xs text-slate-400">{apt.department}</div>
                  </td>
                  <td className="py-3 px-3 text-slate-200 tabular-nums whitespace-nowrap">
                    {apt.date} · {apt.time}
                  </td>
                  <td className="py-3 px-3 text-slate-300 tabular-nums whitespace-nowrap">
                    #{apt.queuePosition} · {apt.estimatedWaitMinutes} {t.common.minutes}
                  </td>
                  <td className="py-3 px-3 whitespace-nowrap">
                    <span className={`text-xs font-medium ${
                      apt.status === 'completed'
                        ? 'text-emerald-300'
                        : apt.status === 'missed' || apt.status === 'cancelled'
                          ? 'text-rose-300'
                          : apt.status === 'in_progress'
                            ? 'text-cyan-300'
                            : 'text-amber-300'
                    }`}>
                      {t.appointments[apt.status]}
                    </span>
                  </td>
                  {canManage && (
                    <td className="py-3 pl-3 text-right whitespace-nowrap space-x-2">
                      {apt.status === 'scheduled' && (
                        <button
                          type="button"
                          onClick={() => handleStatus(apt.id, 'checked_in')}
                          className="text-xs font-medium text-cyan-300 hover:text-cyan-200 cursor-pointer"
                        >
                          {t.appointments.checkIn}
                        </button>
                      )}
                      {(apt.status === 'scheduled' || apt.status === 'checked_in') && (
                        <button
                          type="button"
                          onClick={() => handleStatus(apt.id, 'in_progress')}
                          className="text-xs font-medium text-blue-300 hover:text-blue-200 cursor-pointer"
                        >
                          {t.appointments.startVisit}
                        </button>
                      )}
                      {apt.status !== 'completed' && (
                        <button
                          type="button"
                          onClick={() => handleStatus(apt.id, 'completed')}
                          className="text-xs font-medium text-emerald-300 hover:text-emerald-200 cursor-pointer"
                        >
                          {t.appointments.completeVisit}
                        </button>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
