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
  onBeforeStart,
  onInterimChange,
  onListeningChange,
  compact = false,
  iconOnly = false,
  disabled = false,
  stopSignal,
}: {
  onTranscript: (text: string) => void;
  onError?: (msg: string) => void;
  onBeforeStart?: () => void;
  onInterimChange?: (text: string) => void;
  onListeningChange?: (listening: boolean) => void;
  compact?: boolean;
  iconOnly?: boolean;
  disabled?: boolean;
  stopSignal?: number;
}) {
  const { t, lang } = useI18n();
  const [listening, setListening] = useState(false);
  const [interimText, setInterimText] = useState('');
  const recRef = useRef<SpeechRecognitionInstance | null>(null);
  const activeRef = useRef(false);
  const onInterimRef = useRef(onInterimChange);
  const onListeningRef = useRef(onListeningChange);
  const onTranscriptRef = useRef(onTranscript);
  const onErrorRef = useRef(onError);
  const stopSignalRef = useRef(stopSignal);

  useEffect(() => {
    onInterimRef.current = onInterimChange;
    onListeningRef.current = onListeningChange;
    onTranscriptRef.current = onTranscript;
    onErrorRef.current = onError;
  }, [onInterimChange, onListeningChange, onTranscript, onError]);

  function stopListening() {
    activeRef.current = false;
    setListening(false);
    setInterimText('');
    onListeningRef.current?.(false);
    onInterimRef.current?.('');
    try {
      recRef.current?.stop();
    } catch {
      // Ignore stop errors
    }
  }

  useEffect(() => {
    return () => {
      activeRef.current = false;
      onListeningRef.current?.(false);
      onInterimRef.current?.('');
      try {
        recRef.current?.stop();
      } catch {
        // Ignore cleanup stop errors
      }
    };
  }, []);

  useEffect(() => {
    if (activeRef.current) {
      activeRef.current = false;
      setListening(false);
      setInterimText('');
      onListeningRef.current?.(false);
      onInterimRef.current?.('');
      try {
        recRef.current?.stop();
      } catch {
        // Ignore stop errors
      }
    }
  }, [lang]);

  useEffect(() => {
    if (stopSignal !== undefined && stopSignal !== stopSignalRef.current) {
      stopSignalRef.current = stopSignal;
      if (activeRef.current) {
        activeRef.current = false;
        setListening(false);
        setInterimText('');
        onListeningRef.current?.(false);
        onInterimRef.current?.('');
        try {
          recRef.current?.stop();
        } catch {
          // Ignore stop errors
        }
      }
    }
  }, [stopSignal]);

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
      onErrorRef.current?.(t.voice.unsupported);
      return;
    }

    onBeforeStart?.();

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
        onTranscriptRef.current(finalChunk.trim());
      }
      const cleanInterim = interimChunk.trim();
      setInterimText(cleanInterim);
      onInterimRef.current?.(cleanInterim);
    };

    rec.onerror = (ev) => {
      if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
        onErrorRef.current?.(t.voice.permissionDenied);
      } else if (ev.error !== 'no-speech' && ev.error !== 'aborted') {
        onErrorRef.current?.(t.voice.dictationError);
      }
      stopListening();
    };

    rec.onend = () => {
      activeRef.current = false;
      setListening(false);
      setInterimText('');
      onListeningRef.current?.(false);
      onInterimRef.current?.('');
    };

    recRef.current = rec;
    activeRef.current = true;
    setListening(true);
    setInterimText('');
    onListeningRef.current?.(true);
    onInterimRef.current?.('');
    try {
      rec.start();
    } catch {
      stopListening();
      onErrorRef.current?.(t.voice.dictationError);
    }
  }

  if (iconOnly) {
    const label = listening ? t.botWidget.stopListening : t.botWidget.speakToType;
    return (
      <button
        type="button"
        disabled={disabled}
        onClick={toggleDictation}
        aria-pressed={listening}
        aria-label={label}
        title={label}
        className={`inline-flex items-center justify-center rounded-lg border transition-colors cursor-pointer disabled:opacity-50 shrink-0 ${
          compact ? 'p-2' : 'p-2.5'
        } ${
          listening
            ? 'border-rose-400/75 bg-rose-500/25 text-rose-200 hover:bg-rose-500/35 animate-pulse'
            : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-cyan-400/60 hover:text-cyan-200'
        }`}
      >
        {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
      </button>
    );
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
