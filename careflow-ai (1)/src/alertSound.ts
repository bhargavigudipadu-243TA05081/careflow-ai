import type { AlertPriority } from './types';

const STORAGE_KEY = 'careflow_alert_sound_enabled';

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  return audioCtx;
}

export function isAlertSoundEnabled(): boolean {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw === null ? true : raw === '1';
  } catch {
    return true;
  }
}

export function setAlertSoundEnabled(enabled: boolean): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, enabled ? '1' : '0');
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function unlockAlertAudio(): void {
  try {
    const ctx = getAudioContext();
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume();
    }
  } catch {
    // Ignore autoplay restriction errors until next user gesture
  }
}

function scheduleTone(
  ctx: AudioContext,
  freq: number,
  startOffsetSec: number,
  durationSec: number,
  peakGain: number,
  type: OscillatorType
): void {
  const start = ctx.currentTime + startOffsetSec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);

  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(peakGain, start + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + durationSec + 0.03);
}

/**
 * Plays a distinct Web Audio API alert chime without relying on external audio files.
 * High/critical alerts play a triple urgent chime; low/medium alerts play a softer double chime.
 */
export function playAlertSound(priority: AlertPriority = 'high', force = false): void {
  if (!force && !isAlertSoundEnabled()) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    if (priority === 'critical' || priority === 'high') {
      scheduleTone(ctx, 880, 0.0, 0.16, 0.22, 'triangle');
      scheduleTone(ctx, 1174.66, 0.2, 0.16, 0.24, 'triangle');
      scheduleTone(ctx, 987.77, 0.42, 0.22, 0.22, 'triangle');
    } else {
      scheduleTone(ctx, 659.25, 0.0, 0.18, 0.16, 'sine');
      scheduleTone(ctx, 880, 0.22, 0.24, 0.16, 'sine');
    }
  } catch {
    // Ignore audio synthesis errors in restricted environments
  }
}
