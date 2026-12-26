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

function isRemoteHttpStream(url: string): boolean {
  if (!url.startsWith("http://") && !url.startsWith("https://")) return false;
  if (
    url.startsWith("http://asset.localhost") ||
    url.startsWith("https://asset.localhost")
  ) {
    return false;
  }
  return true;
}

class AudioEngine {
  private localAudio: HTMLAudioElement;
  private remoteAudio: HTMLAudioElement;
  private activeMode: "local" | "remote" = "local";
  private ctx: AudioContext | null = null;
  private sourceNode: MediaElementAudioSourceNode | null = null;
  private filters: BiquadFilterNode[] = [];
  private analyser: AnalyserNode | null = null;
  private eqEnabled = false;
  private eqGains: number[] = Array(EQ_FREQUENCIES.length).fill(0);

  constructor() {
    this.localAudio = new Audio();
    this.localAudio.preload = "metadata";
    this.localAudio.crossOrigin = "anonymous";

    // Remote streams avoid forced CORS anonymous so 3rd-party CDNs & radio streams play reliably
    this.remoteAudio = new Audio();
    this.remoteAudio.preload = "auto";
  }

  get activeElement(): HTMLAudioElement {
    return this.activeMode === "remote" ? this.remoteAudio : this.localAudio;
  }

  get allElements(): [HTMLAudioElement, HTMLAudioElement] {
    return [this.localAudio, this.remoteAudio];
  }

  isActiveElement(el: HTMLAudioElement): boolean {
    return el === this.activeElement;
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
      const source = ctx.createMediaElementSource(this.localAudio);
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
    const remote = isRemoteHttpStream(src);
    if (remote) {
      this.localAudio.pause();
      this.activeMode = "remote";
      if (this.remoteAudio.src !== src) {
        this.remoteAudio.src = src;
      }
      await this.remoteAudio.play();
    } else {
      this.remoteAudio.pause();
      this.activeMode = "local";
      this.ensureAudioGraph();
      if (this.localAudio.src !== src) {
        this.localAudio.src = src;
      }
      await this.localAudio.play();
    }
  }

  async play(): Promise<void> {
    if (this.activeMode === "local") {
      this.ensureAudioGraph();
    }
    await this.activeElement.play();
  }

  pause(): void {
    this.localAudio.pause();
    this.remoteAudio.pause();
  }

  seek(seconds: number): void {
    if (!Number.isFinite(seconds)) return;
    const el = this.activeElement;
    const dur = Number.isFinite(el.duration) ? el.duration : seconds;
    const clamped = Math.max(0, Math.min(seconds, dur));
    el.currentTime = clamped;
  }

  setVolume(volume: number, muted: boolean): void {
    const clamped = Math.max(0, Math.min(1, volume));
    this.localAudio.volume = clamped;
    this.localAudio.muted = muted;
    this.remoteAudio.volume = clamped;
    this.remoteAudio.muted = muted;
  }

  setPlaybackRate(rate: number): void {
    const clamped = Math.max(0.5, Math.min(2.0, rate));
    this.localAudio.playbackRate = clamped;
    this.remoteAudio.playbackRate = clamped;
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
    if (this.activeMode !== "local" || !this.analyser) return false;
    this.analyser.getByteFrequencyData(target);
    return true;
  }

  get hasSource(): boolean {
    return Boolean(this.sourceNode);
  }
}

export const audioEngine = new AudioEngine();
