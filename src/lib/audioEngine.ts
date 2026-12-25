export const EQ_FREQUENCIES = [
  32, 64, 125, 250, 500, 1000, 2000, 4000, 8000, 16000,
] as const;

export const EQ_PRESETS: Record<string, number[]> = {
  flat: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  bassBoost: [6, 5, 4, 2, 0, 0, 0, 0, 1, 2],
  vocal: [-2, -1, 0, 2, 4, 4, 3, 1, 0, -1],
  acoustic: [3, 2, 1, 1, 2, 2, 3, 3, 2, 1],
  electronic: [5, 4, 1, 0, -1, 2, 1, 2, 4, 5],
  classical: [4, 3, 2, 1, 0, 0, 0, 2, 3, 4],
};

class AudioEngine {
  private audio: HTMLAudioElement;
  private ctx: AudioContext | null = null;
  private sourceNode: MediaElementAudioSourceNode | null = null;
  private filters: BiquadFilterNode[] = [];
  private analyser: AnalyserNode | null = null;
  private eqEnabled = false;
  private eqGains: number[] = Array(EQ_FREQUENCIES.length).fill(0);

  constructor() {
    this.audio = new Audio();
    this.audio.preload = "metadata";
    this.audio.crossOrigin = "anonymous";
  }

  get element(): HTMLAudioElement {
    return this.audio;
  }

  private ensureAudioGraph() {
    if (this.ctx) {
      if (this.ctx.state === "suspended") {
        void this.ctx.resume();
      }
      return;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;

    try {
      const ctx = new AudioCtx();
      const source = ctx.createMediaElementSource(this.audio);
      const filters = EQ_FREQUENCIES.map((freq, idx) => {
        const filter = ctx.createBiquadFilter();
        filter.type =
          idx === 0
            ? "lowshelf"
            : idx === EQ_FREQUENCIES.length - 1
              ? "highshelf"
              : "peaking";
        filter.frequency.value = freq;
        filter.Q.value = 1.4;
        filter.gain.value = this.eqEnabled ? (this.eqGains[idx] ?? 0) : 0;
        return filter;
      });

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 128;
      analyser.smoothingTimeConstant = 0.82;

      let prev: AudioNode = source;
      for (const f of filters) {
        prev.connect(f);
        prev = f;
      }
      prev.connect(analyser);
      analyser.connect(ctx.destination);

      this.ctx = ctx;
      this.sourceNode = source;
      this.filters = filters;
      this.analyser = analyser;
    } catch {
      // Fallback gracefully to direct HTMLAudioElement playback
    }
  }

  async loadAndPlay(src: string): Promise<void> {
    this.ensureAudioGraph();
    if (this.audio.src !== src) {
      this.audio.src = src;
    }
    await this.audio.play();
  }

  async play(): Promise<void> {
    this.ensureAudioGraph();
    await this.audio.play();
  }

  pause(): void {
    this.audio.pause();
  }

  seek(seconds: number): void {
    if (!Number.isFinite(seconds)) return;
    const clamped = Math.max(0, Math.min(seconds, this.audio.duration || seconds));
    this.audio.currentTime = clamped;
  }

  setVolume(volume: number, muted: boolean): void {
    this.audio.volume = Math.max(0, Math.min(1, volume));
    this.audio.muted = muted;
  }

  applyEq(enabled: boolean, gains: number[]): void {
    this.eqEnabled = enabled;
    this.eqGains = gains.slice(0, EQ_FREQUENCIES.length);
    for (let i = 0; i < this.filters.length; i++) {
      const f = this.filters[i];
      if (f) {
        f.gain.value = enabled ? (this.eqGains[i] ?? 0) : 0;
      }
    }
  }

  getFrequencyData(target: Uint8Array<ArrayBuffer>): boolean {
    if (!this.analyser) return false;
    this.analyser.getByteFrequencyData(target);
    return true;
  }

  get hasSource(): boolean {
    return Boolean(this.sourceNode);
  }
}

export const audioEngine = new AudioEngine();
