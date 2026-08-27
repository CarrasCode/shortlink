import { InjectionToken } from '@angular/core';

export type CutSound = 'light' | 'final';

export interface CutterAudio {
  prepare(): void;
  play(sound: CutSound): void;
  silence(): void;
  close(): void;
}

export type CutterAudioFactory = () => CutterAudio;

export const CUTTER_AUDIO_FACTORY = new InjectionToken<CutterAudioFactory>('CUTTER_AUDIO_FACTORY', {
  factory: () => createCutterAudio,
});

export function createCutterAudio(): CutterAudio {
  return new WebAudioCutterAudio();
}

class WebAudioCutterAudio implements CutterAudio {
  private context?: AudioContext;
  private unavailable = false;
  private noise?: AudioBuffer;
  private readonly active = new Set<AudioBufferSourceNode>();

  prepare(): void {
    if (this.unavailable) return;

    try {
      const AudioContextType =
        globalThis.AudioContext ??
        (globalThis as typeof globalThis & { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioContextType) {
        this.unavailable = true;
        return;
      }

      this.context ??= new AudioContextType();
      this.noise ??= this.createNoise(this.context);
      if (this.context.state === 'suspended') void this.context.resume().catch(() => undefined);
    } catch {
      this.context = undefined;
      this.unavailable = true;
    }
  }

  play(sound: CutSound): void {
    const context = this.context;
    if (!context || context.state !== 'running') return;

    try {
      const now = context.currentTime;
      const isFinal = sound === 'final';
      const duration = isFinal ? 0.078 : 0.056;
      const source = context.createBufferSource();
      const highPass = context.createBiquadFilter();
      const bandPass = context.createBiquadFilter();
      const gain = context.createGain();
      source.buffer = this.noise ?? this.createNoise(context);
      highPass.type = 'highpass';
      highPass.frequency.setValueAtTime(isFinal ? 1150 : 1850, now);
      highPass.Q.setValueAtTime(0.75, now);
      bandPass.type = 'bandpass';
      bandPass.frequency.setValueAtTime(isFinal ? 3800 : 5200, now);
      bandPass.Q.setValueAtTime(isFinal ? 0.9 : 1.15, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(isFinal ? 0.032 : 0.022, now + 0.002);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      source.connect(highPass).connect(bandPass).connect(gain).connect(context.destination);
      source.addEventListener('ended', () => this.active.delete(source), { once: true });
      this.active.add(source);
      source.start(now, 0, duration);
      source.stop(now + duration);
    } catch {
      // Sound is complementary; animation and completion remain authoritative.
    }
  }

  silence(): void {
    for (const source of this.active) {
      try {
        source.stop();
      } catch {
        // The source may already have ended.
      }
    }
    this.active.clear();
  }

  close(): void {
    this.silence();
    const context = this.context;
    this.context = undefined;
    this.noise = undefined;
    if (context && context.state !== 'closed') void context.close().catch(() => undefined);
  }

  private createNoise(context: AudioContext): AudioBuffer {
    const buffer = context.createBuffer(1, Math.ceil(context.sampleRate * 0.1), context.sampleRate);
    const samples = buffer.getChannelData(0);
    let state = 0x6d2b79f5;
    for (let index = 0; index < samples.length; index += 1) {
      state = Math.imul(state ^ (state >>> 15), state | 1);
      state ^= state + Math.imul(state ^ (state >>> 7), state | 61);
      samples[index] =
        (((state ^ (state >>> 14)) >>> 0) / 2 ** 31 - 1) * (1 - index / samples.length);
    }
    return buffer;
  }
}
