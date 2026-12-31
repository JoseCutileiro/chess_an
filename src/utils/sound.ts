import { useSyncExternalStore } from 'react';

/**
 * Board sounds, synthesised on the fly: no audio files to download or license.
 * A knock is a short burst of filtered noise (the contact) over a falling low tone (the wood).
 */
const KEY = 'ocr-sound';
const listeners = new Set<() => void>();
let enabled = load();
let context: AudioContext | null = null;

function load(): boolean {
  try {
    return localStorage.getItem(KEY) !== 'off';
  } catch {
    return true;
  }
}

export function useSound(): [boolean, () => void] {
  const value = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => enabled,
  );
  const toggle = () => {
    enabled = !enabled;
    try {
      localStorage.setItem(KEY, enabled ? 'on' : 'off');
    } catch {
      // Not remembered in private mode.
    }
    listeners.forEach((listener) => listener());
    if (enabled) playMoveSound('e4');
  };
  return [value, toggle];
}

export type SoundKind = 'move' | 'capture' | 'castle' | 'check' | 'mate';

export function soundFor(san: string): SoundKind {
  if (san.includes('#')) return 'mate';
  if (san.includes('+')) return 'check';
  if (san.includes('x')) return 'capture';
  return san.startsWith('O-O') ? 'castle' : 'move';
}

export function playMoveSound(san: string): void {
  if (!enabled || typeof AudioContext === 'undefined') return;
  context ??= new AudioContext();
  // Browsers keep audio suspended until the user has interacted with the page.
  if (context.state === 'suspended') void context.resume();
  const now = context.currentTime;
  const kind = soundFor(san);
  if (kind === 'capture') {
    knock(context, now, 260, 0.55);
    knock(context, now + 0.045, 170, 0.8);
  } else if (kind === 'castle') {
    knock(context, now, 190, 0.6);
    knock(context, now + 0.11, 165, 0.6);
  } else {
    knock(context, now, 180, 0.7);
  }
  if (kind === 'check') tone(context, now + 0.05, 660, 0.16);
  if (kind === 'mate') [523, 659, 784].forEach((pitch, i) => tone(context!, now + 0.08 + i * 0.1, pitch, 0.35));
}

function envelope(audio: AudioContext, at: number, volume: number, seconds: number): GainNode {
  const gain = audio.createGain();
  gain.gain.setValueAtTime(volume, at);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
  gain.connect(audio.destination);
  return gain;
}

function knock(audio: AudioContext, at: number, pitch: number, volume: number): void {
  const body = audio.createOscillator();
  body.frequency.setValueAtTime(pitch, at);
  body.frequency.exponentialRampToValueAtTime(pitch * 0.55, at + 0.08);
  body.connect(envelope(audio, at, volume * 0.6, 0.1));
  body.start(at);
  body.stop(at + 0.11);

  const samples = Math.floor(audio.sampleRate * 0.03);
  const buffer = audio.createBuffer(1, samples, audio.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < samples; i++) data[i] = Math.random() * 2 - 1;
  const noise = audio.createBufferSource();
  noise.buffer = buffer;
  const filter = audio.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = pitch * 9;
  noise.connect(filter).connect(envelope(audio, at, volume * 0.5, 0.03));
  noise.start(at);
}

function tone(audio: AudioContext, at: number, pitch: number, seconds: number): void {
  const oscillator = audio.createOscillator();
  oscillator.type = 'triangle';
  oscillator.frequency.value = pitch;
  oscillator.connect(envelope(audio, at, 0.12, seconds));
  oscillator.start(at);
  oscillator.stop(at + seconds);
}
