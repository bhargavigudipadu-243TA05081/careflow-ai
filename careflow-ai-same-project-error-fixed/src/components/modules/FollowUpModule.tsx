import { CheckCircle2, Circle, AlertTriangle } from 'lucide-react';
import { useI18n } from '../../i18n';
import { apiRequest } from '../../api';
import type { BootstrapPayload } from '../../types';

export function FollowUpModule({
  data,
  onRefresh,
  onToast,
}: {
  data: BootstrapPayload;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, isError?: boolean) => void;
}) {
  const { t } = useI18n();
  const { careTasks, notifications, patients } = data;

  async function toggleTask(id: string, completed: boolean) {
    try {
      await apiRequest(`/api/tasks/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ completed }),
      });
      await onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : t.common.errorGeneric, true);
    }
  }

  async function markNotificationRead(id: string) {
    try {
      await apiRequest(`/api/notifications/${id}/read`, { method: 'PATCH' });
      await onRefresh();
    } catch {
      // Ignore quiet notification error
    }
  }

  return (
    <div className="space-y-6 animate-view-in">
      <div>
        <h2 className="text-2xl font-bold text-white">{t.followup.title}</h2>
        <p className="text-sm text-slate-400 mt-1">{t.followup.subtitle}</p>
      </div>

      {/* Continuity Score Disclaimer & Breakdown */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {patients.slice(0, 3).map((p) => (
          <div key={p.patientId} className="glass-surface rounded-xl p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono text-cyan-300 tabular-nums">{p.patientId}</span>
              <span className="text-xl font-bold text-white tabular-nums">{p.continuityScore}%</span>
            </div>
            <div className="text-sm font-medium text-white mt-1">{p.name}</div>
            <div className="w-full h-2 rounded-full bg-slate-800 mt-3 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-emerald-400"
                style={{ width: `${p.continuityScore}%` }}
              />
            </div>
            <p className="text-[11px] text-slate-400 mt-2">{t.modules.continuityDisclaimer}</p>
          </div>
        ))}
      </div>

      {/* Care Tasks Checklist */}
      <div className="glass-surface rounded-xl p-6 space-y-4">
        <h3 className="text-base font-semibold text-white">{t.modules.pendingTasks} & {t.modules.tasksCompleted}</h3>
        {careTasks.length === 0 ? (
          <p className="text-sm text-slate-400">{t.common.noData}</p>
        ) : (
          <div className="divide-y divide-slate-800/80">
            {careTasks.map((task) => (
              <div key={task.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => void toggleTask(task.id, !task.completed)}
                  className="flex items-start gap-3 text-left cursor-pointer group min-w-0"
                >
                  {task.completed ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                  ) : (
                    <Circle className={`w-5 h-5 shrink-0 mt-0.5 ${task.overdue ? 'text-rose-400' : 'text-slate-500 group-hover:text-cyan-300'}`} />
                  )}
                  <div className="min-w-0">
                    <div className={`text-sm font-medium ${task.completed ? 'line-through text-slate-500' : 'text-white'}`}>
                      {task.title}
                    </div>
                    <div className="text-xs text-slate-400 mt-0.5 tabular-nums">
                      {task.patientId} · {task.dueDate}
                      {task.approvedByDoctor ? ` · ${task.approvedByDoctor}` : ''}
                    </div>
                  </div>
                </button>
                <div className="flex items-center gap-3">
                  {task.overdue && !task.completed && (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-rose-300">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      {t.followup.overdueAlert}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => void toggleTask(task.id, !task.completed)}
                    className="text-xs font-medium text-cyan-300 hover:text-cyan-200 cursor-pointer whitespace-nowrap"
                  >
                    {task.completed ? t.followup.markUndo : t.followup.markDone}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Notifications */}
      <div className="glass-surface rounded-xl p-6 space-y-3">
        <h3 className="text-base font-semibold text-white">{t.followup.notificationsTitle}</h3>
        {notifications.length === 0 ? (
          <p className="text-sm text-slate-400">{t.common.noData}</p>
        ) : (
          <div className="divide-y divide-slate-800/80">
            {notifications.map((n) => (
              <div key={n.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                <div className={n.read ? 'opacity-60' : ''}>
                  <div className="text-sm font-medium text-white">{n.title}</div>
                  <div className="text-xs text-slate-400 mt-0.5">{n.message}</div>
                </div>
                {!n.read && (
                  <button
                    type="button"
                    onClick={() => void markNotificationRead(n.id)}
                    className="text-xs font-medium text-cyan-300 hover:text-cyan-200 cursor-pointer"
                  >
                    {t.followup.markRead}
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
