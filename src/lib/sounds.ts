"use client";
/**
 * A few short, quiet UI sounds, made with the Web Audio API (no audio files).
 * They play only on moments that matter: a focus session or Pomodoro round
 * ending, and the whole week's work being done. Off with one switch in
 * Settings; the choice is kept on this device.
 *
 * Bencho (bencho.dev) sounds need a Pro plan to download, so these are our own
 * synthesized tones. To use Bencho WAVs later, play the file in `play()` instead.
 */
import { useSyncExternalStore } from "react";

export type Cue = "complete" | "phase" | "celebrate";

const KEY = "gradepace-sounds";
const listeners = new Set<() => void>();

export function soundsEnabled(): boolean {
  if (typeof window === "undefined") return false;
  return localStorage.getItem(KEY) !== "off";
}

export function setSoundsEnabled(on: boolean) {
  localStorage.setItem(KEY, on ? "on" : "off");
  listeners.forEach((l) => l());
}

export function useSoundsEnabled(): boolean {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    soundsEnabled,
    () => false,
  );
}

// Notes as [frequency in Hz, start offset in seconds].
const CUES: Record<Cue, [number, number][]> = {
  phase: [[659.25, 0]], // E5, one soft bell
  complete: [[523.25, 0], [783.99, 0.11]], // C5 → G5
  celebrate: [[523.25, 0], [659.25, 0.09], [783.99, 0.18], [1046.5, 0.3]], // C major, up
};

let ctx: AudioContext | null = null;

/** Play a cue if sounds are on. Safe to call anywhere; does nothing on the server. */
export function play(cue: Cue) {
  if (!soundsEnabled()) return;
  try {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    ctx ??= new AC();
    if (ctx.state === "suspended") void ctx.resume();
    const t0 = ctx.currentTime + 0.01;
    const out = ctx.createGain();
    out.gain.value = 0.07; // quiet
    out.connect(ctx.destination);
    for (const [freq, at] of CUES[cue]) {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      const start = t0 + at;
      env.gain.setValueAtTime(0, start);
      env.gain.linearRampToValueAtTime(1, start + 0.012);
      env.gain.exponentialRampToValueAtTime(0.0001, start + 0.55);
      osc.connect(env).connect(out);
      osc.start(start);
      osc.stop(start + 0.6);
    }
  } catch {
    // No audio here; that's fine.
  }
}
