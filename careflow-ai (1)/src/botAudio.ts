import { apiRequest } from './api';
import type { Language } from './types';

let currentAudio: HTMLAudioElement | null = null;
let currentObjectUrl: string | null = null;
let currentAbort: AbortController | null = null;
let currentToken = 0;
let activeId: string | null = null;
const listeners = new Set<(id: string | null) => void>();

function notify(id: string | null) {
  activeId = id;
  listeners.forEach((fn) => fn(id));
}

/**
 * Subscribe a UI component to the currently speaking/loading message ID.
 * Returns an unsubscribe cleanup function.
 */
export function setSpeechListener(listener: (id: string | null) => void): () => void {
  listeners.add(listener);
  listener(activeId);
  return () => {
    listeners.delete(listener);
  };
}

export function getActiveSpeechId(): string | null {
  return activeId;
}

/**
 * Immediately stops all AI voice output (both Gemini TTS audio and browser speechSynthesis)
 * and cancels any in-flight TTS download so audio never keeps playing after closing a panel.
 */
export function stopBotSpeech(): void {
  currentToken += 1;

  if (currentAbort) {
    try {
      currentAbort.abort();
    } catch {
      // Ignore abort errors
    }
    currentAbort = null;
  }

  if (currentAudio) {
    try {
      currentAudio.onended = null;
      currentAudio.onerror = null;
      currentAudio.pause();
      currentAudio.currentTime = 0;
      currentAudio.src = '';
    } catch {
      // Ignore audio teardown errors
    }
    currentAudio = null;
  }

  if (currentObjectUrl) {
    try {
      URL.revokeObjectURL(currentObjectUrl);
    } catch {
      // Ignore revoke errors
    }
    currentObjectUrl = null;
  }

  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore speechSynthesis cancel errors
    }
  }

  notify(null);
}

function base64ToBlob(base64: string, mimeType: string): Blob {
  const binary = window.atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

function fallbackBrowserSpeak(text: string, lang: Language, token: number, onError?: (msg: string) => void): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return false;
  }
  const targetPrefix = lang === 'te' ? 'te' : lang === 'hi' ? 'hi' : 'en';
  const voices = window.speechSynthesis.getVoices();
  const matchedVoice =
    voices.find((v) => v.lang.toLowerCase().startsWith(targetPrefix)) ||
    (lang === 'en' ? voices.find((v) => v.lang.toLowerCase().startsWith('en')) : undefined);

  // Never read Telugu/Hindi text with an English browser voice
  if (!matchedVoice && lang !== 'en') {
    onError?.(
      lang === 'te'
        ? 'ఈ పరికరంలో తెలుగు వాయిస్ అందుబాటులో లేదు.'
        : 'इस डिवाइस पर हिंदी आवाज़ उपलब्ध नहीं है।'
    );
    return false;
  }

  const cleanText = text.replace(/[*_`#>~]+/g, '').trim();
  const utterance = new SpeechSynthesisUtterance(cleanText);
  utterance.lang = matchedVoice?.lang || (lang === 'te' ? 'te-IN' : lang === 'hi' ? 'hi-IN' : 'en-IN');
  if (matchedVoice) {
    utterance.voice = matchedVoice;
  }
  utterance.rate = 0.95;
  utterance.onend = () => {
    if (currentToken === token) notify(null);
  };
  utterance.onerror = () => {
    if (currentToken === token) notify(null);
  };
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(utterance);
  return true;
}

/**
 * Plays natural multilingual speech (English, Telugu, Hindi) using the server-side Gemini TTS route.
 * Falls back cleanly to a matching local browser voice if needed, and stops immediately if stopBotSpeech() is called.
 */
export async function toggleBotSpeech(params: {
  id: string;
  text: string;
  lang: Language;
  onError?: (msg: string) => void;
}): Promise<void> {
  if (activeId === params.id) {
    stopBotSpeech();
    return;
  }

  stopBotSpeech();
  const token = currentToken;
  const controller = new AbortController();
  currentAbort = controller;
  notify(params.id);

  try {
    const res = await apiRequest<{ audioBase64: string; mimeType: string }>('/api/ai/tts', {
      method: 'POST',
      body: JSON.stringify({ text: params.text, language: params.lang }),
      signal: controller.signal,
    });

    if (currentToken !== token) return;

    const blob = base64ToBlob(res.audioBase64, res.mimeType || 'audio/wav');
    const url = URL.createObjectURL(blob);
    currentObjectUrl = url;

    const audio = new Audio(url);
    currentAudio = audio;
    audio.onended = () => {
      if (currentToken === token) stopBotSpeech();
    };
    audio.onerror = () => {
      if (currentToken === token) {
        stopBotSpeech();
        params.onError?.('Could not play voice audio.');
      }
    };
    await audio.play();
  } catch (err) {
    if (controller.signal.aborted || currentToken !== token) {
      return;
    }
    const ok = fallbackBrowserSpeak(params.text, params.lang, token, params.onError);
    if (!ok && currentToken === token) {
      stopBotSpeech();
      if (err instanceof Error && err.message) {
        params.onError?.(err.message);
      }
    }
  } finally {
    if (currentAbort === controller) {
      currentAbort = null;
    }
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', () => stopBotSpeech());
  window.addEventListener('beforeunload', () => stopBotSpeech());
}
