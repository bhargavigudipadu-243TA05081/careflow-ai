import { useState, type FormEvent } from 'react';
import { Plus, UserPlus } from 'lucide-react';
import { useI18n } from '../../i18n';
import { apiRequest } from '../../api';
import type { BootstrapPayload } from '../../types';

export function ProfileFamilyModule({
  data,
  onRefresh,
  onToast,
}: {
  data: BootstrapPayload;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, isError?: boolean) => void;
}) {
  const { t } = useI18n();
  const { user, patients, familyMembers } = data;
  const [selectedPid, setSelectedPid] = useState(patients[0]?.patientId || '');
  const patient = patients.find((p) => p.patientId === selectedPid) || patients[0];

  const [famName, setFamName] = useState('');
  const [famRelation, setFamRelation] = useState('');
  const [famAge, setFamAge] = useState('30');
  const [famBlood, setFamBlood] = useState('O+');
  const [famAllergies, setFamAllergies] = useState('');

  const [caregiverEmail, setCaregiverEmail] = useState(patient?.authorizedCaregiverEmail || '');

  const [newPName, setNewPName] = useState('');
  const [newPAge, setNewPAge] = useState('36');
  const [newPPhone, setNewPPhone] = useState('');
  const [newPGender, setNewPGender] = useState('Male');
  const [newPBlood, setNewPBlood] = useState('O+');
  const [busy, setBusy] = useState(false);

  async function handleAddFamily(e: FormEvent) {
    e.preventDefault();
    if (!patient) return;
    setBusy(true);
    try {
      await apiRequest('/api/family', {
        method: 'POST',
        body: JSON.stringify({
          patientId: patient.patientId,
          name: famName,
          relation: famRelation,
          age: Number(famAge),
          bloodGroup: famBlood,
          allergies: famAllergies,
        }),
      });
      setFamName('');
      setFamRelation('');
      setFamAllergies('');
      await onRefresh();
      onToast(t.common.successSaved);
    } catch (err) {
      onToast(err instanceof Error ? err.message : t.common.errorGeneric, true);
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleCaregiver(authorized: boolean) {
    if (!patient) return;
    setBusy(true);
    try {
      await apiRequest(`/api/patients/${patient.patientId}/caregiver`, {
        method: 'PATCH',
        body: JSON.stringify({ authorized, email: caregiverEmail }),
      });
      await onRefresh();
      onToast(t.common.successSaved);
    } catch (err) {
      onToast(err instanceof Error ? err.message : t.common.errorGeneric, true);
    } finally {
      setBusy(false);
    }
  }

  async function handleRegisterPatient(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await apiRequest('/api/patients', {
        method: 'POST',
        body: JSON.stringify({
          name: newPName,
          age: Number(newPAge),
          phone: newPPhone,
          gender: newPGender,
          bloodGroup: newPBlood,
        }),
      });
      setNewPName('');
      setNewPPhone('');
      await onRefresh();
      onToast(t.common.successSaved);
    } catch (err) {
      onToast(err instanceof Error ? err.message : t.common.errorGeneric, true);
    } finally {
      setBusy(false);
    }
  }

  const membersForPatient = patient
    ? familyMembers.filter((f) => f.patientId === patient.patientId)
    : [];

  return (
    <div className="space-y-6 animate-view-in">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-white">{t.profile.title}</h2>
          <p className="text-sm text-slate-400 mt-1">{t.profile.subtitle}</p>
        </div>
        {patients.length > 1 && (
          <select
            value={patient?.patientId || ''}
            onChange={(e) => setSelectedPid(e.target.value)}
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
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 glass-surface rounded-xl p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800 pb-4">
              <div>
                <div className="text-xs font-mono text-cyan-300 tabular-nums">{t.profile.patientId}: {patient.patientId}</div>
                <h3 className="text-xl font-semibold text-white mt-1">{patient.name}</h3>
                <div className="text-xs text-slate-400 mt-1">
                  {patient.age} · {patient.gender} · {t.auth.bloodGroup}: {patient.bloodGroup} · {patient.phone}
                </div>
              </div>
              <div className="text-right text-xs text-slate-400">
                <div>{t.profile.insurance}: <span className="text-slate-200">{patient.insuranceProvider}</span></div>
                <div className="mt-1">{t.profile.emergencyContact}: <span className="text-slate-200">{patient.emergencyContact}</span></div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 text-sm">
              <div>
                <div className="text-xs font-medium text-slate-400 mb-1">{t.profile.allergies}</div>
                <div className="text-rose-200">{patient.allergies.join(', ') || '—'}</div>
              </div>
              <div>
                <div className="text-xs font-medium text-slate-400 mb-1">{t.profile.conditions}</div>
                <div className="text-slate-200">{patient.chronicConditions.join(', ') || '—'}</div>
              </div>
            </div>

            <div>
              <h4 className="text-sm font-semibold text-white mb-2">{t.profile.medications}</h4>
              {patient.currentMedications.length === 0 ? (
                <p className="text-xs text-slate-400">{t.common.noData}</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="text-xs text-slate-400 border-b border-slate-800">
                      <tr>
                        <th className="py-2 pr-3 font-medium">{t.profile.medications}</th>
                        <th className="py-2 px-3 font-medium">{t.common.notes}</th>
                        <th className="py-2 pl-3 font-medium">{t.common.doctor}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70">
                      {patient.currentMedications.map((m) => (
                        <tr key={m.name}>
                          <td className="py-2.5 pr-3 text-white font-medium">{m.name}</td>
                          <td className="py-2.5 px-3 text-slate-300">{m.schedule}</td>
                          <td className="py-2.5 pl-3 text-slate-400">{m.approvedBy}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-5 glass-surface rounded-xl p-6 space-y-4">
            <h3 className="text-base font-semibold text-white">{t.profile.caregiverAccess}</h3>
            <p className="text-xs text-slate-400 leading-relaxed">{t.profile.caregiverDesc}</p>
            <div>
              <label className="block text-xs text-slate-300 mb-1.5">{t.profile.caregiverEmail}</label>
              <input
                type="email"
                value={caregiverEmail}
                onChange={(e) => setCaregiverEmail(e.target.value)}
                disabled={user.role !== 'patient' && user.role !== 'admin'}
                className="w-full rounded-lg bg-slate-950/80 border border-slate-700 px-3 py-2 text-sm text-white focus:border-cyan-400 focus:outline-none disabled:opacity-60"
              />
            </div>
            <div className="flex items-center justify-between pt-2">
              <span className={`text-xs font-medium ${patient.caregiverAuthorized ? 'text-emerald-300' : 'text-slate-400'}`}>
                {patient.caregiverAuthorized ? t.common.enabled : t.common.disabled}
              </span>
              {(user.role === 'patient' || user.role === 'admin') && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleToggleCaregiver(!patient.caregiverAuthorized)}
                  className="rounded-lg border border-cyan-400/40 bg-cyan-500/15 hover:bg-cyan-500/25 px-3.5 py-1.5 text-xs font-medium text-cyan-200 transition-colors cursor-pointer"
                >
                  {patient.caregiverAuthorized ? t.common.disabled : t.common.enabled}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Family Members Section */}
      <div className="glass-surface rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-semibold text-white">{t.profile.familyTitle}</h3>
          <span className="text-xs text-cyan-300 font-medium tabular-nums">
            {membersForPatient.length} {t.profile.familyLimit}
          </span>
        </div>
        {membersForPatient.length === 0 ? (
          <p className="text-sm text-slate-400">{t.common.noData}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-xs text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="py-2 pr-3 font-medium">{t.auth.fullName}</th>
                  <th className="py-2 px-3 font-medium">{t.profile.relation}</th>
                  <th className="py-2 px-3 font-medium">{t.auth.age}</th>
                  <th className="py-2 px-3 font-medium">{t.auth.bloodGroup}</th>
                  <th className="py-2 pl-3 font-medium">{t.profile.allergies}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {membersForPatient.map((m) => (
                  <tr key={m.id}>
                    <td className="py-2.5 pr-3 text-white font-medium">{m.name}</td>
                    <td className="py-2.5 px-3 text-slate-300">{m.relation}</td>
                    <td className="py-2.5 px-3 text-slate-300 tabular-nums">{m.age}</td>
                    <td className="py-2.5 px-3 text-slate-300">{m.bloodGroup}</td>
                    <td className="py-2.5 pl-3 text-slate-400">{m.allergies.join(', ')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {(user.role === 'patient' || user.role === 'staff' || user.role === 'admin') &&
          (membersForPatient.length >= 4 ? (
            <p className="text-xs text-amber-300 pt-3 border-t border-slate-800">
              {t.profile.familyLimitReached}
            </p>
          ) : (
            <form onSubmit={handleAddFamily} className="grid grid-cols-1 sm:grid-cols-6 gap-3 pt-4 border-t border-slate-800">
            <input
              type="text"
              required
              placeholder={t.auth.fullName}
              value={famName}
              onChange={(e) => setFamName(e.target.value)}
              className="rounded-lg bg-slate-950/80 border border-slate-700 px-3 py-2 text-sm text-white placeholder-slate-500"
            />
            <input
              type="text"
              required
              placeholder={t.profile.relation}
              value={famRelation}
              onChange={(e) => setFamRelation(e.target.value)}
              className="rounded-lg bg-slate-950/80 border border-slate-700 px-3 py-2 text-sm text-white placeholder-slate-500"
            />
            <input
              type="number"
              min={0}
              max={120}
              value={famAge}
              onChange={(e) => setFamAge(e.target.value)}
              className="rounded-lg bg-slate-950/80 border border-slate-700 px-3 py-2 text-sm text-white tabular-nums"
            />
            <select
              value={famBlood}
              onChange={(e) => setFamBlood(e.target.value)}
              className="rounded-lg bg-slate-950/80 border border-slate-700 px-3 py-2 text-sm text-white"
            >
              {['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'].map((b) => (
                <option key={b} value={b}>{b}</option>
              ))}
            </select>
            <input
              type="text"
              placeholder={t.profile.allergies}
              value={famAllergies}
              onChange={(e) => setFamAllergies(e.target.value)}
              className="rounded-lg bg-slate-950/80 border border-slate-700 px-3 py-2 text-sm text-white placeholder-slate-500"
            />
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 px-3 py-2 text-sm font-semibold text-slate-950 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              {t.profile.addFamily}
            </button>
          </form>
        ))}
      </div>

      {/* Staff/Admin/Doctor quick registration */}
      {(user.role === 'staff' || user.role === 'admin' || user.role === 'doctor') && (
        <form onSubmit={handleRegisterPatient} className="glass-surface rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2 text-white font-semibold">
            <UserPlus className="w-4 h-4 text-cyan-300" />
            <h3>{t.profile.registerPatient}</h3>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-6 gap-3">
            <input
              type="text"
              required
              placeholder={t.auth.fullName}
              value={newPName}
              onChange={(e) => setNewPName(e.target.value)}
              className="sm:col-span-2 rounded-lg bg-slate-950/80 border border-slate-700 px-3 py-2 text-sm text-white placeholder-slate-500"
            />
            <input
              type="number"
              min={0}
              max={120}
              value={newPAge}
              onChange={(e) => setNewPAge(e.target.value)}
              className="rounded-lg bg-slate-950/80 border border-slate-700 px-3 py-2 text-sm text-white tabular-nums"
            />
            <select
              value={newPGender}
              onChange={(e) => setNewPGender(e.target.value)}
              className="rounded-lg bg-slate-950/80 border border-slate-700 px-3 py-2 text-sm text-white"
            >
              <option value="Male">{t.auth.male}</option>
              <option value="Female">{t.auth.female}</option>
              <option value="Other">{t.auth.other}</option>
            </select>
            <input
              type="tel"
              placeholder={t.auth.phone}
              value={newPPhone}
              onChange={(e) => setNewPPhone(e.target.value)}
              className="rounded-lg bg-slate-950/80 border border-slate-700 px-3 py-2 text-sm text-white placeholder-slate-500"
            />
            <button
              type="submit"
              disabled={busy}
              className="rounded-lg bg-emerald-500 hover:bg-emerald-400 px-4 py-2 text-sm font-semibold text-slate-950 cursor-pointer"
            >
              {t.common.save}
            </button>
          </div>
          <input type="hidden" value={newPBlood} onChange={(e) => setNewPBlood(e.target.value)} />
        </form>
      )}
    </div>
  );
}
