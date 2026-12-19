import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertTriangle,
  FileText,
  Maximize2,
  MessageSquare,
  Paperclip,
  Send,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useI18n } from '../i18n';
import { apiRequest } from '../api';
import { playAlertSound } from '../alertSound';
import { setSpeechListener, stopBotSpeech, toggleBotSpeech } from '../botAudio';
import { VoiceDictationButton } from './VoiceDictationButton';
import type { BootstrapPayload, ChatMessage, MedicalReport } from '../types';

function inferMimeType(file: File): string {
  const raw = (file.type || '').toLowerCase();
  if (raw === 'image/jpg') return 'image/jpeg';
  if (raw && raw !== 'application/octet-stream') return raw;
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.pdf')) return 'application/pdf';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.txt')) return 'text/plain';
  return 'application/octet-stream';
}

export function FloatingAiBot({
  data,
  onOpenFull,
  onRefresh,
  onToast,
  hideTrigger = false,
}: {
  data: BootstrapPayload;
  onOpenFull: () => void;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, isError?: boolean) => void;
  hideTrigger?: boolean;
}) {
  const { t, lang } = useI18n();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>(data.chatHistory || []);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [attachedFile, setAttachedFile] = useState<{
    name: string;
    mimeType: string;
    base64Data: string;
  } | null>(null);
  const [readingFile, setReadingFile] = useState(false);
  const [voiceListening, setVoiceListening] = useState(false);
  const [voiceInterim, setVoiceInterim] = useState('');
  const [voiceStopSignal, setVoiceStopSignal] = useState(0);
  const endRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const canUpload = data.user.role !== 'caregiver' && Boolean(data.user.patientId || data.patients[0]?.patientId);

  useEffect(() => {
    setMessages(data.chatHistory || []);
  }, [data.chatHistory]);

  useEffect(() => {
    const unsub = setSpeechListener((id) => setSpeakingId(id));
    return () => {
      stopBotSpeech();
      unsub();
    };
  }, []);

  // Stop speaking and listening immediately when closing drawer, switching language, or hiding trigger
  useEffect(() => {
    if (!open || hideTrigger) {
      stopBotSpeech();
      setVoiceStopSignal((n) => n + 1);
    }
  }, [open, hideTrigger]);

  useEffect(() => {
    stopBotSpeech();
  }, [lang]);

  useEffect(() => {
    if (open) {
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, busy, open]);

  if (hideTrigger && !open) {
    return null;
  }

  function closeBot() {
    stopBotSpeech();
    setVoiceStopSignal((n) => n + 1);
    setOpen(false);
  }

  function toggleBot() {
    if (open) {
      stopBotSpeech();
      setVoiceStopSignal((n) => n + 1);
      setOpen(false);
    } else {
      setOpen(true);
    }
  }

  function handleSpeak(id: string, text: string) {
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
    const resolvedMime = inferMimeType(file);
    if (!['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'text/plain'].includes(resolvedMime)) {
      onToast('Unsupported file format. Upload PDF, JPG, PNG, WEBP, or TXT.', true);
      e.target.value = '';
      return;
    }
    setError('');
    setReadingFile(true);
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      if (commaIdx !== -1) {
        setAttachedFile({
          name: file.name,
          mimeType: resolvedMime,
          base64Data: result.slice(commaIdx + 1),
        });
      }
      setReadingFile(false);
    };
    reader.onerror = () => {
      setReadingFile(false);
      onToast(t.common.errorGeneric, true);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  }

  async function sendMessage(text: string) {
    const trimmed = text.trim();
    if (!trimmed && !attachedFile) return;
    if (readingFile) return;

    stopBotSpeech();
    setVoiceStopSignal((n) => n + 1);
    setError('');
    setBusy(true);
    const pendingFile = attachedFile;
    setInput('');
    setAttachedFile(null);

    try {
      if (pendingFile) {
        const res = await apiRequest<MedicalReport & { userMsg?: ChatMessage; botMsg?: ChatMessage }>(
          '/api/reports/scan',
          {
            method: 'POST',
            body: JSON.stringify({
              patientId: data.user.patientId || data.patients[0]?.patientId,
              title: pendingFile.name.replace(/\.[^/.]+$/, '') || 'Medical Report',
              category: 'Laboratory',
              fileName: pendingFile.name,
              mimeType: pendingFile.mimeType,
              base64Data: pendingFile.base64Data,
              rawText: trimmed,
              language: lang,
              addToChat: true,
            }),
          }
        );
        if (res.userMsg && res.botMsg) {
          setMessages((prev) => [...prev, res.userMsg!, res.botMsg!]);
        }
        onToast(t.common.successSaved);
        await onRefresh();
      } else {
        const res = await apiRequest<{ userMsg: ChatMessage; botMsg: ChatMessage }>('/api/ai/chat', {
          method: 'POST',
          body: JSON.stringify({
            message: trimmed,
            language: lang,
            activeReportId: data.reports[0]?.id || '',
          }),
        });
        setMessages((prev) => [...prev, res.userMsg, res.botMsg]);
        if (res.botMsg.escalated) {
          playAlertSound('high');
          onToast(t.alertsSound.newAlertToast, true);
          await onRefresh();
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t.common.errorGeneric);
      setInput(trimmed);
      if (pendingFile) setAttachedFile(pendingFile);
    } finally {
      setBusy(false);
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    void sendMessage(input);
  }

  const starters = [t.chatbot.starter1, t.chatbot.starter2, t.chatbot.starter3];

  return (
    <>
      {open && (
        <div
          role="dialog"
          aria-label={t.chatbot.title}
          className="fixed bottom-20 right-4 sm:right-6 z-40 w-[calc(100vw-2rem)] sm:w-[400px] h-[540px] max-h-[calc(100vh-8rem)] glass-panel rounded-2xl shadow-2xl border border-cyan-400/30 flex flex-col overflow-hidden animate-view-in"
        >
          <div className="px-4 py-3 border-b border-slate-700/70 bg-slate-950/60 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-cyan-500/20 border border-cyan-400/40 flex items-center justify-center text-cyan-300 shrink-0">
                <MessageSquare className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-semibold text-white truncate">{t.chatbot.title}</div>
                <div className="text-[11px] text-cyan-300/90 truncate">{t.roles[data.user.role]}</div>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => {
                  closeBot();
                  onOpenFull();
                }}
                title={t.botWidget.fullView}
                aria-label={t.botWidget.fullView}
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800/70 cursor-pointer"
              >
                <Maximize2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={closeBot}
                title={t.botWidget.closeLabel}
                aria-label={t.botWidget.closeLabel}
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800/70 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {messages.length === 0 ? (
              <div className="space-y-3 py-2">
                <p className="text-xs text-slate-200 leading-relaxed">{t.botWidget.quickGreeting}</p>
                {canUpload && (
                  <p className="text-[11px] text-cyan-300/90 leading-relaxed">{t.botWidget.scanPromptHint}</p>
                )}
                <p className="text-[11px] text-amber-300/90 leading-relaxed">{t.chatbot.disclaimer}</p>
                <div className="flex flex-col gap-1.5 pt-1">
                  {starters.map((s) => (
                    <button
                      key={s}
                      type="button"
                      disabled={busy}
                      onClick={() => void sendMessage(s)}
                      className="text-left rounded-lg border border-slate-700/80 bg-slate-900/80 hover:border-cyan-400/50 hover:text-white px-3 py-2 text-xs text-slate-200 transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((m) => (
                <div
                  key={m.id}
                  className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[88%] rounded-xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                      m.role === 'user'
                        ? 'bg-cyan-500/20 border border-cyan-400/35 text-white'
                        : 'bg-slate-900/90 border border-slate-700/70 text-slate-100'
                    }`}
                  >
                    {m.escalated && (
                      <div className="mb-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-rose-300">
                        <AlertTriangle className="w-3 h-3" />
                        {t.chatbot.escalatedTag}
                      </div>
                    )}
                    <div>{m.text}</div>
                    {m.role === 'assistant' && (
                      <div className="mt-1.5 pt-1.5 border-t border-slate-800 flex items-center justify-between gap-2">
                        <span className="text-[10px] text-cyan-300 truncate">
                          {m.suggestedDepartment ? `${t.common.department}: ${m.suggestedDepartment}` : ''}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleSpeak(`flt-${m.id}`, m.text)}
                          className="inline-flex items-center gap-1 text-[10px] font-medium text-slate-200 hover:text-cyan-200 cursor-pointer shrink-0"
                        >
                          {speakingId === `flt-${m.id}` ? (
                            <>
                              <VolumeX className="w-3 h-3 text-rose-300" />
                              <span className="text-rose-300">{t.assistant.stopAudioBtn}</span>
                            </>
                          ) : (
                            <>
                              <Volume2 className="w-3 h-3 text-cyan-300" />
                              <span>{t.assistant.listenBtn}</span>
                            </>
                          )}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}
            {busy && (
              <div className="text-xs text-cyan-300">
                {t.reports.scanning}
              </div>
            )}
            <div ref={endRef} />
          </div>

          {error && (
            <div className="mx-3 mb-2 rounded-lg border border-rose-500/40 bg-rose-950/60 px-3 py-1.5 text-[11px] text-rose-200">
              {error}
            </div>
          )}

          {(readingFile || attachedFile) && (
            <div className="mx-3 mb-2 flex items-center justify-between gap-2 rounded-lg border border-cyan-500/35 bg-cyan-950/40 px-3 py-1.5 text-[11px] text-cyan-100">
              <div className="flex items-center gap-1.5 min-w-0">
                <FileText className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                <span className="truncate">{readingFile ? t.botWidget.readingFile : attachedFile?.name}</span>
              </div>
              {attachedFile && (
                <button
                  type="button"
                  onClick={() => setAttachedFile(null)}
                  title={t.botWidget.removeFile}
                  aria-label={t.botWidget.removeFile}
                  className="text-slate-300 hover:text-white cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

          {voiceListening && (
            <div
              aria-live="polite"
              className="mx-3 mb-2 flex items-center gap-2 rounded-lg border border-rose-500/40 bg-rose-950/45 px-3 py-1.5 text-[11px] text-rose-100"
            >
              <span className="w-2 h-2 rounded-full bg-rose-400 animate-pulse shrink-0" />
              <span className="truncate">{voiceInterim || t.voice.listeningHint}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="p-3 border-t border-slate-800 flex items-center gap-2 bg-slate-950/50">
            {canUpload && (
              <>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,image/jpeg,image/png,image/webp,text/plain"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={busy || readingFile}
                  onClick={() => fileInputRef.current?.click()}
                  title={t.botWidget.attachFile}
                  aria-label={t.botWidget.attachFile}
                  className="inline-flex items-center justify-center rounded-lg border border-slate-700 bg-slate-900 hover:border-cyan-400/60 hover:text-cyan-200 p-2 text-slate-300 cursor-pointer disabled:opacity-50 shrink-0"
                >
                  <Paperclip className="w-4 h-4" />
                </button>
              </>
            )}
            <VoiceDictationButton
              compact
              iconOnly
              disabled={busy || readingFile}
              stopSignal={voiceStopSignal}
              onBeforeStart={() => stopBotSpeech()}
              onListeningChange={setVoiceListening}
              onInterimChange={setVoiceInterim}
              onTranscript={(text) => setInput((prev) => (prev.trim() ? `${prev.trimEnd()} ${text}` : text))}
              onError={(msg) => setError(msg)}
            />
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={attachedFile ? t.reports.orPasteText : t.chatbot.placeholder}
              className="flex-1 min-w-0 rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
            />
            <button
              type="submit"
              disabled={busy || readingFile || (!input.trim() && !attachedFile)}
              aria-label={t.chatbot.send}
              className="inline-flex items-center justify-center rounded-lg bg-cyan-500 hover:bg-cyan-400 px-3 py-2 text-slate-950 cursor-pointer disabled:opacity-50 shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      )}

      {!hideTrigger && (
        <button
          type="button"
          onClick={toggleBot}
          aria-expanded={open}
          aria-label={open ? t.botWidget.closeLabel : t.botWidget.openLabel}
          className="fixed bottom-5 right-4 sm:right-6 z-40 inline-flex items-center gap-2 rounded-full bg-cyan-500 hover:bg-cyan-400 px-4 py-3 text-sm font-semibold text-slate-950 shadow-xl shadow-cyan-950/50 transition-transform active:scale-95 cursor-pointer whitespace-nowrap"
        >
          {open ? <X className="w-4 h-4" /> : <MessageSquare className="w-4 h-4" />}
          <span>{open ? t.botWidget.closeLabel : t.botWidget.openLabel}</span>
        </button>
      )}
    </>
  );
}
