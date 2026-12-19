import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Clock,
  FileText,
  Users,
  ArrowRight,
  Star,
} from 'lucide-react';
import { useI18n } from '../../i18n';
import type { BootstrapPayload } from '../../types';
import { SafeImage } from '../SafeImage';
import { ROLE_MEDIA } from '../../roleMedia';

export type NavSection =
  | 'overview'
  | 'registration'
  | 'appointments'
  | 'symptoms'
  | 'aiAssistant'
  | 'chatbot'
  | 'reports'
  | 'journey'
  | 'handover'
  | 'discharge'
  | 'followup'
  | 'availability'
  | 'alerts'
  | 'worklog'
  | 'feedback'
  | 'adminUsers'
  | 'adminAudit'
  | 'adminConfig';

export function OverviewModule({
  data,
  onNavigate,
}: {
  data: BootstrapPayload;
  onNavigate: (section: NavSection) => void;
}) {
  const { t } = useI18n();
  const { user, patients, appointments, reports, careTasks, alerts, feedback, doctors } = data;
  const primaryPatient = patients[0];
  const roleMedia = ROLE_MEDIA[user.role];

  const openAlerts = alerts.filter((a) => a.status !== 'resolved');
  const completedTasks = careTasks.filter((tk) => tk.completed).length;
  const pendingTasks = careTasks.filter((tk) => !tk.completed).length;
  const overdueTasks = careTasks.filter((tk) => tk.overdue && !tk.completed).length;
  const avgOverallRating = feedback.length
    ? (feedback.reduce((sum, f) => sum + f.overallRating, 0) / feedback.length).toFixed(1)
    : '—';

  const stageCounts = [
    'registration',
    'consultation',
    'investigations',
    'treatment',
    'discharge',
    'follow_up',
  ].map((stage) => ({
    stage: t.journey[stage as keyof typeof t.journey],
    count: patients.filter((p) => p.journeyStage === stage).length,
  }));

  const ratingData = [
    {
      category: t.feedback.overallRating.split(' ')[0],
      score: feedback.length
        ? Number((feedback.reduce((s, f) => s + f.overallRating, 0) / feedback.length).toFixed(1))
        : 0,
    },
    {
      category: t.roles.doctor,
      score: feedback.length
        ? Number((feedback.reduce((s, f) => s + f.doctorRating, 0) / feedback.length).toFixed(1))
        : 0,
    },
    {
      category: t.roles.staff,
      score: feedback.length
        ? Number((feedback.reduce((s, f) => s + f.staffRating, 0) / feedback.length).toFixed(1))
        : 0,
    },
    {
      category: t.journey.estimatedWait,
      score: feedback.length
        ? Number((feedback.reduce((s, f) => s + f.waitingTimeRating, 0) / feedback.length).toFixed(1))
        : 0,
    },
  ];

  const kpis =
    user.role === 'admin'
      ? [
          { label: t.modules.patientsActive, value: patients.length, icon: Users, accent: 'text-cyan-300' },
          { label: t.modules.activeAlerts, value: openAlerts.length, icon: AlertTriangle, accent: 'text-rose-300' },
          { label: t.modules.upcomingAppts, value: appointments.filter((a) => a.status !== 'completed').length, icon: Calendar, accent: 'text-blue-300' },
          { label: t.modules.avgRating, value: `${avgOverallRating} / 5`, icon: Star, accent: 'text-emerald-300' },
        ]
      : user.role === 'doctor' || user.role === 'staff'
        ? [
            { label: t.modules.patientsActive, value: patients.length, icon: Users, accent: 'text-cyan-300' },
            { label: t.modules.activeAlerts, value: openAlerts.length, icon: AlertTriangle, accent: 'text-rose-300' },
            { label: t.modules.reportsCount, value: reports.filter((r) => !r.doctorReviewed).length, icon: FileText, accent: 'text-amber-300' },
            { label: t.modules.upcomingAppts, value: appointments.filter((a) => a.status === 'checked_in' || a.status === 'in_progress').length, icon: Clock, accent: 'text-emerald-300' },
          ]
        : [
            { label: t.modules.tasksCompleted, value: completedTasks, icon: CheckCircle2, accent: 'text-emerald-300' },
            { label: t.modules.pendingTasks, value: pendingTasks, icon: Clock, accent: 'text-amber-300' },
            { label: t.modules.overdueTasks, value: overdueTasks, icon: AlertTriangle, accent: 'text-rose-300' },
            { label: t.modules.reportsCount, value: reports.length, icon: FileText, accent: 'text-cyan-300' },
          ];

  const continuityPct = primaryPatient?.continuityScore ?? 100;

  return (
    <div className="space-y-6 animate-view-in">
      {/* Hero Greeting with bespoke role background photography */}
      <div className="relative rounded-2xl overflow-hidden border border-slate-700/45 min-h-[196px] flex items-stretch shadow-lg">
        <SafeImage
          key={roleMedia.bgUrl}
          src={roleMedia.bgUrl}
          alt={roleMedia.alt}
          className="absolute inset-0 w-full h-full object-cover object-center"
        />
        <div className={`absolute inset-0 ${roleMedia.heroScrim}`} />
        <div className="relative z-10 w-full p-6 sm:p-8 flex flex-col justify-between gap-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1.5">
              <div className="text-xs text-cyan-300 font-medium">
                {t.roles[user.role]}
                {user.patientId ? ` · ${user.patientId}` : ''}
                {user.department ? ` · ${user.department}` : ''}
              </div>
              <h2 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
                {user.name}
              </h2>
              <p className="text-sm text-slate-300 max-w-2xl">
                {t.brand.hospitalSubtitle}
              </p>
            </div>
            <div className="inline-flex items-center rounded-full border border-teal-300/45 bg-teal-950/60 px-4 py-1.5 text-[11px] sm:text-xs font-bold tracking-[0.18em] text-teal-200 backdrop-blur-sm shadow-sm shrink-0">
              {t.brand.caption}
            </div>
          </div>
          <div className="flex flex-wrap gap-3 pt-1">
            {user.role === 'patient' && (
              <>
                <button
                  type="button"
                  onClick={() => onNavigate('aiAssistant')}
                  className="inline-flex items-center gap-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 px-4 py-2 text-sm font-semibold text-slate-950 transition-colors cursor-pointer"
                >
                  {t.nav.aiAssistant}
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('journey')}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900/70 hover:border-cyan-400/50 px-4 py-2 text-sm font-medium text-slate-100 transition-colors cursor-pointer"
                >
                  {t.nav.journey}
                </button>
              </>
            )}
            {user.role === 'doctor' && (
              <>
                <button
                  type="button"
                  onClick={() => onNavigate('handover')}
                  className="inline-flex items-center gap-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 px-4 py-2 text-sm font-semibold text-slate-950 transition-colors cursor-pointer"
                >
                  {t.nav.handover}
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('alerts')}
                  className="inline-flex items-center gap-2 rounded-lg border border-rose-500/40 bg-rose-950/40 hover:bg-rose-950/70 px-4 py-2 text-sm font-medium text-rose-200 transition-colors cursor-pointer"
                >
                  {t.nav.alerts} ({openAlerts.length})
                </button>
              </>
            )}
            {user.role === 'staff' && (
              <button
                type="button"
                onClick={() => onNavigate('journey')}
                className="inline-flex items-center gap-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 px-4 py-2 text-sm font-semibold text-slate-950 transition-colors cursor-pointer"
              >
                {t.nav.journey}
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
            {user.role === 'admin' && (
              <button
                type="button"
                onClick={() => onNavigate('feedback')}
                className="inline-flex items-center gap-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 px-4 py-2 text-sm font-semibold text-slate-950 transition-colors cursor-pointer"
              >
                {t.feedback.adminTitle}
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
            {user.role === 'caregiver' && (
              <button
                type="button"
                onClick={() => onNavigate('followup')}
                className="inline-flex items-center gap-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 px-4 py-2 text-sm font-semibold text-slate-950 transition-colors cursor-pointer"
              >
                {t.nav.followup}
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* KPI Row — Single level, tabular numerals */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map((item) => {
          const Icon = item.icon;
          return (
            <div key={item.label} className="glass-surface rounded-xl p-5 flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between text-slate-400">
                <span className="text-xs font-medium">{item.label}</span>
                <Icon className={`w-4 h-4 ${item.accent}`} />
              </div>
              <div className="text-2xl sm:text-3xl font-bold text-white tabular-nums">{item.value}</div>
            </div>
          );
        })}
      </div>

      {/* Main Split: Continuity Score / Journey Chart + Active Alerts / Doctors */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 glass-surface rounded-xl p-6 flex flex-col justify-between gap-5">
          {user.role === 'admin' ? (
            <>
              <div>
                <h3 className="text-base font-semibold text-white">{t.admin.chartPatientsTitle}</h3>
                <p className="text-xs text-slate-400 mt-0.5">{t.journey.subtitle}</p>
              </div>
              <div className="h-60 w-full">
                <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={200}>
                  <BarChart data={stageCounts} margin={{ top: 8, right: 12, left: -18, bottom: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                    <XAxis dataKey="stage" tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis allowDecimals={false} tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
                    <Tooltip
                      contentStyle={{ background: '#0f172a', border: '1px solid rgba(148,163,184,0.2)', borderRadius: 8, color: '#f8fafc' }}
                    />
                    <Bar dataKey="count" name={t.admin.chartCount} fill="#22d3ee" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </>
          ) : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <h3 className="text-base font-semibold text-white">{t.modules.continuityTitle}</h3>
                  <p className="text-xs text-slate-400 mt-1 max-w-md">{t.modules.continuityDisclaimer}</p>
                </div>
                <span className="text-3xl font-bold text-cyan-300 tabular-nums">{continuityPct}%</span>
              </div>
              <div className="w-full h-3 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-cyan-400 via-blue-500 to-emerald-400 transition-all duration-300"
                  style={{ width: `${continuityPct}%` }}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-slate-800/80 text-sm">
                <div>
                  <div className="text-xs text-slate-400">{t.journey.currentStage}</div>
                  <div className="font-medium text-white mt-0.5">
                    {primaryPatient ? t.journey[primaryPatient.journeyStage] : '—'}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-400">{t.journey.queuePosition}</div>
                  <div className="font-medium text-white tabular-nums mt-0.5">
                    #{primaryPatient?.queueNumber ?? '—'}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-400">{t.journey.estimatedWait}</div>
                  <div className="font-medium text-white tabular-nums mt-0.5">
                    {primaryPatient ? `${primaryPatient.estimatedWaitMinutes} ${t.common.minutes}` : '—'}
                  </div>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Right panel: Feedback ratings for Admin OR Doctor availability snapshot */}
        <div className="lg:col-span-5 glass-surface rounded-xl p-6 flex flex-col justify-between gap-4">
          {user.role === 'admin' ? (
            <>
              <div>
                <h3 className="text-base font-semibold text-white">{t.feedback.chartTitle}</h3>
                <p className="text-xs text-slate-400 mt-0.5">{t.feedback.chartAxisRating}</p>
              </div>
              <div className="h-60 w-full">
                <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={200}>
                  <BarChart data={ratingData} margin={{ top: 8, right: 12, left: -18, bottom: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                    <XAxis dataKey="category" tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis domain={[0, 5]} tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
                    <Tooltip
                      contentStyle={{ background: '#0f172a', border: '1px solid rgba(148,163,184,0.2)', borderRadius: 8, color: '#f8fafc' }}
                    />
                    <Bar dataKey="score" name={t.feedback.chartAxisRating} fill="#10b981" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-semibold text-white">{t.availability.title}</h3>
                <button
                  type="button"
                  onClick={() => onNavigate('availability')}
                  className="text-xs font-medium text-cyan-300 hover:text-cyan-200 cursor-pointer"
                >
                  {t.common.all}
                </button>
              </div>
              <div className="divide-y divide-slate-800/80">
                {doctors.map((doc) => {
                  const status = doc.availability || 'available';
                  const color =
                    status === 'available'
                      ? 'text-emerald-300'
                      : status === 'emergency_duty'
                        ? 'text-rose-300'
                        : status === 'in_consultation'
                          ? 'text-amber-300'
                          : 'text-slate-400';
                  return (
                    <div key={doc.id} className="py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-white truncate">{doc.name}</div>
                        <div className="text-xs text-slate-400 truncate">{doc.department}</div>
                      </div>
                      <span className={`text-xs font-medium whitespace-nowrap shrink-0 ${color}`}>
                        {t.availability[status]}
                      </span>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Recent open alerts / reminders strip */}
      <div className="glass-surface rounded-xl p-6">
        <div className="flex items-center justify-between gap-3 mb-4">
          <h3 className="text-base font-semibold text-white">{t.followup.notificationsTitle}</h3>
          <span className="text-xs text-slate-400 tabular-nums">{data.notifications.length}</span>
        </div>
        {data.notifications.length === 0 ? (
          <p className="text-sm text-slate-400">{t.common.noData}</p>
        ) : (
          <div className="divide-y divide-slate-800/70">
            {data.notifications.slice(0, 4).map((item) => (
              <div key={item.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm font-medium text-white">{item.title}</div>
                  <div className="text-xs text-slate-400 mt-0.5">{item.message}</div>
                </div>
                <div className="text-xs text-slate-500 tabular-nums whitespace-nowrap">
                  {new Date(item.createdAt).toLocaleString()}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
