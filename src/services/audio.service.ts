import type { AlarmSoundId } from '../models/types';

export interface AudioStatus {
  supported: boolean;
  unlocked: boolean;
  error: string | null;
}

class AudioService {
  private ctx: AudioContext | null = null;
  private lastError: string | null = null;

  private getAudioContextCtor(): typeof AudioContext | null {
    if (typeof window === 'undefined') return null;
    const win = window as unknown as {
      AudioContext?: typeof AudioContext;
      webkitAudioContext?: typeof AudioContext;
    };
    return win.AudioContext ?? win.webkitAudioContext ?? null;
  }

  public isSupported(): boolean {
    return this.getAudioContextCtor() !== null;
  }

  public getStatus(): AudioStatus {
    const supported = this.isSupported();
    const unlocked = this.ctx !== null && this.ctx.state === 'running';
    return {
      supported,
      unlocked,
      error: supported ? this.lastError : 'Web Audio API is not supported in this browser.',
    };
  }

  public async unlock(): Promise<boolean> {
    const Ctor = this.getAudioContextCtor();
    if (!Ctor) {
      this.lastError = 'Web Audio API is unavailable in this browser.';
      return false;
    }
    try {
      if (!this.ctx) {
        this.ctx = new Ctor();
      }
      if (this.ctx.state === 'suspended') {
        await this.ctx.resume();
      }
      this.lastError = null;
      return this.ctx.state === 'running';
    } catch (err) {
      this.lastError = err instanceof Error ? err.message : 'Unable to initialize audio playback.';
      return false;
    }
  }

  public async play(sound: AlarmSoundId, volume: number = 1, muted: boolean = false): Promise<boolean> {
    if (muted || volume <= 0) return true;
    const ok = await this.unlock();
    if (!ok || !this.ctx) return false;

    const clampedVolume = Math.max(0.01, Math.min(1, volume));
    const now = this.ctx.currentTime + 0.01;

    switch (sound) {
      case 'soft-bell':
        this.playSoftBell(this.ctx, now, clampedVolume);
        break;
      case 'classic-beep':
        this.playClassicBeep(this.ctx, now, clampedVolume);
        break;
      case 'digital-alert':
        this.playDigitalAlert(this.ctx, now, clampedVolume);
        break;
      case 'double-chime':
        this.playDoubleChime(this.ctx, now, clampedVolume);
        break;
      case 'gentle-notification':
        this.playGentleNotification(this.ctx, now, clampedVolume);
        break;
      case 'completion-melody':
        this.playCompletionMelody(this.ctx, now, clampedVolume);
        break;
    }
    return true;
  }

  private scheduleTone(
    ctx: AudioContext,
    startTime: number,
    duration: number,
    frequency: number,
    type: OscillatorType,
    peakGain: number,
    attack: number = 0.012,
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, startTime);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  private playSoftBell(ctx: AudioContext, now: number, volume: number): void {
    this.scheduleTone(ctx, now, 0.95, 587.33, 'sine', 0.42 * volume, 0.015);
    this.scheduleTone(ctx, now, 0.65, 1174.66, 'sine', 0.16 * volume, 0.01);
    this.scheduleTone(ctx, now, 0.45, 1760, 'triangle', 0.07 * volume, 0.01);
  }

  private playClassicBeep(ctx: AudioContext, now: number, volume: number): void {
    this.scheduleTone(ctx, now, 0.16, 880, 'square', 0.2 * volume, 0.008);
    this.scheduleTone(ctx, now + 0.22, 0.16, 880, 'square', 0.2 * volume, 0.008);
  }

  private playDigitalAlert(ctx: AudioContext, now: number, volume: number): void {
    this.scheduleTone(ctx, now, 0.12, 1046.5, 'sawtooth', 0.16 * volume, 0.006);
    this.scheduleTone(ctx, now + 0.14, 0.12, 1318.5, 'sawtooth', 0.16 * volume, 0.006);
    this.scheduleTone(ctx, now + 0.28, 0.18, 1568, 'sawtooth', 0.18 * volume, 0.006);
  }

  private playDoubleChime(ctx: AudioContext, now: number, volume: number): void {
    this.scheduleTone(ctx, now, 0.5, 659.25, 'sine', 0.36 * volume, 0.012);
    this.scheduleTone(ctx, now, 0.35, 1318.5, 'triangle', 0.12 * volume, 0.01);
    this.scheduleTone(ctx, now + 0.22, 0.65, 880, 'sine', 0.38 * volume, 0.012);
    this.scheduleTone(ctx, now + 0.22, 0.45, 1760, 'triangle', 0.12 * volume, 0.01);
  }

  private playGentleNotification(ctx: AudioContext, now: number, volume: number): void {
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, idx) => {
      this.scheduleTone(ctx, now + idx * 0.14, 0.32, freq, 'sine', 0.28 * volume, 0.015);
    });
  }

  private playCompletionMelody(ctx: AudioContext, now: number, volume: number): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const duration = idx === notes.length - 1 ? 0.85 : 0.28;
      this.scheduleTone(ctx, now + idx * 0.16, duration, freq, 'sine', 0.34 * volume, 0.012);
      this.scheduleTone(ctx, now + idx * 0.16, duration * 0.7, freq * 2, 'triangle', 0.08 * volume, 0.01);
    });
  }
}

export const audioService = new AudioService();
