import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Calendar,
  ClipboardCheck,
  ClipboardList,
  Clock,
  FileText,
  HeartHandshake,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Mic,
  Settings,
  ShieldCheck,
  Star,
  UserCircle,
  Users,
  Volume2,
  VolumeX,
  X,
  Route,
  FileOutput,
} from 'lucide-react';
import { I18nProvider, useI18n } from './i18n';
import { apiRequest, setAuthToken } from './api';
import type { BootstrapPayload, UrgentAlert, UserProfile, UserRole } from './types';
import { LoginView } from './components/LoginView';
import { LanguageSwitch } from './components/LanguageSwitch';
import { SafeImage } from './components/SafeImage';
import { FloatingAiBot } from './components/FloatingAiBot';
import {
  isAlertSoundEnabled,
  playAlertSound,
  setAlertSoundEnabled,
  unlockAlertAudio,
} from './alertSound';
import { stopBotSpeech } from './botAudio';
import { ROLE_MEDIA } from './roleMedia';
import { OverviewModule, type NavSection } from './components/modules/OverviewModule';
import { ProfileFamilyModule } from './components/modules/ProfileFamilyModule';
import { AppointmentsModule } from './components/modules/AppointmentsModule';
import { SymptomsVoiceModule } from './components/modules/SymptomsVoiceModule';
import { AiReportCareAssistant } from './components/modules/AiReportCareAssistant';
import { ChatbotModule } from './components/modules/ChatbotModule';
import { ReportsModule } from './components/modules/ReportsModule';
import { JourneyModule } from './components/modules/JourneyModule';
import { HandoverModule } from './components/modules/HandoverModule';
import { DischargeModule } from './components/modules/DischargeModule';
import { FollowUpModule } from './components/modules/FollowUpModule';
import {
  AdminConsoleModule,
  AlertsModule,
  AvailabilityModule,
  FeedbackModule,
  WorklogModule,
} from './components/modules/OpsModules';

const ROLE_NAV: Record<UserRole, { id: NavSection; icon: typeof LayoutDashboard }[]> = {
  patient: [
    { id: 'overview', icon: LayoutDashboard },
    { id: 'aiAssistant', icon: MessageSquare },
    { id: 'registration', icon: UserCircle },
    { id: 'appointments', icon: Calendar },
    { id: 'symptoms', icon: Mic },
    { id: 'journey', icon: Route },
    { id: 'discharge', icon: FileOutput },
    { id: 'followup', icon: HeartHandshake },
    { id: 'availability', icon: Clock },
    { id: 'alerts', icon: AlertTriangle },
    { id: 'feedback', icon: Star },
  ],
  doctor: [
    { id: 'overview', icon: LayoutDashboard },
    { id: 'aiAssistant', icon: MessageSquare },
    { id: 'handover', icon: ClipboardCheck },
    { id: 'alerts', icon: AlertTriangle },
    { id: 'reports', icon: FileText },
    { id: 'appointments', icon: Calendar },
    { id: 'journey', icon: Route },
    { id: 'discharge', icon: FileOutput },
    { id: 'availability', icon: Clock },
    { id: 'worklog', icon: ClipboardList },
    { id: 'registration', icon: UserCircle },
  ],
  staff: [
    { id: 'overview', icon: LayoutDashboard },
    { id: 'aiAssistant', icon: MessageSquare },
    { id: 'registration', icon: UserCircle },
    { id: 'appointments', icon: Calendar },
    { id: 'journey', icon: Route },
    { id: 'alerts', icon: AlertTriangle },
    { id: 'reports', icon: FileText },
    { id: 'availability', icon: Clock },
    { id: 'followup', icon: HeartHandshake },
  ],
  admin: [
    { id: 'overview', icon: LayoutDashboard },
    { id: 'aiAssistant', icon: MessageSquare },
    { id: 'feedback', icon: Star },
    { id: 'alerts', icon: AlertTriangle },
    { id: 'availability', icon: Clock },
    { id: 'worklog', icon: ClipboardList },
    { id: 'adminUsers', icon: Users },
    { id: 'adminAudit', icon: ShieldCheck },
    { id: 'adminConfig', icon: Settings },
    { id: 'registration', icon: UserCircle },
    { id: 'appointments', icon: Calendar },
    { id: 'reports', icon: FileText },
  ],
  caregiver: [
    { id: 'overview', icon: LayoutDashboard },
    { id: 'aiAssistant', icon: MessageSquare },
    { id: 'followup', icon: HeartHandshake },
    { id: 'appointments', icon: Calendar },
    { id: 'journey', icon: Route },
    { id: 'discharge', icon: FileOutput },
    { id: 'availability', icon: Clock },
    { id: 'alerts', icon: AlertTriangle },
    { id: 'feedback', icon: Star },
  ],
};

function CareFlowShell() {
  const { t } = useI18n();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [data, setData] = useState<BootstrapPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [section, setSection] = useState<NavSection>('overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [toast, setToast] = useState<{ msg: string; isError: boolean } | null>(null);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => isAlertSoundEnabled());
  const seenAlertIdsRef = useRef<Set<string> | null>(null);

  const showToast = useCallback((msg: string, isError = false) => {
    setToast({ msg, isError });
    window.setTimeout(() => setToast(null), 4000);
  }, []);

  // Unlock browser Web Audio on first user gesture so incoming alert chimes always play
  useEffect(() => {
    const unlock = () => unlockAlertAudio();
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  const loadBootstrap = useCallback(async () => {
    setLoading(true);
    try {
      const payload = await apiRequest<BootstrapPayload>('/api/bootstrap');
      if (seenAlertIdsRef.current === null) {
        seenAlertIdsRef.current = new Set(payload.alerts.map((a) => a.id));
      } else {
        const fresh = payload.alerts.filter(
          (a) => a.status !== 'resolved' && !seenAlertIdsRef.current!.has(a.id)
        );
        payload.alerts.forEach((a) => seenAlertIdsRef.current!.add(a.id));
        if (fresh.length > 0) {
          playAlertSound(fresh[0].priority);
        }
      }
      setData(payload);
      setUser(payload.user);
    } catch (err) {
      showToast(err instanceof Error ? err.message : t.common.errorGeneric, true);
    } finally {
      setLoading(false);
    }
  }, [showToast, t.common.errorGeneric]);

  // Periodically check for newly raised urgent alerts and play chime immediately
  useEffect(() => {
    if (!user) return;
    const interval = window.setInterval(async () => {
      try {
        const latestAlerts = await apiRequest<UrgentAlert[]>('/api/alerts');
        if (seenAlertIdsRef.current === null) {
          seenAlertIdsRef.current = new Set(latestAlerts.map((a) => a.id));
          return;
        }
        const incoming = latestAlerts.filter(
          (a) => a.status !== 'resolved' && !seenAlertIdsRef.current!.has(a.id)
        );
        latestAlerts.forEach((a) => seenAlertIdsRef.current!.add(a.id));
        if (incoming.length > 0) {
          const priorityRank: Record<UrgentAlert['priority'], number> = {
            critical: 4,
            high: 3,
            medium: 2,
            low: 1,
          };
          const topAlert = [...incoming].sort(
            (a, b) => priorityRank[b.priority] - priorityRank[a.priority]
          )[0];
          playAlertSound(topAlert.priority);
          showToast(`${t.alertsSound.newAlertToast}: ${topAlert.patientName}`, true);
          setData((prev) => (prev ? { ...prev, alerts: latestAlerts } : prev));
        }
      } catch {
        // Silent background poll retry on next tick
      }
    }, 10000);
    return () => window.clearInterval(interval);
  }, [user, showToast, t.alertsSound.newAlertToast]);

  function handleToggleSound() {
    const next = !soundEnabled;
    setSoundEnabled(next);
    setAlertSoundEnabled(next);
    if (next) {
      unlockAlertAudio();
      playAlertSound('low', true);
    }
  }

  useEffect(() => {
    if (user && !data) {
      void loadBootstrap();
    }
  }, [user, data, loadBootstrap]);

  useEffect(() => {
    stopBotSpeech();
  }, [section]);

  function handleAuthenticated(profile: UserProfile) {
    stopBotSpeech();
    seenAlertIdsRef.current = null;
    setUser(profile);
    setData(null);
    setSection('overview');
  }

  function handleSignOut() {
    stopBotSpeech();
    seenAlertIdsRef.current = null;
    setAuthToken(null);
    setUser(null);
    setData(null);
    setSection('overview');
  }

  if (!user) {
    return <LoginView onAuthenticated={handleAuthenticated} />;
  }

  const navItems = ROLE_NAV[user.role];
  const roleMedia = ROLE_MEDIA[user.role];

  function renderContent() {
    if (!data) {
      return (
        <div className="glass-surface rounded-xl p-10 text-center text-sm text-slate-300">
          {t.common.loading}
        </div>
      );
    }

    switch (section) {
      case 'overview':
        return <OverviewModule data={data} onNavigate={setSection} />;
      case 'registration':
        return <ProfileFamilyModule data={data} onRefresh={loadBootstrap} onToast={showToast} />;
      case 'appointments':
        return <AppointmentsModule data={data} onRefresh={loadBootstrap} onToast={showToast} />;
      case 'symptoms':
        return <SymptomsVoiceModule onRefresh={loadBootstrap} onToast={showToast} />;
      case 'aiAssistant':
        return <AiReportCareAssistant data={data} onRefresh={loadBootstrap} onToast={showToast} />;
      case 'chatbot':
        return <ChatbotModule data={data} onRefresh={loadBootstrap} />;
      case 'reports':
        return <ReportsModule data={data} onRefresh={loadBootstrap} onToast={showToast} />;
      case 'journey':
        return <JourneyModule data={data} onRefresh={loadBootstrap} onToast={showToast} />;
      case 'handover':
        return <HandoverModule data={data} onRefresh={loadBootstrap} onToast={showToast} />;
      case 'discharge':
        return <DischargeModule data={data} onRefresh={loadBootstrap} onToast={showToast} />;
      case 'followup':
        return <FollowUpModule data={data} onRefresh={loadBootstrap} onToast={showToast} />;
      case 'availability':
        return <AvailabilityModule data={data} onRefresh={loadBootstrap} onToast={showToast} />;
      case 'alerts':
        return <AlertsModule data={data} onRefresh={loadBootstrap} onToast={showToast} />;
      case 'worklog':
        return <WorklogModule data={data} onRefresh={loadBootstrap} onToast={showToast} />;
      case 'feedback':
        return <FeedbackModule data={data} onRefresh={loadBootstrap} onToast={showToast} />;
      case 'adminUsers':
      case 'adminAudit':
      case 'adminConfig':
        return <AdminConsoleModule section={section} data={data} onRefresh={loadBootstrap} onToast={showToast} />;
      default:
        return <OverviewModule data={data} onNavigate={setSection} />;
    }
  }

  return (
    <div className="relative min-h-screen flex bg-[#050b14] text-slate-100">
      {/* Atmospheric Role Background */}
      <div className="fixed inset-0 z-0 pointer-events-none overflow-hidden" aria-hidden="true">
        <SafeImage
          key={roleMedia.bgUrl}
          src={roleMedia.bgUrl}
          alt={roleMedia.alt}
          className="w-full h-full object-cover object-center scale-[1.01] transition-opacity duration-500"
        />
        <div className={`absolute inset-0 ${roleMedia.backdropScrim}`} />
      </div>

      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/60 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-[264px] shrink-0 glass-panel flex flex-col transition-transform duration-200 lg:relative lg:z-10 lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800/80">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-cyan-500/15 border border-cyan-400/35 flex items-center justify-center text-cyan-300 shrink-0">
              <Activity className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold text-white truncate">{t.brand.name}</div>
              <div className="text-[11px] text-cyan-300/80 truncate">{t.roles[user.role]}</div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden text-slate-400 hover:text-white cursor-pointer"
            aria-label={t.common.close}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {navItems.map(({ id, icon: Icon }) => {
            const active = section === id;
            const alertCount =
              id === 'alerts' && data
                ? data.alerts.filter((a) => a.status !== 'resolved').length
                : 0;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setSection(id);
                  setSidebarOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-cyan-500/15 text-cyan-200 border border-cyan-400/30'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800/50 border border-transparent'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-cyan-300' : 'text-slate-400'}`} />
                  <span className="truncate">{t.nav[id]}</span>
                </span>
                {alertCount > 0 && (
                  <span className="text-xs font-mono tabular-nums text-rose-300">{alertCount}</span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800/80 space-y-3">
          <div className="flex items-center gap-3 min-w-0">
            <SafeImage
              src={user.avatarUrl}
              alt={user.name}
              className="w-9 h-9 rounded-full object-cover border border-slate-700 shrink-0"
            />
            <div className="min-w-0">
              <div className="text-xs font-semibold text-white truncate">{user.name}</div>
              <div className="text-[11px] text-slate-400 truncate">{user.email}</div>
            </div>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            className="w-full flex items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-900/70 hover:border-rose-400/50 hover:text-rose-200 px-3 py-2 text-xs font-medium text-slate-300 transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            {t.common.signOut}
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="relative z-10 flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 flex items-center justify-between gap-4 px-4 sm:px-6 lg:px-8 py-3.5 bg-[#050b14]/55 backdrop-blur-md border-b border-slate-700/40">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden text-slate-300 hover:text-white cursor-pointer"
              aria-label="Menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-semibold text-white truncate">{t.nav[section]}</h1>
              {data && (
                <div className="hidden sm:block text-[11px] text-slate-400 truncate tabular-nums">
                  {t.brand.emergencyBadge}: {data.systemConfig.emergencyHelpline}
                </div>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleToggleSound}
              title={t.alertsSound.testTooltip}
              aria-pressed={soundEnabled}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                soundEnabled
                  ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
                  : 'border-slate-700 bg-slate-900/70 text-slate-400 hover:text-white'
              }`}
            >
              {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">
                {soundEnabled ? t.alertsSound.soundOn : t.alertsSound.soundOff}
              </span>
            </button>
            <LanguageSwitch compact />
          </div>
        </header>

        <main className="flex-1 w-full max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24">
          {loading && !data ? (
            <div className="glass-surface rounded-xl p-10 text-center text-sm text-slate-300">
              {t.common.loading}
            </div>
          ) : (
            renderContent()
          )}
        </main>
      </div>

      {/* Floating AI Bot Widget accessible from every screen and role */}
      {data && (
        <FloatingAiBot
          data={data}
          hideTrigger={section === 'aiAssistant' || section === 'chatbot'}
          onOpenFull={() => setSection('aiAssistant')}
          onRefresh={loadBootstrap}
          onToast={showToast}
        />
      )}

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-20 right-4 sm:right-6 z-50 rounded-xl border px-4 py-3 text-sm font-medium shadow-xl ${
            toast.isError
              ? 'border-rose-500/50 bg-rose-950/95 text-rose-100'
              : 'border-emerald-500/50 bg-emerald-950/95 text-emerald-100'
          }`}
        >
          {toast.msg}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <I18nProvider>
      <CareFlowShell />
    </I18nProvider>
  );
}
