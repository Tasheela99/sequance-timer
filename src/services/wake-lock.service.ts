interface WakeLockSentinelLike {
  released: boolean;
  release: () => Promise<void>;
  addEventListener?: (type: 'release', listener: () => void) => void;
}

interface NavigatorWithWakeLock {
  wakeLock?: {
    request: (type: 'screen') => Promise<WakeLockSentinelLike>;
  };
}

class WakeLockService {
  private sentinel: WakeLockSentinelLike | null = null;
  private active = false;

  public isSupported(): boolean {
    if (typeof navigator === 'undefined') return false;
    const nav = navigator as unknown as NavigatorWithWakeLock;
    return typeof nav.wakeLock?.request === 'function';
  }

  public isActive(): boolean {
    return this.active && this.sentinel !== null && !this.sentinel.released;
  }

  public async acquire(): Promise<boolean> {
    if (!this.isSupported()) return false;
    if (this.isActive()) return true;
    try {
      const nav = navigator as unknown as NavigatorWithWakeLock;
      const sentinel = await nav.wakeLock!.request('screen');
      this.sentinel = sentinel;
      this.active = true;
      sentinel.addEventListener?.('release', () => {
        this.active = false;
        if (this.sentinel === sentinel) {
          this.sentinel = null;
        }
      });
      return true;
    } catch {
      this.active = false;
      this.sentinel = null;
      return false;
    }
  }

  public async release(): Promise<void> {
    const current = this.sentinel;
    this.sentinel = null;
    this.active = false;
    if (current && !current.released) {
      try {
        await current.release();
      } catch {
        // Ignore release errors when document is already hidden/unloaded.
      }
    }
  }
}

export const wakeLockService = new WakeLockService();
