import { computePitchJitter, peakNormalizeBuffer, speedToThrusterGain } from '../audioMath';

/**
 * Native Web Audio API synthesizer (zero external audio files).
 * Uses AudioBufferSourceNode, peak normalization, GainNode, and DynamicsCompressorNode.
 */
export class MechAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private thrusterSource: AudioBufferSourceNode | null = null;
  private thrusterGain: GainNode | null = null;
  private buffers: {
    pulse?: AudioBuffer;
    rail?: AudioBuffer;
    footstep?: AudioBuffer;
    hit?: AudioBuffer;
    thrusterLoop?: AudioBuffer;
    uiTick?: AudioBuffer;
  } = {};
  private muted = false;

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.compressor = this.ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -14;
    this.compressor.knee.value = 18;
    this.compressor.ratio.value = 6;
    this.compressor.attack.value = 0.004;
    this.compressor.release.value = 0.14;

    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : 0.72;

    this.compressor.connect(this.masterGain);
    this.masterGain.connect(this.ctx.destination);

    this.synthesizeBuffers();
    this.startThrusterLoop();
  }

  private createNormalizedBuffer(durationSec: number, fill: (i: number, t: number, sr: number) => number, peak = 0.85): AudioBuffer {
    const ctx = this.ctx!;
    const sr = ctx.sampleRate;
    const len = Math.max(1, Math.floor(durationSec * sr));
    const buffer = ctx.createBuffer(1, len, sr);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = fill(i, i / sr, sr);
    }
    peakNormalizeBuffer(data, peak);
    return buffer;
  }

  private synthesizeBuffers() {
    if (!this.ctx) return;
    // Heavy mech servo + footstep impact thud
    this.buffers.footstep = this.createNormalizedBuffer(0.24, (_i, t) => {
      const env = Math.exp(-t * 16);
      const sub = Math.sin(2 * Math.PI * (78 - t * 140) * t);
      const clank = (Math.random() * 2 - 1) * Math.exp(-t * 36) * 0.35;
      return (sub * 0.8 + clank) * env;
    }, 0.78);

    // Rapid kinetic pulse rifle shot
    this.buffers.pulse = this.createNormalizedBuffer(0.14, (_i, t) => {
      const env = Math.exp(-t * 28);
      const tone = Math.sin(2 * Math.PI * (340 - t * 1400) * t);
      const snap = (Math.random() * 2 - 1) * Math.exp(-t * 48) * 0.55;
      return (tone * 0.75 + snap) * env;
    }, 0.82);

    // Heavy rail lance discharge
    this.buffers.rail = this.createNormalizedBuffer(0.42, (_i, t) => {
      const env = Math.exp(-t * 7.5);
      const crack = (Math.random() * 2 - 1) * Math.exp(-t * 32) * 0.75;
      const body = Math.sin(2 * Math.PI * (210 * Math.exp(-t * 5.2)) * t) * 0.9;
      const ring = Math.sin(2 * Math.PI * 1120 * t) * Math.exp(-t * 14) * 0.25;
      return (body + crack + ring) * env;
    }, 0.92);

    // Metallic target armor hit clang
    this.buffers.hit = this.createNormalizedBuffer(0.2, (_i, t) => {
      const env = Math.exp(-t * 20);
      const pingA = Math.sin(2 * Math.PI * 640 * t);
      const pingB = Math.sin(2 * Math.PI * 985 * t) * 0.6;
      const grit = (Math.random() * 2 - 1) * Math.exp(-t * 40) * 0.4;
      return (pingA + pingB + grit) * env;
    }, 0.8);

    // Seamless low-pass turbine hum / thruster air roar
    this.buffers.thrusterLoop = this.createNormalizedBuffer(1.2, (i, t) => {
      const base = Math.sin(2 * Math.PI * 64 * t) * 0.42 + Math.sin(2 * Math.PI * 128 * t) * 0.18;
      // Soft pseudo-filtered noise
      const n = Math.sin(i * 0.37) * Math.cos(i * 0.11) * 0.35 + (Math.random() * 2 - 1) * 0.22;
      return base + n;
    }, 0.65);

    // Tactile wheel tick
    this.buffers.uiTick = this.createNormalizedBuffer(0.045, (_i, t) => {
      return Math.sin(2 * Math.PI * 1180 * t) * Math.exp(-t * 95);
    }, 0.48);
  }

  private startThrusterLoop() {
    if (!this.ctx || !this.compressor || !this.buffers.thrusterLoop) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.buffers.thrusterLoop;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 320;

    const gain = this.ctx.createGain();
    gain.gain.value = 0;

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.compressor);
    src.start();

    this.thrusterSource = src;
    this.thrusterGain = gain;
  }

  private playOneShot(buffer: AudioBuffer | undefined, volume: number, jitter = 0.08) {
    if (!this.ctx || !this.compressor || !buffer || this.muted) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = computePitchJitter(Math.random(), jitter);

    const g = this.ctx.createGain();
    g.gain.value = volume;

    src.connect(g);
    g.connect(this.compressor);
    src.start();
  }

  updateThruster(speedMs: number, boosting: boolean) {
    if (!this.ctx || !this.thrusterGain) return;
    const target = this.muted ? 0 : speedToThrusterGain(speedMs, boosting);
    this.thrusterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.06);
  }

  playFootstep() {
    this.playOneShot(this.buffers.footstep, 0.32, 0.09);
  }

  playShot(kind: 'pulse-rifle' | 'rail-lance') {
    if (kind === 'rail-lance') {
      this.playOneShot(this.buffers.rail, 0.56, 0.04);
    } else {
      this.playOneShot(this.buffers.pulse, 0.34, 0.07);
    }
  }

  playHit() {
    this.playOneShot(this.buffers.hit, 0.42, 0.1);
  }

  playUiTick() {
    this.playOneShot(this.buffers.uiTick, 0.28, 0.04);
  }

  setMuted(next: boolean) {
    this.muted = next;
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(next ? 0 : 0.72, this.ctx.currentTime, 0.03);
    }
    if (next && this.ctx && this.thrusterGain) {
      this.thrusterGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.02);
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  dispose() {
    try {
      this.thrusterSource?.stop();
    } catch {
      // ignore
    }
    void this.ctx?.close();
    this.ctx = null;
  }
}
