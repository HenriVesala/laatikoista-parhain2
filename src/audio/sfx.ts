import { audio } from './engine';

/** Proseduraaliset ääniefektit */

function now(): number {
  return audio.ctx!.currentTime;
}

function ok(): boolean {
  return !!audio.ctx && !audio.muted;
}

function tone(type: OscillatorType, f0: number, f1: number, dur: number, vol: number, t = now(), dest: AudioNode = audio.sfxBus): void {
  const ctx = audio.ctx!;
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(dest);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function noise(dur: number, vol: number, type: BiquadFilterType, f0: number, f1: number, q = 1, t = now(), rev = 0): void {
  const ctx = audio.ctx!;
  const src = audio.noiseSource(t, dur);
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.Q.value = q;
  f.frequency.setValueAtTime(f0, t);
  f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(audio.sfxBus);
  if (rev > 0) {
    const s = ctx.createGain();
    s.gain.value = rev;
    g.connect(s).connect(audio.reverbSend);
  }
}

export const sfx = {
  swing(heavy: boolean) {
    if (!ok()) return;
    noise(heavy ? 0.22 : 0.12, heavy ? 0.35 : 0.22, 'bandpass', heavy ? 400 : 900, heavy ? 1600 : 3200, 2);
  },
  /** märkä laatikkoruoan läiskähdys */
  hit(heavy: boolean, pitch = 1) {
    if (!ok()) return;
    const t = now();
    tone('sine', 420 * pitch, 70, heavy ? 0.09 : 0.05, heavy ? 0.7 : 0.5, t);
    noise(heavy ? 0.32 : 0.2, heavy ? 0.7 : 0.45, 'lowpass', 3500, 250, 1, t);
    if (heavy) {
      tone('sine', 140, 38, 0.3, 0.9, t);
      noise(0.08, 0.4, 'highpass', 2500, 1200, 1, t + 0.01);
    }
    // pienet roiskeet
    for (let i = 0; i < (heavy ? 4 : 2); i++) tone('sine', 900 + Math.random() * 900, 300, 0.04, 0.12, t + 0.03 + Math.random() * 0.08);
  },
  /** keraaminen vuoka kilahtaa */
  block() {
    if (!ok()) return;
    const t = now();
    tone('sine', 1350, 1300, 0.25, 0.25, t);
    tone('sine', 2120, 2080, 0.18, 0.15, t);
    tone('triangle', 620, 560, 0.12, 0.25, t);
    noise(0.03, 0.35, 'highpass', 4000, 3000, 1, t);
  },
  guardBreak() {
    if (!ok()) return;
    const t = now();
    noise(0.5, 0.6, 'highpass', 3000, 1500, 0.7, t, 0.3);
    for (let i = 0; i < 7; i++) tone('sine', 2500 + Math.random() * 2500, 1800, 0.15, 0.12, t + i * 0.025);
    tone('sawtooth', 300, 60, 0.5, 0.25, t);
  },
  jump() {
    if (!ok()) return;
    tone('sine', 220, 620, 0.14, 0.18);
  },
  land(hard: boolean) {
    if (!ok()) return;
    tone('sine', hard ? 120 : 160, 40, hard ? 0.25 : 0.12, hard ? 0.6 : 0.3);
    noise(0.12, hard ? 0.3 : 0.12, 'lowpass', 900, 200);
  },
  stomp() {
    if (!ok()) return;
    tone('sine', 900, 200, 0.3, 0.15);
  },
  tired() {
    if (!ok()) return;
    tone('triangle', 300, 180, 0.25, 0.18);
  },
  special(kind: string) {
    if (!ok()) return;
    const t = now();
    // joulumieli-välähdys
    for (let i = 0; i < 6; i++) tone('sine', 880 * Math.pow(1.26, i), 880 * Math.pow(1.26, i), 0.25, 0.08, t + i * 0.04);
    switch (kind) {
      case 'quake':
        tone('sawtooth', 70, 30, 0.9, 0.4, t + 0.25);
        noise(1.0, 0.6, 'lowpass', 600, 60, 1, t + 0.3);
        break;
      case 'rush':
        noise(0.8, 0.4, 'bandpass', 300, 2000, 1.5, t + 0.15);
        break;
      case 'rockets':
        for (let i = 0; i < 3; i++) tone('square', 1200, 300, 0.12, 0.12, t + 0.13 + i * 0.166);
        break;
      case 'fireball':
        noise(0.9, 0.5, 'lowpass', 2500, 300, 1, t + 0.25, 0.3);
        tone('sawtooth', 110, 55, 0.7, 0.3, t + 0.25);
        break;
      case 'tornado':
        for (let i = 0; i < 8; i++) noise(0.14, 0.25, 'bandpass', 600 + (i % 2) * 900, 1800, 2, t + i * 0.13);
        break;
      case 'stain':
        noise(0.6, 0.4, 'lowpass', 600, 200, 1.5, t + 0.2);
        tone('sine', 180, 90, 0.5, 0.15, t + 0.2);
        break;
      case 'hook':
        noise(0.15, 0.4, 'bandpass', 1500, 400, 3, t + 0.12);
        break;
      case 'school':
        for (let i = 0; i < 6; i++) tone('sine', 900 + i * 60, 500, 0.08, 0.06, t + 0.16 + i * 0.116);
        break;
      case 'salt':
        noise(0.35, 0.35, 'highpass', 3000, 6000, 1, t + 0.12);
        break;
      case 'shakedown':
        noise(0.12, 0.4, 'bandpass', 900, 300, 2, t + 0.12);
        for (let i = 0; i < 5; i++) tone('square', 320 + (i % 2) * 90, 260, 0.06, 0.05, t + 0.16 + i * 0.08);
        for (let i = 0; i < 4; i++) tone('triangle', 2400 + i * 300, 2600, 0.12, 0.05, t + 0.5 + i * 0.06);
        break;
      case 'taunt':
        tone('sawtooth', 260, 180, 0.18, 0.12, t + 0.2);
        tone('sawtooth', 200, 120, 0.22, 0.12, t + 0.38);
        break;
      case 'swap':
        noise(0.18, 0.4, 'bandpass', 2500, 600, 2, t + 0.08);
        tone('square', 900, 1800, 0.08, 0.08, t + 0.08);
        break;
      case 'dash':
        for (let i = 0; i < 4; i++) noise(0.12, 0.35, 'bandpass', 1200, 4000, 2, t + 0.13 + i * 0.18);
        break;
      case 'leap':
        // vihellys alas
        tone('triangle', 1400, 300, 0.4, 0.16, t + 0.05);
        break;
      case 'slam':
        tone('sawtooth', 90, 40, 0.5, 0.35, t + 0.27);
        noise(0.5, 0.5, 'lowpass', 700, 80, 1, t + 0.27);
        break;
      case 'counter':
        tone('sine', 1320, 1320, 0.6, 0.15, t);
        tone('sine', 1760, 1760, 0.5, 0.1, t + 0.02);
        break;
      case 'ketchup':
        noise(0.25, 0.4, 'bandpass', 800, 300, 2, t + 0.15);
        break;
      case 'uppercut':
        noise(0.3, 0.4, 'bandpass', 400, 2500, 1.5, t + 0.08);
        break;
      case 'stew':
        for (let i = 0; i < 8; i++) tone('sine', 300 + Math.random() * 200, 500, 0.08, 0.06, t + 0.1 + i * 0.15);
        break;
      case 'jam':
        noise(0.3, 0.4, 'lowpass', 900, 200, 1, t + 0.2);
        break;
      case 'mash':
        // kauhan huitaisu ja märkä lennähdys
        noise(0.35, 0.35, 'bandpass', 500, 1500, 1.2, t + 0.2);
        tone('sine', 220, 120, 0.25, 0.2, t + 0.3);
        break;
      case 'cloud':
        // matala kupliva pöhähdys
        for (let i = 0; i < 5; i++) tone('sawtooth', 70 + i * 6, 50, 0.22, 0.12, t + 0.2 + i * 0.07);
        noise(0.9, 0.25, 'lowpass', 400, 150, 1, t + 0.25);
        break;
      case 'raisins':
        for (let i = 0; i < 9; i++) tone('sine', 2400, 600, 0.35, 0.05, t + 0.25 + i * 0.05);
        break;
    }
  },
  projectileDie(kind: string) {
    if (!ok()) return;
    if (kind === 'fireball') noise(0.5, 0.5, 'lowpass', 1800, 200, 1, now(), 0.3);
    else if (kind === 'raisin') tone('sine', 700 + Math.random() * 300, 200, 0.06, 0.1);
    else if (kind === 'carrot') tone('square', 500, 150, 0.08, 0.1);
    else if (kind === 'mash') {
      noise(0.25, 0.5, 'lowpass', 900, 200, 1, now());
      tone('sine', 160, 70, 0.2, 0.25);
    }
  },
  /** kaalipilven yskähdys */
  cough() {
    if (!ok()) return;
    noise(0.12, 0.18, 'bandpass', 900, 500, 3, now());
  },
  /** sose liimaa */
  splat() {
    if (!ok()) return;
    noise(0.3, 0.45, 'lowpass', 700, 150, 1, now());
    tone('sine', 300, 90, 0.3, 0.2);
  },
  ko() {
    if (!ok()) return;
    const t = now();
    tone('sine', 196, 190, 2.5, 0.4, t);
    tone('sine', 293, 288, 2.2, 0.25, t);
    tone('sine', 466, 460, 1.8, 0.12, t);
    noise(1.5, 0.3, 'bandpass', 500, 300, 0.6, t, 0.5);
  },
  /** munakellon pling */
  ding() {
    if (!ok()) return;
    const t = now();
    tone('sine', 2093, 2090, 1.4, 0.3, t);
    tone('sine', 4186, 4180, 0.8, 0.1, t);
  },
  tick() {
    if (!ok()) return;
    tone('square', 1800, 1800, 0.025, 0.06);
  },
  menuMove() {
    if (!ok()) return;
    tone('triangle', 900, 1100, 0.06, 0.12);
  },
  menuOk() {
    if (!ok()) return;
    const t = now();
    tone('sine', 1047, 1047, 0.4, 0.18, t);
    tone('sine', 1568, 1568, 0.5, 0.14, t + 0.07);
  },
  menuBack() {
    if (!ok()) return;
    tone('triangle', 500, 300, 0.12, 0.15);
  },
  bell() {
    if (!ok()) return;
    const t = now();
    for (const [f, d] of [[1318, 0], [1568, 0.08], [2093, 0.16]] as const) tone('sine', f, f, 1.2, 0.15, t + d);
  },
};

/** Kuuluttaja: selaimen puhesynteesi suomeksi, jos saatavilla */
let fiVoice: SpeechSynthesisVoice | null = null;
let announcerOn = true;

function pickVoice(): void {
  if (!('speechSynthesis' in window)) return;
  const vs = speechSynthesis.getVoices();
  fiVoice = vs.find((v) => v.lang.toLowerCase().startsWith('fi')) ?? null;
}
if ('speechSynthesis' in window) {
  pickVoice();
  speechSynthesis.addEventListener?.('voiceschanged', pickVoice);
}

export function setAnnouncer(on: boolean): void {
  announcerOn = on;
}

export function announcerAvailable(): boolean {
  return !!fiVoice;
}

export function announce(text: string): void {
  if (!announcerOn || !fiVoice || audio.muted || !audio.ctx) return;
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.voice = fiVoice;
    u.lang = fiVoice.lang;
    u.rate = 1.05;
    u.pitch = 0.55;
    u.volume = Math.min(1, audio.sfxVol + 0.1);
    speechSynthesis.speak(u);
  } catch {
    /* ei puhetta */
  }
}
