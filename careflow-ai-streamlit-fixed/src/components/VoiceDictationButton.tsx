import { useEffect, useRef, useState } from 'react';
import { Mic, MicOff } from 'lucide-react';
import { useI18n } from '../i18n';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onend: (() => void) | null;
  onerror: ((ev: SpeechRecognitionErrorEventLike) => void) | null;
  start: () => void;
  stop: () => void;
}

export function VoiceDictationButton({
  onTranscript,
  onError,
  compact = false,
  disabled = false,
}: {
  onTranscript: (text: string) => void;
  onError?: (msg: string) => void;
  compact?: boolean;
  disabled?: boolean;
}) {
  const { t, lang } = useI18n();
  const [listening, setListening] = useState(false);
  const [interimText, setInterimText] = useState('');
  const recRef = useRef<SpeechRecognitionInstance | null>(null);
  const activeRef = useRef(false);

  useEffect(() => {
    return () => {
      activeRef.current = false;
      try {
        recRef.current?.stop();
      } catch {
        // Ignore cleanup stop errors
      }
    };
  }, []);

  function stopListening() {
    activeRef.current = false;
    setListening(false);
    setInterimText('');
    try {
      recRef.current?.stop();
    } catch {
      // Ignore stop errors
    }
  }

  function toggleDictation() {
    if (listening) {
      stopListening();
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const Ctor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Ctor) {
      onError?.(t.voice.unsupported);
      return;
    }

    const rec = new Ctor();
    rec.lang = lang === 'te' ? 'te-IN' : lang === 'hi' ? 'hi-IN' : 'en-IN';
    rec.continuous = true;
    rec.interimResults = true;

    rec.onresult = (ev) => {
      let finalChunk = '';
      let interimChunk = '';
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const res = ev.results[i];
        const phrase = res?.[0]?.transcript || '';
        if (res.isFinal) {
          finalChunk += phrase;
        } else {
          interimChunk += phrase;
        }
      }
      if (finalChunk.trim()) {
        onTranscript(finalChunk.trim());
      }
      setInterimText(interimChunk.trim());
    };

    rec.onerror = (ev) => {
      if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
        onError?.(t.voice.permissionDenied);
      } else if (ev.error !== 'no-speech' && ev.error !== 'aborted') {
        onError?.(t.voice.dictationError);
      }
      stopListening();
    };

    rec.onend = () => {
      if (activeRef.current) {
        activeRef.current = false;
      }
      setListening(false);
      setInterimText('');
    };

    recRef.current = rec;
    activeRef.current = true;
    setListening(true);
    setInterimText('');
    try {
      rec.start();
    } catch {
      stopListening();
      onError?.(t.voice.dictationError);
    }
  }

  return (
    <div className="inline-flex items-center gap-2">
      <button
        type="button"
        disabled={disabled}
        onClick={toggleDictation}
        aria-pressed={listening}
        className={`inline-flex items-center gap-1.5 rounded-lg border font-medium transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0 ${
          compact ? 'px-2.5 py-1.5 text-xs' : 'px-3 py-1.5 text-xs'
        } ${
          listening
            ? 'border-rose-400/70 bg-rose-500/20 text-rose-200 hover:bg-rose-500/30'
            : 'border-cyan-400/40 bg-cyan-500/15 text-cyan-200 hover:bg-cyan-500/25'
        }`}
      >
        {listening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
        {listening ? t.voice.stopDictation : t.voice.startDictation}
      </button>
      {listening && (
        <span className="text-[11px] text-cyan-300 max-w-[200px] truncate" aria-live="polite">
          {interimText || t.voice.listeningHint}
        </span>
      )}
    </div>
  );
}
