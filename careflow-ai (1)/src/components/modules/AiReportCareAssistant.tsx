import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  FileUp,
  Languages,
  Send,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useI18n } from '../../i18n';
import { apiRequest } from '../../api';
import { setSpeechListener, stopBotSpeech, toggleBotSpeech } from '../../botAudio';
import { VoiceDictationButton } from '../VoiceDictationButton';
import type { BootstrapPayload, ChatMessage, MedicalReport } from '../../types';

export function AiReportCareAssistant({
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

  const [selectedReportId, setSelectedReportId] = useState<string>(reports[0]?.id || '');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Blood Chemistry');
  const [rawText, setRawText] = useState('');
  const [fileName, setFileName] = useState('');
  const [mimeType, setMimeType] = useState('text/plain');
  const [base64Data, setBase64Data] = useState<string | undefined>(undefined);
  const [readingFile, setReadingFile] = useState(false);
  const [scanning, setScanning] = useState(false);

  const [messages, setMessages] = useState<ChatMessage[]>(data.chatHistory || []);
  const [chatInput, setChatInput] = useState('');
  const [chatBusy, setChatBusy] = useState(false);
  const [chatError, setChatError] = useState('');
  const [voiceListening, setVoiceListening] = useState(false);
  const [voiceInterim, setVoiceInterim] = useState('');
  const [voiceStopSignal, setVoiceStopSignal] = useState(0);

  const [translatedSummary, setTranslatedSummary] = useState<Record<string, string>>({});
  const [translating, setTranslating] = useState(false);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [originalModal, setOriginalModal] = useState<MedicalReport | null>(null);

  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMessages(data.chatHistory || []);
  }, [data.chatHistory]);

  useEffect(() => {
    if (!selectedReportId && reports[0]?.id) {
      setSelectedReportId(reports[0].id);
    } else if (selectedReportId && !reports.some((r) => r.id === selectedReportId)) {
      setSelectedReportId(reports[0]?.id || '');
    }
  }, [reports, selectedReportId]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, chatBusy]);

  useEffect(() => {
    const unsub = setSpeechListener((id) => setSpeakingId(id));
    return () => {
      stopBotSpeech();
      unsub();
    };
  }, []);

  useEffect(() => {
    stopBotSpeech();
  }, [lang]);

  const activeReport = reports.find((r) => r.id === selectedReportId) || null;
  const canUpload = user.role !== 'caregiver';

  const workflowSteps = [
    t.assistant.step1,
    t.assistant.step2,
    t.assistant.step3,
    t.assistant.step4,
    t.assistant.step5,
    t.assistant.step6,
  ];
  const currentStepIndex = scanning
    ? 1
    : activeReport
      ? activeReport.doctorReviewed
        ? 6
        : 5
      : 0;

  const quickQuestions = [
    t.assistant.q1,
    t.assistant.q2,
    t.assistant.q3,
    t.assistant.q4,
    t.assistant.q5,
    t.assistant.q6,
  ];

  function toggleSpeak(id: string, text: string) {
    void toggleBotSpeech({
      id,
      text,
      lang,
      onError: (msg) => onToast(msg, true),
    });
  }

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

  async function handleScanReport(e: FormEvent) {
    e.preventDefault();
    if (!patients[0] || readingFile) return;
    setScanning(true);
    try {
      const created = await apiRequest<MedicalReport & { userMsg?: ChatMessage; botMsg?: ChatMessage }>(
        '/api/reports/scan',
        {
          method: 'POST',
          body: JSON.stringify({
            patientId: user.patientId || patients[0].patientId,
            title: title || 'Medical Report',
            category,
            fileName: fileName || 'pasted_report.txt',
            mimeType: base64Data ? mimeType : 'text/plain',
            base64Data,
            rawText,
            language: lang,
            addToChat: true,
          }),
        }
      );
      if (created.userMsg && created.botMsg) {
        setMessages((prev) => [...prev, created.userMsg!, created.botMsg!]);
      }
      setTitle('');
      setRawText('');
      setFileName('');
      setBase64Data(undefined);
      await onRefresh();
      setSelectedReportId(created.id);
      onToast(t.common.successSaved);
    } catch (err) {
      onToast(err instanceof Error ? err.message : t.common.errorGeneric, true);
    } finally {
      setScanning(false);
    }
  }

  async function handleTranslateActive() {
    if (!activeReport) return;
    setTranslating(true);
    try {
      const res = await apiRequest<{ translated: string }>('/api/ai/translate', {
        method: 'POST',
        body: JSON.stringify({ text: activeReport.summary, targetLanguage: lang }),
      });
      setTranslatedSummary((prev) => ({ ...prev, [activeReport.id]: res.translated }));
    } catch (err) {
      onToast(err instanceof Error ? err.message : t.common.errorGeneric, true);
    } finally {
      setTranslating(false);
    }
  }

  async function sendChat(text: string) {
    const trimmed = text.trim();
    if (!trimmed) return;
    stopBotSpeech();
    setVoiceStopSignal((n) => n + 1);
    setChatError('');
    setChatBusy(true);
    setChatInput('');
    try {
      const res = await apiRequest<{ userMsg: ChatMessage; botMsg: ChatMessage }>('/api/ai/chat', {
        method: 'POST',
        body: JSON.stringify({
          message: trimmed,
          language: lang,
          activeReportId: activeReport?.id || '',
        }),
      });
      setMessages((prev) => [...prev, res.userMsg, res.botMsg]);
      if (res.botMsg.escalated) {
        await onRefresh();
      }
    } catch (err) {
      setChatError(err instanceof Error ? err.message : t.common.errorGeneric);
      setChatInput(trimmed);
    } finally {
      setChatBusy(false);
    }
  }

  function handleChatSubmit(e: FormEvent) {
    e.preventDefault();
    void sendChat(chatInput);
  }

  const displaySummary = activeReport
    ? translatedSummary[activeReport.id] || activeReport.summary
    : '';

  const nextStepsList =
    activeReport?.nextSteps && activeReport.nextSteps.length > 0
      ? activeReport.nextSteps
      : [
          t.assistant.defaultNextStep1,
          t.assistant.defaultNextStep2,
          t.assistant.defaultNextStep3,
          t.assistant.defaultNextStep4,
        ];

  return (
    <div className="space-y-6 animate-view-in">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-3xl">
          <h2 className="text-2xl font-bold text-white">{t.assistant.title}</h2>
          <p className="text-sm text-slate-300 mt-1">{t.assistant.subtitle}</p>
        </div>
        <div className="text-xs text-cyan-300 font-medium">{t.assistant.exampleNote}</div>
      </div>

      {/* 6-step CareFlow Report Processing Pipeline */}
      <div className="glass-surface rounded-xl p-4">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
          {workflowSteps.map((stepLabel, idx) => {
            const done = idx < currentStepIndex;
            const active = idx === currentStepIndex;
            return (
              <div
                key={stepLabel}
                className={`rounded-lg border px-3 py-2.5 transition-colors ${
                  done
                    ? 'border-emerald-500/35 bg-emerald-950/25 text-emerald-200'
                    : active
                      ? 'border-cyan-400/50 bg-cyan-500/15 text-white'
                      : 'border-slate-800 bg-slate-950/40 text-slate-400'
                }`}
              >
                <div className="flex items-center justify-between text-[11px] font-mono tabular-nums mb-1">
                  <span>0{idx + 1}</span>
                  {done && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300" />}
                </div>
                <div className="text-xs font-medium truncate">{stepLabel}</div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Safety Notice */}
      <div className="rounded-xl border border-amber-500/35 bg-amber-950/30 px-4 py-3 text-xs text-amber-100 leading-relaxed">
        {t.assistant.safetyBanner}
      </div>

      {/* Main Unified 2-Column Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* LEFT: Upload + Extracted Report Summary + Findings + Next Steps */}
        <div className="xl:col-span-6 space-y-5">
          {canUpload && (
            <form onSubmit={handleScanReport} className="glass-surface rounded-xl p-5 space-y-4">
              <div className="flex items-center gap-2 text-white font-semibold">
                <FileUp className="w-4 h-4 text-cyan-300" />
                <h3>{t.assistant.uploadHeading}</h3>
              </div>

              <label className="flex flex-col items-center justify-center rounded-lg border border-dashed border-cyan-500/40 hover:border-cyan-400 bg-slate-950/55 p-5 text-center cursor-pointer transition-colors">
                <FileUp className="w-5 h-5 text-cyan-300 mb-1.5" />
                <span className="text-sm font-medium text-white">
                  {fileName || t.reports.chooseFile}
                </span>
                <span className="text-xs text-slate-400 mt-1">{t.assistant.uploadHint}</span>
                <input
                  type="file"
                  accept=".pdf,image/jpeg,image/png,image/webp,text/plain"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  placeholder={t.reports.reportTitle}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="rounded-lg bg-slate-950/80 border border-slate-700 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
                />
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="rounded-lg bg-slate-950/80 border border-slate-700 px-3 py-2 text-sm text-white focus:border-cyan-400 focus:outline-none"
                >
                  <option value="Blood Chemistry">Blood Chemistry</option>
                  <option value="Hematology">Hematology</option>
                  <option value="Radiology">Radiology</option>
                  <option value="Cardiology">Cardiology</option>
                  <option value="Prescription">Prescription</option>
                </select>
              </div>

              <textarea
                rows={2}
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                placeholder={t.reports.orPasteText}
                className="w-full rounded-lg bg-slate-950/80 border border-slate-700 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
              />

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={scanning || readingFile}
                  className="rounded-lg bg-cyan-500 hover:bg-cyan-400 px-5 py-2 text-sm font-semibold text-slate-950 cursor-pointer disabled:opacity-60"
                >
                  {readingFile ? t.botWidget.readingFile : scanning ? t.reports.scanning : t.reports.scanBtn}
                </button>
              </div>
            </form>
          )}

          {/* Active Report Selector & Summary */}
          <div className="glass-surface rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="text-xs font-semibold text-slate-300">
                {t.assistant.activeReportLabel}
              </label>
              <select
                value={selectedReportId}
                onChange={(e) => setSelectedReportId(e.target.value)}
                className="rounded-lg bg-slate-950/80 border border-slate-700 px-3 py-1.5 text-xs text-white max-w-full"
              >
                <option value="">{t.assistant.generalContext}</option>
                {reports.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.title} ({r.uploadedAt.slice(0, 10)})
                  </option>
                ))}
              </select>
            </div>

            {!activeReport ? (
              <p className="text-sm text-slate-400 py-4">{t.assistant.noReportYet}</p>
            ) : (
              <div className="space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-800 pb-3">
                  <div>
                    <div className="text-xs font-mono text-cyan-300 tabular-nums">
                      {activeReport.patientId} · {activeReport.category}
                    </div>
                    <h3 className="text-base font-semibold text-white mt-0.5">{activeReport.title}</h3>
                    <div className="text-xs text-slate-400 mt-0.5">
                      {activeReport.doctorReviewed ? (
                        <span className="text-emerald-300">{t.common.reviewed} ({activeReport.reviewedBy})</span>
                      ) : (
                        <span className="text-amber-300">{t.common.pendingReview}</span>
                      )}
                      {activeReport.availabilityStatus ? (
                        <span>
                          {' · '}
                          {activeReport.availabilityStatus === 'awaiting_lab'
                            ? t.assistant.statusAwaitingLab
                            : activeReport.availabilityStatus === 'processing'
                              ? t.assistant.statusProcessing
                              : t.assistant.statusAvailable}
                        </span>
                      ) : null}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => toggleSpeak(`rep-${activeReport.id}`, displaySummary)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 hover:border-cyan-400/50 px-2.5 py-1.5 text-xs text-slate-200 cursor-pointer"
                    >
                      {speakingId === `rep-${activeReport.id}` ? (
                        <VolumeX className="w-3.5 h-3.5 text-rose-300" />
                      ) : (
                        <Volume2 className="w-3.5 h-3.5 text-cyan-300" />
                      )}
                      {speakingId === `rep-${activeReport.id}` ? t.assistant.stopAudioBtn : t.assistant.listenBtn}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleTranslateActive()}
                      disabled={translating}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 hover:border-cyan-400/50 px-2.5 py-1.5 text-xs text-slate-200 cursor-pointer"
                    >
                      <Languages className="w-3.5 h-3.5 text-cyan-300" />
                      {translating ? t.common.translating : t.common.translateBtn}
                    </button>
                    <button
                      type="button"
                      onClick={() => setOriginalModal(activeReport)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 hover:border-cyan-400/50 px-2.5 py-1.5 text-xs text-slate-200 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      {t.common.viewOriginal}
                    </button>
                  </div>
                </div>

                <div>
                  <h4 className="text-xs font-semibold text-slate-300 mb-1">{t.reports.summary}</h4>
                  <p className="text-sm text-slate-100 leading-relaxed">{displaySummary}</p>
                  <p className="text-[11px] text-amber-300/80 mt-1">{t.common.clinicianReviewNote}</p>
                </div>

                {activeReport.abnormalFindings.length > 0 && (
                  <div className="overflow-x-auto">
                    <h4 className="text-xs font-semibold text-slate-300 mb-2">{t.reports.abnormalValues}</h4>
                    <table className="w-full text-xs text-left">
                      <thead className="text-slate-400 border-b border-slate-800">
                        <tr>
                          <th className="py-1.5 pr-2 font-medium">{t.reports.category}</th>
                          <th className="py-1.5 px-2 font-medium">Value</th>
                          <th className="py-1.5 px-2 font-medium">Range</th>
                          <th className="py-1.5 pl-2 font-medium">{t.common.status}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/70">
                        {activeReport.abnormalFindings.map((f, idx) => (
                          <tr key={`${f.test}-${idx}`}>
                            <td className="py-2 pr-2 text-white font-medium">{f.test}</td>
                            <td className="py-2 px-2 text-slate-200 tabular-nums">{f.value} {f.unit}</td>
                            <td className="py-2 px-2 text-slate-400 tabular-nums">{f.referenceRange}</td>
                            <td className="py-2 pl-2">
                              <span className={f.flag === 'normal' ? 'text-emerald-300 font-medium' : 'text-rose-300 font-medium'}>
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
                )}

                <div>
                  <h4 className="text-xs font-semibold text-cyan-300 mb-1.5">{t.assistant.nextStepsTitle}</h4>
                  <ol className="list-decimal list-inside space-y-1 text-xs text-slate-200 leading-relaxed">
                    {nextStepsList.map((step, i) => (
                      <li key={`${i}-${step}`}>{step}</li>
                    ))}
                  </ol>
                </div>

                {activeReport.questionsForDoctor.length > 0 && (
                  <div>
                    <h4 className="text-xs font-semibold text-slate-300 mb-1.5">{t.reports.questionsTitle}</h4>
                    <ul className="list-disc list-inside space-y-1 text-xs text-slate-300">
                      {activeReport.questionsForDoctor.map((q) => (
                        <li key={q}>{q}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {activeReport.doctorNote && (
                  <div className="rounded-lg border border-emerald-500/30 bg-emerald-950/25 p-3 text-xs text-emerald-200">
                    <span className="font-semibold">{activeReport.reviewedBy}: </span>
                    {activeReport.doctorNote}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* RIGHT: Contextual AI Guidance Chatbot with 6 one-click quick questions */}
        <div className="xl:col-span-6 glass-surface rounded-xl flex flex-col h-[680px] overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h3 className="text-base font-semibold text-white">{t.chatbot.title}</h3>
              <p className="text-xs text-cyan-300 truncate mt-0.5">
                {activeReport ? activeReport.title : t.assistant.generalContext}
              </p>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {messages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center gap-3 py-8">
                <p className="text-sm text-slate-300 max-w-md">{t.assistant.quickHeading}</p>
                <p className="text-xs text-slate-400 max-w-md">{t.chatbot.disclaimer}</p>
              </div>
            ) : (
              messages.map((m) => (
                <div
                  key={m.id}
                  className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[88%] rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                      m.role === 'user'
                        ? 'bg-cyan-500/20 border border-cyan-400/35 text-white'
                        : 'bg-slate-900/90 border border-slate-700/70 text-slate-100'
                    }`}
                  >
                    {m.escalated && (
                      <div className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-rose-300">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        {t.chatbot.escalatedTag}
                      </div>
                    )}
                    <div>{m.text}</div>
                    {m.role === 'assistant' && (
                      <div className="mt-2 pt-2 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2">
                        {m.suggestedDepartment ? (
                          <span className="text-xs text-cyan-300">
                            {t.common.department}: {m.suggestedDepartment}
                          </span>
                        ) : (
                          <span />
                        )}
                        <button
                          type="button"
                          onClick={() => toggleSpeak(`msg-${m.id}`, m.text)}
                          className="inline-flex items-center gap-1 text-xs text-slate-300 hover:text-cyan-200 cursor-pointer"
                        >
                          {speakingId === `msg-${m.id}` ? (
                            <VolumeX className="w-3.5 h-3.5 text-rose-300" />
                          ) : (
                            <Volume2 className="w-3.5 h-3.5 text-cyan-300" />
                          )}
                          {speakingId === `msg-${m.id}` ? t.assistant.stopAudioBtn : t.assistant.listenBtn}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}
            {chatBusy && <div className="text-xs text-cyan-300">{t.common.loading}</div>}
            <div ref={chatEndRef} />
          </div>

          {/* 6 Guided Quick Questions */}
          <div className="px-4 pt-3 pb-2 border-t border-slate-800/80 bg-slate-950/50">
            <div className="text-[11px] font-medium text-slate-400 mb-2">{t.assistant.quickHeading}</div>
            <div className="flex flex-wrap gap-1.5">
              {quickQuestions.map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={chatBusy}
                  onClick={() => void sendChat(q)}
                  className="rounded-lg border border-slate-700 bg-slate-900/90 hover:border-cyan-400/50 hover:text-white px-2.5 py-1.5 text-[11px] text-slate-200 transition-colors cursor-pointer disabled:opacity-50"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>

          {chatError && (
            <div className="mx-4 mt-2 rounded-lg border border-rose-500/40 bg-rose-950/50 px-3 py-2 text-xs text-rose-200">
              {chatError}
            </div>
          )}

          {voiceListening && (
            <div
              aria-live="polite"
              className="mx-4 mt-2 flex items-center gap-2 rounded-lg border border-rose-500/40 bg-rose-950/45 px-3 py-1.5 text-xs text-rose-100"
            >
              <span className="w-2 h-2 rounded-full bg-rose-400 animate-pulse shrink-0" />
              <span className="truncate">{voiceInterim || t.voice.listeningHint}</span>
            </div>
          )}

          <form onSubmit={handleChatSubmit} className="p-4 border-t border-slate-800 flex items-center gap-2.5">
            <VoiceDictationButton
              iconOnly
              disabled={chatBusy}
              stopSignal={voiceStopSignal}
              onBeforeStart={() => stopBotSpeech()}
              onListeningChange={setVoiceListening}
              onInterimChange={setVoiceInterim}
              onTranscript={(text) => setChatInput((prev) => (prev.trim() ? `${prev.trimEnd()} ${text}` : text))}
              onError={(msg) => setChatError(msg)}
            />
            <input
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder={t.chatbot.placeholder}
              className="flex-1 min-w-0 rounded-lg bg-slate-950/80 border border-slate-700 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
            />
            <button
              type="submit"
              disabled={chatBusy || !chatInput.trim()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 px-4 py-2.5 text-sm font-semibold text-slate-950 cursor-pointer disabled:opacity-50 shrink-0"
            >
              <Send className="w-4 h-4" />
              {t.chatbot.send}
            </button>
          </form>
        </div>
      </div>

      {/* Connected Care Team Responsibilities */}
      <div className="glass-surface rounded-xl p-5">
        <h3 className="text-sm font-semibold text-white mb-3">{t.assistant.roleStripTitle}</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 text-xs">
          {[
            { label: t.roles.patient, desc: t.assistant.rolePatient },
            { label: t.roles.doctor, desc: t.assistant.roleDoctor },
            { label: t.roles.staff, desc: t.assistant.roleStaff },
            { label: t.roles.admin, desc: t.assistant.roleAdmin },
            { label: t.roles.caregiver, desc: t.assistant.roleCaregiver },
          ].map((item) => (
            <div key={item.label} className="space-y-1">
              <div className="font-semibold text-cyan-300">{item.label}</div>
              <div className="text-slate-300 leading-relaxed">{item.desc}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Original Report Modal */}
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
