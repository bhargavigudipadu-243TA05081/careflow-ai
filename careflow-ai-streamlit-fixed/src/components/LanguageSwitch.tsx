import { Globe } from 'lucide-react';
import { useI18n } from '../i18n';
import type { Language } from '../types';

const LANG_OPTIONS: { code: Language; label: string }[] = [
  { code: 'en', label: 'English' },
  { code: 'te', label: 'తెలుగు' },
  { code: 'hi', label: 'हिंदी' },
];

export function LanguageSwitch({ compact = false }: { compact?: boolean }) {
  const { lang, setLang, t } = useI18n();

  return (
    <div
      className="inline-flex items-center gap-1 rounded-lg bg-slate-900/80 border border-slate-700/70 p-1"
      role="group"
      aria-label={t.lang.label}
    >
      {!compact && (
        <span className="pl-2 pr-1 text-cyan-300/80" aria-hidden="true">
          <Globe className="w-3.5 h-3.5" />
        </span>
      )}
      {LANG_OPTIONS.map((opt) => {
        const active = lang === opt.code;
        return (
          <button
            key={opt.code}
            type="button"
            onClick={() => setLang(opt.code)}
            className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              active
                ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/40'
                : 'text-slate-300 hover:text-white border border-transparent'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
