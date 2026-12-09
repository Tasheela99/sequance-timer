import { cueForAlarmSound, PRELOAD_SOUND_CUES, resolveSoundUrl } from '../constants/alarms';
import type { AlarmSoundId, SoundCueId } from '../models/types';

export interface AudioStatus {
  supported: boolean;
  unlocked: boolean;
  preloadedCount: number;
  totalAssets: number;
  error: string | null;
}

class AudioService {
  private ctx: AudioContext | null = null;
  private rawBuffers = new Map<SoundCueId, ArrayBuffer>();
  private decodedBuffers = new Map<SoundCueId, AudioBuffer>();
  private pendingFetches = new Map<SoundCueId, Promise<ArrayBuffer | null>>();
  private activeSource: AudioBufferSourceNode | null = null;
  private activeElement: HTMLAudioElement | null = null;
  private activeStopTimer: number | null = null;
  private playbackToken = 0;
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
    if (typeof window === 'undefined') return false;
    return this.getAudioContextCtor() !== null || typeof window.Audio === 'function';
  }

  public getStatus(): AudioStatus {
    const supported = this.isSupported();
    const unlocked = this.ctx !== null && this.ctx.state === 'running';
    return {
      supported,
      unlocked,
      preloadedCount: Math.max(this.decodedBuffers.size, this.rawBuffers.size),
      totalAssets: PRELOAD_SOUND_CUES.length,
      error: supported ? this.lastError : 'Audio playback is not supported in this browser.',
    };
  }

  public async unlock(): Promise<boolean> {
    const Ctor = this.getAudioContextCtor();
    if (!Ctor) {
      return typeof window !== 'undefined' && typeof window.Audio === 'function';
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

  public async preloadAll(): Promise<void> {
    if (typeof fetch !== 'function') return;
    await Promise.all(PRELOAD_SOUND_CUES.map((cue) => this.fetchRawBuffer(cue)));
    if (this.ctx && this.ctx.state === 'running') {
      await Promise.all(PRELOAD_SOUND_CUES.map((cue) => this.getDecodedBuffer(cue)));
    }
  }

  public stopAll(): void {
    this.playbackToken += 1;

    if (this.activeStopTimer !== null) {
      window.clearTimeout(this.activeStopTimer);
      this.activeStopTimer = null;
    }

    if (this.activeSource) {
      try {
        this.activeSource.onended = null;
        this.activeSource.stop();
        this.activeSource.disconnect();
      } catch {
        // Ignore if source already stopped
      }
      this.activeSource = null;
    }

    if (this.activeElement) {
      try {
        this.activeElement.pause();
        this.activeElement.currentTime = 0;
      } catch {
        // Ignore element stop errors
      }
      this.activeElement = null;
    }
  }

  public async play(
    sound: AlarmSoundId,
    volume: number = 1,
    muted: boolean = false,
    durationSec?: number,
  ): Promise<boolean> {
    return this.playCue(cueForAlarmSound(sound), volume, muted, durationSec);
  }

  public async playCue(
    cue: SoundCueId,
    volume: number = 1,
    muted: boolean = false,
    durationSec?: number,
  ): Promise<boolean> {
    if (muted || volume <= 0) {
      this.stopAll();
      return true;
    }

    const clampedVolume = Math.max(0.01, Math.min(1, volume));
    const safeDurationSec =
      typeof durationSec === 'number' && Number.isFinite(durationSec) && durationSec > 0
        ? durationSec
        : undefined;
    this.stopAll();
    const token = this.playbackToken;

    const Ctor = this.getAudioContextCtor();
    if (Ctor) {
      const unlocked = await this.unlock();
      if (token !== this.playbackToken) return true;
      if (unlocked && this.ctx) {
        const buffer = await this.getDecodedBuffer(cue);
        if (token !== this.playbackToken) return true;
        if (buffer) {
          return this.playAudioBuffer(this.ctx, buffer, clampedVolume, token, safeDurationSec);
        }
      }
    }

    return this.playHtmlAudioFallback(cue, clampedVolume, token, safeDurationSec);
  }

  private playAudioBuffer(
    ctx: AudioContext,
    buffer: AudioBuffer,
    volume: number,
    token: number,
    durationSec?: number,
  ): boolean {
    if (token !== this.playbackToken) return true;
    try {
      const source = ctx.createBufferSource();
      const gain = ctx.createGain();
      source.buffer = buffer;

      const startAt = ctx.currentTime;
      gain.gain.setValueAtTime(volume, startAt);

      if (durationSec !== undefined) {
        if (buffer.duration < durationSec) {
          source.loop = true;
        }
        const fadeOutStart = Math.max(startAt, startAt + durationSec - 0.15);
        gain.gain.setValueAtTime(volume, fadeOutStart);
        gain.gain.linearRampToValueAtTime(0.0001, startAt + durationSec);
      }

      source.connect(gain);
      gain.connect(ctx.destination);

      source.onended = () => {
        if (this.activeSource === source) {
          this.activeSource = null;
        }
        try {
          source.disconnect();
          gain.disconnect();
        } catch {
          // Ignore disconnect errors
        }
      };

      this.activeSource = source;
      source.start(startAt);
      if (durationSec !== undefined) {
        source.stop(startAt + durationSec);
      }
      this.lastError = null;
      return true;
    } catch (err) {
      this.lastError = err instanceof Error ? err.message : 'Unable to play alarm audio.';
      return false;
    }
  }

  private async playHtmlAudioFallback(
    cue: SoundCueId,
    volume: number,
    token: number,
    durationSec?: number,
  ): Promise<boolean> {
    if (typeof window === 'undefined' || typeof window.Audio !== 'function') {
      this.lastError = 'Audio playback is unavailable in this browser.';
      return false;
    }
    if (token !== this.playbackToken) return true;
    try {
      const audio = new window.Audio(resolveSoundUrl(cue));
      audio.volume = volume;
      audio.preload = 'auto';
      if (durationSec !== undefined) {
        audio.loop = true;
      }
      this.activeElement = audio;
      audio.addEventListener(
        'ended',
        () => {
          if (this.activeElement === audio) {
            this.activeElement = null;
          }
        },
        { once: true },
      );
      await audio.play();
      if (durationSec !== undefined && token === this.playbackToken) {
        this.activeStopTimer = window.setTimeout(() => {
          if (this.activeElement === audio) {
            this.stopAll();
          }
        }, Math.round(durationSec * 1000));
      }
      this.lastError = null;
      return true;
    } catch (err) {
      this.activeElement = null;
      this.lastError = err instanceof Error ? err.message : 'Browser blocked audio playback.';
      return false;
    }
  }

  private async fetchRawBuffer(cue: SoundCueId): Promise<ArrayBuffer | null> {
    const cached = this.rawBuffers.get(cue);
    if (cached) return cached;

    const inflight = this.pendingFetches.get(cue);
    if (inflight) return inflight;

    const promise = (async () => {
      try {
        const response = await fetch(resolveSoundUrl(cue));
        if (!response.ok) return null;
        const arrayBuffer = await response.arrayBuffer();
        this.rawBuffers.set(cue, arrayBuffer);
        return arrayBuffer;
      } catch {
        return null;
      } finally {
        this.pendingFetches.delete(cue);
      }
    })();

    this.pendingFetches.set(cue, promise);
    return promise;
  }

  private async getDecodedBuffer(cue: SoundCueId): Promise<AudioBuffer | null> {
    const existing = this.decodedBuffers.get(cue);
    if (existing) return existing;
    if (!this.ctx) return null;

    const raw = await this.fetchRawBuffer(cue);
    if (!raw || !this.ctx) return null;

    try {
      // Pass a detached copy so decodeAudioData never neuters our cached ArrayBuffer
      const decoded = await this.ctx.decodeAudioData(raw.slice(0));
      this.decodedBuffers.set(cue, decoded);
      return decoded;
    } catch {
      return null;
    }
  }
}

export const audioService = new AudioService();
