import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Send, AlertTriangle } from 'lucide-react';
import { useI18n } from '../../i18n';
import { apiRequest } from '../../api';
import type { BootstrapPayload, ChatMessage } from '../../types';

export function ChatbotModule({
  data,
  onRefresh,
}: {
  data: BootstrapPayload;
  onRefresh: () => Promise<void>;
}) {
  const { t, lang } = useI18n();
  const [messages, setMessages] = useState<ChatMessage[]>(data.chatHistory || []);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMessages(data.chatHistory || []);
  }, [data.chatHistory]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, busy]);

  async function sendMessage(text: string) {
    const trimmed = text.trim();
    if (!trimmed) return;
    setError('');
    setBusy(true);
    setInput('');
    try {
      const res = await apiRequest<{ userMsg: ChatMessage; botMsg: ChatMessage }>('/api/ai/chat', {
        method: 'POST',
        body: JSON.stringify({ message: trimmed, language: lang }),
      });
      setMessages((prev) => [...prev, res.userMsg, res.botMsg]);
      if (res.botMsg.escalated) {
        await onRefresh();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t.common.errorGeneric);
      setInput(trimmed);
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
    <div className="space-y-4 animate-view-in flex flex-col h-[calc(100vh-11rem)] min-h-[520px]">
      <div>
        <h2 className="text-2xl font-bold text-white">{t.chatbot.title}</h2>
        <p className="text-sm text-slate-400 mt-1">{t.chatbot.subtitle}</p>
        <p className="text-xs text-amber-300/90 mt-1">{t.chatbot.disclaimer}</p>
      </div>

      <div className="glass-surface rounded-xl flex-1 flex flex-col overflow-hidden">
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center gap-4 py-8">
              <p className="text-sm text-slate-400 max-w-md">{t.chatbot.emptyHint}</p>
              <div className="flex flex-wrap justify-center gap-2 max-w-xl">
                {starters.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => void sendMessage(s)}
                    className="rounded-lg border border-slate-700 bg-slate-900/80 hover:border-cyan-400/50 px-3.5 py-2 text-xs text-slate-200 transition-colors cursor-pointer"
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
                  className={`max-w-[82%] rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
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
                  {m.suggestedDepartment && m.role === 'assistant' && (
                    <div className="mt-2 pt-2 border-t border-slate-800 text-xs text-cyan-300">
                      {t.common.department}: {m.suggestedDepartment}
                    </div>
                  )}
                </div>
              </div>
            ))
          )}
          {busy && (
            <div className="text-xs text-cyan-300">{t.common.loading}</div>
          )}
          <div ref={endRef} />
        </div>

        {error && (
          <div className="mx-4 mb-2 rounded-lg border border-rose-500/40 bg-rose-950/50 px-3 py-2 text-xs text-rose-200">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="p-4 border-t border-slate-800 flex items-center gap-3">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={t.chatbot.placeholder}
            className="flex-1 rounded-lg bg-slate-950/80 border border-slate-700 px-4 py-2.5 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
          />
          <button
            type="submit"
            disabled={busy || !input.trim()}
            className="inline-flex items-center gap-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 px-4 py-2.5 text-sm font-semibold text-slate-950 cursor-pointer disabled:opacity-50"
          >
            <Send className="w-4 h-4" />
            {t.chatbot.send}
          </button>
        </form>
      </div>
    </div>
  );
}
