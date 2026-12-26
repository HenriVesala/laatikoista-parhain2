/** Web Audio -moottori: väylät, kaiku ja syntetisoidut soittimet. */

export class AudioEngine {
  ctx: AudioContext | null = null;
  master!: GainNode;
  musicBus!: GainNode;
  sfxBus!: GainNode;
  reverbSend!: GainNode;
  delaySend!: GainNode;
  noise!: AudioBuffer;
  private distCurve: Float32Array<ArrayBuffer> | null = null;
  musicVol = 0.7;
  sfxVol = 0.8;
  muted = false;
  private readyCbs: (() => void)[] = [];

  /** Luodaan ensimmäisen käyttäjän eleen jälkeen (selainten autoplay-säännöt). */
  ensure(): AudioContext | null {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return this.ctx;
    }
    try {
      const ctx = new AudioContext({ latencyHint: 'interactive' });
      this.ctx = ctx;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.knee.value = 8;
      comp.ratio.value = 4;
      comp.attack.value = 0.004;
      comp.release.value = 0.2;
      this.master = ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.9;
      this.master.connect(comp).connect(ctx.destination);
      this.musicBus = ctx.createGain();
      this.musicBus.gain.value = this.musicVol * 0.55;
      this.musicBus.connect(this.master);
      this.sfxBus = ctx.createGain();
      this.sfxBus.gain.value = this.sfxVol;
      this.sfxBus.connect(this.master);

      const conv = ctx.createConvolver();
      conv.buffer = this.makeImpulse(2.6, 2.8);
      this.reverbSend = ctx.createGain();
      this.reverbSend.gain.value = 0.5;
      this.reverbSend.connect(conv).connect(this.master);

      const delay = ctx.createDelay(1);
      delay.delayTime.value = 0.32;
      const fb = ctx.createGain();
      fb.gain.value = 0.32;
      const dlp = ctx.createBiquadFilter();
      dlp.type = 'lowpass';
      dlp.frequency.value = 2500;
      this.delaySend = ctx.createGain();
      this.delaySend.gain.value = 0.35;
      this.delaySend.connect(delay);
      delay.connect(dlp).connect(fb).connect(delay);
      dlp.connect(this.musicBus);

      this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      for (const cb of this.readyCbs) cb();
      this.readyCbs = [];
      return ctx;
    } catch {
      return null;
    }
  }

  onReady(cb: () => void): void {
    if (this.ctx) cb();
    else this.readyCbs.push(cb);
  }

  setVolumes(music: number, sfx: number): void {
    this.musicVol = music;
    this.sfxVol = sfx;
    if (!this.ctx) return;
    this.musicBus.gain.setTargetAtTime(music * 0.55, this.ctx.currentTime, 0.05);
    this.sfxBus.gain.setTargetAtTime(sfx, this.ctx.currentTime, 0.05);
  }

  setMuted(m: boolean): void {
    this.muted = m;
    if (this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 0.9, this.ctx.currentTime, 0.05);
  }

  private makeImpulse(seconds: number, decay: number): AudioBuffer {
    const ctx = this.ctx!;
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
    return buf;
  }

  distortion(): Float32Array<ArrayBuffer> {
    if (this.distCurve) return this.distCurve;
    const n = 1024;
    const c = new Float32Array(new ArrayBuffer(n * 4));
    const k = 60;
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / n - 1;
      c[i] = ((3 + k) * x * 20 * (Math.PI / 180)) / (Math.PI + k * Math.abs(x));
    }
    this.distCurve = c;
    return c;
  }

  noiseSource(t: number, dur: number): AudioBufferSourceNode {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.start(t, Math.random() * 1.5, dur + 0.05);
    return src;
  }
}

export const audio = new AudioEngine();

export const midiToFreq = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

/** Yhden nuotin soittimet. dest = kappaleen oma väylä. */
export type InstrumentFn = (a: AudioEngine, dest: AudioNode, t: number, midi: number, dur: number, vel: number) => void;

function env(g: GainNode, t: number, a: number, peak: number, d: number, s: number, end: number, r: number): void {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(peak, t + a);
  g.gain.setTargetAtTime(peak * s, t + a, d / 3);
  g.gain.setValueAtTime(peak * s, Math.max(t + a, end));
  g.gain.setTargetAtTime(0.0001, Math.max(t + a, end), r / 4);
}

function osc(a: AudioEngine, type: OscillatorType, f: number, t: number, stop: number, detune = 0): OscillatorNode {
  const o = a.ctx!.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  o.detune.value = detune;
  o.start(t);
  o.stop(stop);
  return o;
}

function send(a: AudioEngine, node: AudioNode, rev: number, dly = 0): void {
  if (rev > 0) {
    const g = a.ctx!.createGain();
    g.gain.value = rev;
    node.connect(g).connect(a.reverbSend);
  }
  if (dly > 0) {
    const g = a.ctx!.createGain();
    g.gain.value = dly;
    node.connect(g).connect(a.delaySend);
  }
}

export const INSTRUMENTS: Record<string, InstrumentFn> = {
  /** soittorasia / celesta */
  bell(a, dest, t, m, dur, vel) {
    const ctx = a.ctx!;
    const f = midiToFreq(m);
    const g = ctx.createGain();
    const len = Math.max(1.4, dur * 1.5);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.22 * vel, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    const o1 = osc(a, 'sine', f, t, t + len + 0.1);
    const o2 = osc(a, 'sine', f * 2.0, t, t + len + 0.1, 4);
    const o3 = osc(a, 'sine', f * 4.02, t, t + 0.4);
    const g2 = ctx.createGain();
    g2.gain.value = 0.35;
    const g3 = ctx.createGain();
    g3.gain.setValueAtTime(0.18, t);
    g3.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
    o1.connect(g);
    o2.connect(g2).connect(g);
    o3.connect(g3).connect(g);
    g.connect(dest);
    send(a, g, 0.6);
  },
  /** pehmeä jousimatto */
  strings(a, dest, t, m, dur, vel) {
    const ctx = a.ctx!;
    const f = midiToFreq(m);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1100;
    lp.Q.value = 0.4;
    const g = ctx.createGain();
    env(g, t, 0.35, 0.07 * vel, 0.4, 0.85, t + dur, 1.2);
    for (const det of [-9, 0, 8]) osc(a, 'sawtooth', f, t, t + dur + 1.6, det).connect(lp);
    lp.connect(g).connect(dest);
    send(a, g, 0.7);
  },
  /** syntikkamatto taisteluun */
  pad(a, dest, t, m, dur, vel) {
    const ctx = a.ctx!;
    const f = midiToFreq(m);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(400, t);
    lp.frequency.linearRampToValueAtTime(1400, t + dur * 0.6);
    const g = ctx.createGain();
    env(g, t, 0.25, 0.05 * vel, 0.3, 0.8, t + dur, 0.6);
    for (const det of [-14, 0, 12]) osc(a, 'sawtooth', f, t, t + dur + 1, det).connect(lp);
    lp.connect(g).connect(dest);
    send(a, g, 0.5);
  },
  /** supersaw-liidi */
  supersaw(a, dest, t, m, dur, vel) {
    const ctx = a.ctx!;
    const f = midiToFreq(m);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(3800, t);
    lp.frequency.exponentialRampToValueAtTime(1600, t + 0.25);
    const g = ctx.createGain();
    env(g, t, 0.01, 0.07 * vel, 0.2, 0.7, t + dur * 0.92, 0.18);
    for (const det of [-22, -9, 0, 10, 21]) osc(a, 'sawtooth', f, t, t + dur + 0.4, det).connect(lp);
    lp.connect(g).connect(dest);
    send(a, g, 0.3, 0.35);
  },
  /** kanttiaaltoliidi */
  square(a, dest, t, m, dur, vel) {
    const ctx = a.ctx!;
    const f = midiToFreq(m);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2600;
    const g = ctx.createGain();
    env(g, t, 0.008, 0.08 * vel, 0.12, 0.6, t + dur * 0.9, 0.12);
    const o = osc(a, 'square', f, t, t + dur + 0.3);
    const vib = osc(a, 'sine', 5.5, t, t + dur + 0.3);
    const vg = ctx.createGain();
    vg.gain.setValueAtTime(0, t);
    vg.gain.linearRampToValueAtTime(f * 0.006, t + 0.3);
    vib.connect(vg).connect(o.frequency);
    o.connect(lp).connect(g).connect(dest);
    send(a, g, 0.25, 0.4);
  },
  /** arpeggio-näppäily */
  pluck(a, dest, t, m, dur, vel) {
    const ctx = a.ctx!;
    const f = midiToFreq(m);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 6;
    lp.frequency.setValueAtTime(4200, t);
    lp.frequency.exponentialRampToValueAtTime(500, t + 0.16);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.06 * vel, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(0.18, dur));
    osc(a, 'sawtooth', f, t, t + dur + 0.25, -7).connect(lp);
    osc(a, 'sawtooth', f, t, t + dur + 0.25, 7).connect(lp);
    lp.connect(g).connect(dest);
    send(a, g, 0.15, 0.3);
  },
  bass(a, dest, t, m, dur, vel) {
    const ctx = a.ctx!;
    const f = midiToFreq(m);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 3;
    lp.frequency.setValueAtTime(900, t);
    lp.frequency.exponentialRampToValueAtTime(180, t + 0.12);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.22 * vel, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(0.1, dur * 0.95));
    osc(a, 'sawtooth', f, t, t + dur + 0.1).connect(lp);
    const sub = osc(a, 'sine', f, t, t + dur + 0.1);
    const sg = ctx.createGain();
    sg.gain.value = 0.9;
    sub.connect(sg).connect(g);
    lp.connect(g).connect(dest);
  },
  /** humpan tuuba */
  tuba(a, dest, t, m, dur, vel) {
    const ctx = a.ctx!;
    const f = midiToFreq(m);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(700, t);
    lp.frequency.exponentialRampToValueAtTime(250, t + 0.2);
    const g = ctx.createGain();
    env(g, t, 0.02, 0.28 * vel, 0.15, 0.4, t + dur * 0.7, 0.08);
    osc(a, 'triangle', f, t, t + dur + 0.2).connect(lp);
    osc(a, 'square', f, t, t + dur + 0.2).connect(lp);
    lp.connect(g).connect(dest);
  },
  /** haitari */
  accordion(a, dest, t, m, dur, vel) {
    const ctx = a.ctx!;
    const f = midiToFreq(m);
    const bp = ctx.createBiquadFilter();
    bp.type = 'lowpass';
    bp.frequency.value = 2400;
    bp.Q.value = 1.5;
    const g = ctx.createGain();
    env(g, t, 0.03, 0.05 * vel, 0.1, 0.85, t + dur * 0.9, 0.06);
    osc(a, 'sawtooth', f, t, t + dur + 0.2, -6).connect(bp);
    osc(a, 'square', f, t, t + dur + 0.2, 7).connect(bp);
    osc(a, 'sawtooth', f * 2, t, t + dur + 0.2, 3).connect(bp);
    bp.connect(g).connect(dest);
    send(a, g, 0.15);
  },
  /** särökitaran kvinttisointu */
  guitar(a, dest, t, m, dur, vel) {
    const ctx = a.ctx!;
    const f = midiToFreq(m);
    const shaper = ctx.createWaveShaper();
    shaper.curve = a.distortion();
    shaper.oversample = '2x';
    const pre = ctx.createGain();
    pre.gain.value = 3;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = dur < 0.2 ? 1400 : 3200;
    const g = ctx.createGain();
    env(g, t, 0.005, 0.06 * vel, 0.08, 0.8, t + dur * 0.92, 0.05);
    for (const [mul, det] of [[1, -6], [1.4983, 5], [2, 0]] as const) osc(a, 'sawtooth', f * mul, t, t + dur + 0.15, det).connect(pre);
    pre.connect(shaper).connect(lp).connect(g).connect(dest);
  },
  /** vaskifanfaari */
  brass(a, dest, t, m, dur, vel) {
    const ctx = a.ctx!;
    const f = midiToFreq(m);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(500, t);
    lp.frequency.linearRampToValueAtTime(3000, t + 0.08);
    lp.frequency.linearRampToValueAtTime(1800, t + 0.3);
    const g = ctx.createGain();
    env(g, t, 0.04, 0.1 * vel, 0.2, 0.8, t + dur, 0.25);
    osc(a, 'sawtooth', f, t, t + dur + 0.6, -5).connect(lp);
    osc(a, 'sawtooth', f, t, t + dur + 0.6, 6).connect(lp);
    lp.connect(g).connect(dest);
    send(a, g, 0.4);
  },
  // ── rummut (midi-arvo ohitetaan) ──
  kick(a, dest, t, _m, _d, vel) {
    const ctx = a.ctx!;
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(160, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.9 * vel, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.38);
    o.connect(g).connect(dest);
    o.start(t);
    o.stop(t + 0.4);
    const n = a.noiseSource(t, 0.02);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.25 * vel, t);
    ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.015);
    n.connect(ng).connect(dest);
  },
  snare(a, dest, t, _m, _d, vel) {
    const ctx = a.ctx!;
    const n = a.noiseSource(t, 0.25);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1800;
    bp.Q.value = 0.8;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.45 * vel, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    n.connect(bp).connect(g).connect(dest);
    const o = osc(a, 'triangle', 190, t, t + 0.12);
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.3 * vel, t);
    og.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
    o.connect(og).connect(dest);
    send(a, g, 0.25);
  },
  clap(a, dest, t, _m, _d, vel) {
    const ctx = a.ctx!;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1300;
    bp.Q.value = 1.2;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    for (let i = 0; i < 3; i++) {
      g.gain.setValueAtTime(0.5 * vel, t + i * 0.011);
      g.gain.exponentialRampToValueAtTime(0.05, t + i * 0.011 + 0.01);
    }
    g.gain.setValueAtTime(0.4 * vel, t + 0.033);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    a.noiseSource(t, 0.25).connect(bp).connect(g).connect(dest);
    send(a, g, 0.35);
  },
  hat(a, dest, t, _m, dur, vel) {
    const ctx = a.ctx!;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 7500;
    const g = ctx.createGain();
    const len = dur > 0.2 ? 0.22 : 0.045;
    g.gain.setValueAtTime(0.22 * vel, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    a.noiseSource(t, len).connect(hp).connect(g).connect(dest);
  },
  crash(a, dest, t, _m, _d, vel) {
    const ctx = a.ctx!;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 4000;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.25 * vel, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.6);
    a.noiseSource(t, 1.6).connect(hp).connect(g).connect(dest);
    send(a, g, 0.3);
  },
  /** kulkuset */
  sleigh(a, dest, t, _m, _d, vel) {
    const ctx = a.ctx!;
    const g = ctx.createGain();
    g.gain.value = 1;
    for (let i = 0; i < 4; i++) {
      const tt = t + i * 0.012 + Math.random() * 0.006;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 6000 + Math.random() * 4000;
      bp.Q.value = 12;
      const gg = ctx.createGain();
      gg.gain.setValueAtTime(0.5 * vel, tt);
      gg.gain.exponentialRampToValueAtTime(0.0001, tt + 0.09);
      a.noiseSource(tt, 0.1).connect(bp).connect(gg).connect(g);
    }
    g.connect(dest);
    send(a, g, 0.2);
  },
};
