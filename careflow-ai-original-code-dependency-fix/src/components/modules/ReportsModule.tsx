import { useState, type ChangeEvent, type FormEvent } from 'react';
import { FileUp, Languages, CheckCircle2, Eye, X } from 'lucide-react';
import { useI18n } from '../../i18n';
import { apiRequest } from '../../api';
import type { BootstrapPayload, MedicalReport } from '../../types';

export function ReportsModule({
  data,
  onRefresh,
  onToast,
}: {
  data: BootstrapPayload;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, isError?: boolean) => void;
}) {
  const { t, lang } = useI18n();
  const { user, patients, reports } = data;
  const [patientId, setPatientId] = useState(patients[0]?.patientId || '');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Blood Chemistry');
  const [rawText, setRawText] = useState('');
  const [fileName, setFileName] = useState('');
  const [mimeType, setMimeType] = useState('text/plain');
  const [base64Data, setBase64Data] = useState<string | undefined>(undefined);
  const [readingFile, setReadingFile] = useState(false);
  const [busy, setBusy] = useState(false);

  const [translatedMap, setTranslatedMap] = useState<Record<string, string>>({});
  const [translatingId, setTranslatingId] = useState<string | null>(null);
  const [noteMap, setNoteMap] = useState<Record<string, string>>({});
  const [originalModal, setOriginalModal] = useState<MedicalReport | null>(null);

  const canUpload = user.role !== 'caregiver';
  const canReview = user.role === 'doctor' || user.role === 'admin';

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      onToast('Maximum file size is 10 MB.', true);
      e.target.value = '';
      return;
    }
    const rawMime = (file.type || '').toLowerCase();
    const lower = file.name.toLowerCase();
    const resolvedMime =
      rawMime === 'image/jpg'
        ? 'image/jpeg'
        : rawMime && rawMime !== 'application/octet-stream'
          ? rawMime
          : lower.endsWith('.pdf')
            ? 'application/pdf'
            : lower.endsWith('.jpg') || lower.endsWith('.jpeg')
              ? 'image/jpeg'
              : lower.endsWith('.png')
                ? 'image/png'
                : lower.endsWith('.webp')
                  ? 'image/webp'
                  : lower.endsWith('.txt')
                    ? 'text/plain'
                    : 'application/octet-stream';
    setFileName(file.name);
    setMimeType(resolvedMime);
    if (!title) {
      setTitle(file.name.replace(/\.[^/.]+$/, ''));
    }
    setReadingFile(true);
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      if (commaIdx !== -1) {
        setBase64Data(result.slice(commaIdx + 1));
      }
      setReadingFile(false);
    };
    reader.onerror = () => {
      setReadingFile(false);
      onToast(t.common.errorGeneric, true);
    };
    reader.readAsDataURL(file);
  }

  async function handleScan(e: FormEvent) {
    e.preventDefault();
    if (readingFile) return;
    setBusy(true);
    try {
      await apiRequest<MedicalReport>('/api/reports/scan', {
        method: 'POST',
        body: JSON.stringify({
          patientId: user.patientId || patientId,
          title: title || 'Medical Report',
          category,
          fileName: fileName || 'pasted_report.txt',
          mimeType: base64Data ? mimeType : 'text/plain',
          base64Data,
          rawText,
          language: lang,
        }),
      });
      setTitle('');
      setRawText('');
      setFileName('');
      setBase64Data(undefined);
      await onRefresh();
      onToast(t.common.successSaved);
    } catch (err) {
      onToast(err instanceof Error ? err.message : t.common.errorGeneric, true);
    } finally {
      setBusy(false);
    }
  }

  async function handleTranslate(report: MedicalReport) {
    setTranslatingId(report.id);
    try {
      const res = await apiRequest<{ translated: string }>('/api/ai/translate', {
        method: 'POST',
        body: JSON.stringify({ text: report.summary, targetLanguage: lang }),
      });
      setTranslatedMap((prev) => ({ ...prev, [report.id]: res.translated }));
    } catch (err) {
      onToast(err instanceof Error ? err.message : t.common.errorGeneric, true);
    } finally {
      setTranslatingId(null);
    }
  }

  async function handleDoctorReview(reportId: string) {
    try {
      await apiRequest(`/api/reports/${reportId}/review`, {
        method: 'PATCH',
        body: JSON.stringify({ doctorNote: noteMap[reportId] || '' }),
      });
      await onRefresh();
      onToast(t.common.successSaved);
    } catch (err) {
      onToast(err instanceof Error ? err.message : t.common.errorGeneric, true);
    }
  }

  async function handleAvailabilityChange(reportId: string, availabilityStatus: 'awaiting_lab' | 'processing' | 'available') {
    try {
      await apiRequest(`/api/reports/${reportId}/availability`, {
        method: 'PATCH',
        body: JSON.stringify({ availabilityStatus }),
      });
      await onRefresh();
      onToast(t.common.successSaved);
    } catch (err) {
      onToast(err instanceof Error ? err.message : t.common.errorGeneric, true);
    }
  }

  const canSetAvailability = user.role === 'staff' || user.role === 'doctor' || user.role === 'admin';

  return (
    <div className="space-y-6 animate-view-in">
      <div>
        <h2 className="text-2xl font-bold text-white">{t.reports.title}</h2>
        <p className="text-sm text-slate-400 mt-1">{t.reports.subtitle}</p>
      </div>

      {canUpload && (
        <form onSubmit={handleScan} className="glass-surface rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2 text-white font-semibold">
            <FileUp className="w-4 h-4 text-cyan-300" />
            <h3>{t.reports.uploadTitle}</h3>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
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
            <input
              type="text"
              required
              placeholder={t.reports.reportTitle}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="rounded-lg bg-slate-950/80 border border-slate-700 px-3 py-2 text-sm text-white placeholder-slate-500"
            />
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="rounded-lg bg-slate-950/80 border border-slate-700 px-3 py-2 text-sm text-white"
            >
              <option value="Blood Chemistry">Blood Chemistry</option>
              <option value="Hematology">Hematology</option>
              <option value="Radiology">Radiology</option>
              <option value="Cardiology">Cardiology</option>
              <option value="Prescription">Prescription</option>
            </select>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <label className="flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-600 hover:border-cyan-400/60 bg-slate-950/50 p-5 text-center cursor-pointer transition-colors">
              <FileUp className="w-5 h-5 text-cyan-300 mb-2" />
              <span className="text-xs font-medium text-slate-200">
                {fileName || t.reports.chooseFile}
              </span>
              <input
                type="file"
                accept=".pdf,image/jpeg,image/png,image/webp,text/plain"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>
            <textarea
              rows={3}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder={t.reports.orPasteText}
              className="w-full rounded-lg bg-slate-950/80 border border-slate-700 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-slate-400">{t.common.clinicianReviewNote}</span>
            <button
              type="submit"
              disabled={busy || readingFile}
              className="rounded-lg bg-cyan-500 hover:bg-cyan-400 px-5 py-2 text-sm font-semibold text-slate-950 cursor-pointer disabled:opacity-60"
            >
              {readingFile ? t.botWidget.readingFile : busy ? t.reports.scanning : t.reports.scanBtn}
            </button>
          </div>
        </form>
      )}

      {reports.length === 0 ? (
        <div className="glass-surface rounded-xl p-6 text-sm text-slate-400">{t.common.noData}</div>
      ) : (
        <div className="space-y-5">
          {reports.map((report) => {
            const displaySummary = translatedMap[report.id] || report.summary;
            return (
              <article key={report.id} className="glass-surface rounded-xl p-6 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800 pb-4">
                  <div>
                    <div className="text-xs font-mono text-cyan-300 tabular-nums">
                      {report.patientId} · {report.category} · {new Date(report.uploadedAt).toLocaleDateString()}
                    </div>
                    <h3 className="text-lg font-semibold text-white mt-1">{report.title}</h3>
                    <div className="text-xs text-slate-400 mt-0.5">
                      {t.reports.uploadedBy}: {report.uploadedBy} · {report.fileName}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {canSetAvailability && (
                      <select
                        value={report.availabilityStatus || 'available'}
                        onChange={(e) =>
                          void handleAvailabilityChange(
                            report.id,
                            e.target.value as 'awaiting_lab' | 'processing' | 'available'
                          )
                        }
                        aria-label={t.assistant.availabilityTitle}
                        className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                      >
                        <option value="awaiting_lab">{t.assistant.statusAwaitingLab}</option>
                        <option value="processing">{t.assistant.statusProcessing}</option>
                        <option value="available">{t.assistant.statusAvailable}</option>
                      </select>
                    )}
                    <span className={`text-xs font-medium inline-flex items-center gap-1 ${
                      report.doctorReviewed ? 'text-emerald-300' : 'text-amber-300'
                    }`}>
                      {report.doctorReviewed && <CheckCircle2 className="w-3.5 h-3.5" />}
                      {report.doctorReviewed ? t.common.reviewed : t.common.pendingReview}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleTranslate(report)}
                      disabled={translatingId === report.id}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 hover:border-cyan-400/50 px-3 py-1.5 text-xs font-medium text-slate-200 cursor-pointer"
                    >
                      <Languages className="w-3.5 h-3.5 text-cyan-300" />
                      {translatingId === report.id ? t.common.translating : t.common.translateBtn}
                    </button>
                    <button
                      type="button"
                      onClick={() => setOriginalModal(report)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 hover:border-cyan-400/50 px-3 py-1.5 text-xs font-medium text-slate-200 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      {t.common.viewOriginal}
                    </button>
                  </div>
                </div>

                <div>
                  <h4 className="text-xs font-semibold text-slate-300 mb-1">{t.reports.summary}</h4>
                  <p className="text-sm text-slate-100 leading-relaxed">{displaySummary}</p>
                  <p className="text-[11px] text-amber-300/80 mt-1.5">{t.common.clinicianReviewNote}</p>
                </div>

                {report.abnormalFindings.length > 0 && (
                  <div>
                    <h4 className="text-xs font-semibold text-slate-300 mb-2">{t.reports.abnormalValues}</h4>
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm text-left">
                        <thead className="text-xs text-slate-400 border-b border-slate-800">
                          <tr>
                            <th className="py-1.5 pr-3 font-medium">{t.reports.category}</th>
                            <th className="py-1.5 px-3 font-medium">Value</th>
                            <th className="py-1.5 px-3 font-medium">Reference</th>
                            <th className="py-1.5 pl-3 font-medium">{t.common.status}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800/70">
                          {report.abnormalFindings.map((f, idx) => (
                            <tr key={`${f.test}-${idx}`}>
                              <td className="py-2 pr-3 text-white font-medium">{f.test}</td>
                              <td className="py-2 px-3 text-slate-200 tabular-nums">{f.value} {f.unit}</td>
                              <td className="py-2 px-3 text-slate-400 tabular-nums">{f.referenceRange}</td>
                              <td className="py-2 pl-3">
                                <span className={`text-xs font-medium ${
                                  f.flag === 'normal' ? 'text-emerald-300' : 'text-rose-300'
                                }`}>
                                  {f.flag === 'high'
                                    ? t.reports.flagHigh
                                    : f.flag === 'low'
                                      ? t.reports.flagLow
                                      : f.flag === 'abnormal'
                                        ? t.reports.flagAbnormal
                                        : t.reports.flagNormal}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {report.nextSteps && report.nextSteps.length > 0 && (
                  <div>
                    <h4 className="text-xs font-semibold text-cyan-300 mb-1.5">{t.assistant.nextStepsTitle}</h4>
                    <ol className="list-decimal list-inside space-y-1 text-sm text-slate-200">
                      {report.nextSteps.map((step) => (
                        <li key={step}>{step}</li>
                      ))}
                    </ol>
                  </div>
                )}

                {report.questionsForDoctor.length > 0 && (
                  <div>
                    <h4 className="text-xs font-semibold text-slate-300 mb-1.5">{t.reports.questionsTitle}</h4>
                    <ul className="list-disc list-inside space-y-1 text-sm text-slate-300">
                      {report.questionsForDoctor.map((q) => (
                        <li key={q}>{q}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {report.doctorNote && (
                  <div className="rounded-lg border border-emerald-500/30 bg-emerald-950/25 p-3 text-xs text-emerald-200">
                    <span className="font-semibold">{report.reviewedBy}: </span>
                    {report.doctorNote}
                  </div>
                )}

                {canReview && !report.doctorReviewed && (
                  <div className="flex flex-col sm:flex-row gap-3 pt-3 border-t border-slate-800">
                    <input
                      type="text"
                      placeholder={t.reports.doctorNoteLabel}
                      value={noteMap[report.id] || ''}
                      onChange={(e) => setNoteMap((prev) => ({ ...prev, [report.id]: e.target.value }))}
                      className="flex-1 rounded-lg bg-slate-950/80 border border-slate-700 px-3 py-2 text-sm text-white placeholder-slate-500"
                    />
                    <button
                      type="button"
                      onClick={() => void handleDoctorReview(report.id)}
                      className="rounded-lg bg-emerald-500 hover:bg-emerald-400 px-4 py-2 text-sm font-semibold text-slate-950 cursor-pointer whitespace-nowrap"
                    >
                      {t.reports.doctorConfirmBtn}
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Original Report Preview Modal */}
      {originalModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="glass-panel rounded-2xl max-w-2xl w-full max-h-[85vh] overflow-hidden flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800">
              <div>
                <h3 className="text-base font-semibold text-white">{originalModal.title}</h3>
                <p className="text-xs text-slate-400">{originalModal.fileName}</p>
              </div>
              <button
                type="button"
                onClick={() => setOriginalModal(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
                aria-label={t.common.close}
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto space-y-4">
              {originalModal.fileDataUrl && originalModal.mimeType.startsWith('image/') && (
                <img
                  src={originalModal.fileDataUrl}
                  alt={originalModal.title}
                  className="max-h-96 mx-auto rounded-lg border border-slate-700"
                />
              )}
              {originalModal.fileDataUrl && originalModal.mimeType === 'application/pdf' && (
                <iframe
                  src={originalModal.fileDataUrl}
                  title={originalModal.title}
                  className="w-full h-96 rounded-lg border border-slate-700 bg-white"
                />
              )}
              <div>
                <h4 className="text-xs font-semibold text-cyan-300 mb-2">{t.reports.extractedText}</h4>
                <pre className="whitespace-pre-wrap text-xs font-mono text-slate-200 bg-slate-950/90 border border-slate-800 rounded-lg p-4 leading-relaxed">
                  {originalModal.extractedText}
                </pre>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
