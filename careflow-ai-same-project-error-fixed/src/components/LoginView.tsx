import { useState, type FormEvent } from 'react';
import { Activity, ShieldCheck, UserCheck, Stethoscope, Users, ClipboardList, HeartHandshake } from 'lucide-react';
import { useI18n } from '../i18n';
import { apiRequest, setAuthToken } from '../api';
import type { UserProfile, UserRole } from '../types';
import { LanguageSwitch } from './LanguageSwitch';
import { AmbulanceJourneySvg } from './AmbulanceJourneySvg';
import { SafeImage } from './SafeImage';
import { ROLE_MEDIA } from '../roleMedia';

interface AuthResponse {
  token: string;
  user: UserProfile;
}

const DEMO_ROLES: { role: UserRole; icon: typeof Users }[] = [
  { role: 'patient', icon: UserCheck },
  { role: 'doctor', icon: Stethoscope },
  { role: 'staff', icon: ClipboardList },
  { role: 'admin', icon: ShieldCheck },
  { role: 'caregiver', icon: HeartHandshake },
];

export function LoginView({ onAuthenticated }: { onAuthenticated: (user: UserProfile) => void }) {
  const { t } = useI18n();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [age, setAge] = useState('32');
  const [gender, setGender] = useState('Male');
  const [bloodGroup, setBloodGroup] = useState('O+');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [previewRole, setPreviewRole] = useState<UserRole | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const payload =
        mode === 'login'
          ? await apiRequest<AuthResponse>('/api/auth/login', {
              method: 'POST',
              body: JSON.stringify({ email, password }),
            })
          : await apiRequest<AuthResponse>('/api/auth/register', {
              method: 'POST',
              body: JSON.stringify({ name, email, password, phone, age: Number(age), gender, bloodGroup }),
            });
      setAuthToken(payload.token);
      onAuthenticated(payload.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.common.errorGeneric);
    } finally {
      setBusy(false);
    }
  }

  async function handleDemoLogin(role: UserRole) {
    setError('');
    setBusy(true);
    try {
      const payload = await apiRequest<AuthResponse>('/api/auth/demo-login', {
        method: 'POST',
        body: JSON.stringify({ role }),
      });
      setAuthToken(payload.token);
      onAuthenticated(payload.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.common.errorGeneric);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen w-full relative overflow-hidden flex flex-col">
      {/* Atmospheric generated hospital background (updates when previewing a role) */}
      <div className="fixed inset-0 z-0 pointer-events-none overflow-hidden">
        <SafeImage
          key={previewRole ? ROLE_MEDIA[previewRole].bgUrl : 'login-hero'}
          src={
            previewRole
              ? ROLE_MEDIA[previewRole].bgUrl
              : '/src/assets/images/careflow_login_hero_1797693521302.jpg'
          }
          alt={previewRole ? ROLE_MEDIA[previewRole].alt : 'CareFlow AI Hospital Atrium'}
          className="w-full h-full object-cover opacity-55 transition-opacity duration-500"
        />
        <div className="absolute inset-0 bg-gradient-to-br from-[#050b14]/82 via-[#071120]/70 to-[#06131c]/84" />
      </div>

      {/* Clean minimal header bar */}
      <header className="relative z-10 flex items-center justify-between gap-4 px-6 lg:px-10 py-4 border-b border-white/10">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-cyan-500/15 border border-cyan-400/35 flex items-center justify-center text-cyan-300 shrink-0">
            <Activity className="w-5 h-5" />
          </div>
          <span className="text-lg font-bold tracking-tight text-white whitespace-nowrap">{t.brand.name}</span>
        </div>
        <LanguageSwitch />
      </header>

      {/* Main split content */}
      <main className="relative z-10 flex-1 w-full max-w-[1280px] mx-auto px-6 lg:px-10 py-10 grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
        {/* Left narrative + animated ambulance pathway */}
        <section className="lg:col-span-7 flex flex-col justify-between gap-8">
          <div className="space-y-4 max-w-2xl">
            <div className="inline-flex items-center rounded-full border border-teal-300/45 bg-teal-950/60 px-4 py-1.5 text-[11px] sm:text-xs font-bold tracking-[0.18em] text-teal-200 backdrop-blur-sm shadow-sm">
              {t.brand.caption}
            </div>
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-white leading-tight [text-wrap:balance]">
              {t.auth.journeyIntroTitle}
            </h1>
            <p className="text-sm font-medium text-cyan-300">{t.brand.tagline}</p>
            <p className="text-base text-slate-300 leading-relaxed max-w-xl">
              {t.auth.journeyIntroDesc}
            </p>
          </div>

          <div className="space-y-5">
            <AmbulanceJourneySvg />

            {/* Quick demo role access */}
            <div className="glass-surface rounded-xl p-5">
              <div className="mb-3">
                <h2 className="text-sm font-semibold text-white">{t.auth.demoTitle}</h2>
                <p className="text-xs text-slate-400 mt-0.5">{t.auth.demoSubtitle}</p>
              </div>
              <div
                className="grid grid-cols-2 sm:grid-cols-5 gap-2.5"
                onMouseLeave={() => setPreviewRole(null)}
              >
                {DEMO_ROLES.map(({ role, icon: Icon }) => {
                  const media = ROLE_MEDIA[role];
                  return (
                    <button
                      key={role}
                      type="button"
                      disabled={busy}
                      onMouseEnter={() => setPreviewRole(role)}
                      onFocus={() => setPreviewRole(role)}
                      onClick={() => handleDemoLogin(role)}
                      className="group relative overflow-hidden flex flex-col items-center justify-center gap-1.5 rounded-lg border border-slate-600/60 hover:border-cyan-400/70 px-2 py-4 text-xs font-semibold text-white transition-all cursor-pointer disabled:opacity-50"
                    >
                      <SafeImage
                        src={media.bgUrl}
                        alt={media.alt}
                        className="absolute inset-0 w-full h-full object-cover opacity-60 group-hover:opacity-85 group-hover:scale-105 transition-all duration-300"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#050b14]/90 via-[#050b14]/55 to-[#050b14]/40" />
                      <Icon className="relative z-10 w-4 h-4 text-cyan-300" />
                      <span className="relative z-10 truncate max-w-full drop-shadow">{t.roles[role]}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <p className="text-xs text-slate-400 leading-relaxed">{t.auth.safetyFootnote}</p>
          </div>
        </section>

        {/* Right authentication card */}
        <section className="lg:col-span-5 flex flex-col justify-center">
          <div className="glass-surface rounded-2xl p-6 sm:p-8 w-full">
            {/* Segmented mode switch */}
            <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-slate-950/70 border border-slate-800 mb-6">
              <button
                type="button"
                onClick={() => { setMode('login'); setError(''); }}
                className={`py-2 text-sm font-medium rounded-md transition-colors cursor-pointer ${
                  mode === 'login' ? 'bg-cyan-500/20 text-cyan-200' : 'text-slate-400 hover:text-white'
                }`}
              >
                {t.auth.tabSignIn}
              </button>
              <button
                type="button"
                onClick={() => { setMode('register'); setError(''); }}
                className={`py-2 text-sm font-medium rounded-md transition-colors cursor-pointer ${
                  mode === 'register' ? 'bg-cyan-500/20 text-cyan-200' : 'text-slate-400 hover:text-white'
                }`}
              >
                {t.auth.tabRegister}
              </button>
            </div>

            <h2 className="text-xl font-semibold text-white">
              {mode === 'login' ? t.auth.signInTitle : t.auth.registerTitle}
            </h2>
            <p className="text-sm text-slate-400 mt-1 mb-5">
              {mode === 'login' ? t.auth.signInSubtitle : t.auth.registerSubtitle}
            </p>

            {error && (
              <div className="mb-4 rounded-lg border border-rose-500/40 bg-rose-950/50 px-3.5 py-2.5 text-xs text-rose-200">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === 'register' && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">{t.auth.fullName}</label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full rounded-lg bg-slate-950/80 border border-slate-700/80 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1.5">{t.auth.age}</label>
                      <input
                        type="number"
                        min={1}
                        max={120}
                        required
                        value={age}
                        onChange={(e) => setAge(e.target.value)}
                        className="w-full rounded-lg bg-slate-950/80 border border-slate-700/80 px-3 py-2.5 text-sm text-white tabular-nums focus:border-cyan-400 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1.5">{t.auth.gender}</label>
                      <select
                        value={gender}
                        onChange={(e) => setGender(e.target.value)}
                        className="w-full rounded-lg bg-slate-950/80 border border-slate-700/80 px-2.5 py-2.5 text-sm text-white focus:border-cyan-400 focus:outline-none"
                      >
                        <option value="Male">{t.auth.male}</option>
                        <option value="Female">{t.auth.female}</option>
                        <option value="Other">{t.auth.other}</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1.5">{t.auth.bloodGroup}</label>
                      <select
                        value={bloodGroup}
                        onChange={(e) => setBloodGroup(e.target.value)}
                        className="w-full rounded-lg bg-slate-950/80 border border-slate-700/80 px-2.5 py-2.5 text-sm text-white focus:border-cyan-400 focus:outline-none"
                      >
                        {['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'].map((bg) => (
                          <option key={bg} value={bg}>{bg}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">{t.auth.phone}</label>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="w-full rounded-lg bg-slate-950/80 border border-slate-700/80 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
                    />
                  </div>
                </>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">{t.auth.email}</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-lg bg-slate-950/80 border border-slate-700/80 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">{t.auth.password}</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-lg bg-slate-950/80 border border-slate-700/80 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-lg bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition-colors cursor-pointer disabled:opacity-60"
              >
                {busy ? t.common.loading : mode === 'login' ? t.auth.signInBtn : t.auth.registerBtn}
              </button>
            </form>
          </div>
        </section>
      </main>
    </div>
  );
}
