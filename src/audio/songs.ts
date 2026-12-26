import { chordAt, parseSeq, type SeqEvent } from './notation';

/**
 * Sylvian joululaulu (Karl Collan / Zacharias Topelius).
 * Nuottidata on sama kuin edellisen version Strudel-toteutuksessa (tummaSylvia.js / sylviaBattle.js):
 * tahti = 6 yksikköä.
 */
export const SYLVIA_MELODY = `
    ~@5.5 b3@0.5
    b3@1.5 e4@1 f#4@0.5 g4@1.5 f#4@1 e4@0.5
    f#4@1.5 g4@1 f#4@0.5 e4@1.5 d4@1 c4@0.5
    b3@1.5 b3@1 b3@0.5 a3@1.5 g3@1 a3@0.5
    b3@3 b3@1.5 ~@1 b3@0.5
    b3@1.5 c4@1 b3@0.5 g4@1.5 f#4@1 g4@0.5
    a4@1.5 g4@1 a4@0.5 b4@1.5 b4@0.5 ~@0.5 b4@0.5
    b4@1.5 e4@1 g4@0.5 f#4@1.5 e4@1 f#4@0.5
    g4@3 g4@0.5 ~@2 b4@0.5
    b4@1.5 f#4@1 b4@0.5 g4@1.5 f#4@1 g4@0.5
    a4@1.5 e4@1 a4@0.5 f#4@1.5 ~@1 f#4@0.5
    g4@1.5 d4@1 g4@0.5 e4@1.5 e4@1 e4@0.5
    e4@1.5 d#4@1 e4@0.5 f#4@1.5 f#4@0.5 ~@0.5 b3@0.5
    b3@1.5 c4@1 b3@0.5 g4@1.5 f#4@1 e4@0.5
    f#4@1.5 c#4@1 d#4@0.5 e4@1.5 e4@0.5 ~@0.5 c4@0.5
    f#4@1.5 e4@1 f#4@0.5 g4@1.5 f#4@1 e4@0.5
    b4@1.5 f#4@1 g4@0.5 e4@3
`;

// Soinnut: Em, B7, D7, G, Am, Bsus, Gsus, A, C, C+, C6, C7, A#o
export const SYLVIA_CHORDS = `
    [e2,g2,b2]@6
    [e2,g2,b2]@6
    [b2,d#3,f#3]@3 [e2,g2,b2]@1.5 [d2,f#2,a2]@1.5
    [g2,b2,d3]@3 [a2,c3,e3]@3
    [b2,e3,f#3]@2.5 [b2,d#3,f#3]@3.5
    [b2,d#3,f#3]@3 [e2,g2,b2]@3
    [d2,f#2,a2]@3 [g2,b2,d3]@3
    [a2,c3,e3]@3 [d2,f#2,a2]@3
    [g2,c3,d3]@3 [g2,b2,d3]@3
    [b2,d#3,f#3]@3 [e2,g2,b2]@3
    [a2,c#3,e3]@3 [d2,f#2,a2]@3
    [g2,b2,d3]@3 [c3,e3,g3]@1.5 [c3,e3,g#3]@1.5
    [c3,e3,a3]@1.5 [c3,e3,bb3]@1.5 [b2,d#3,f#3]@3
    ~@3 [e2,g2,b2]@3
    [b2,d#3,f#3]@3 [e2,g2,b2]@3
    [a2,c3,e3]@3 [a#2,c#3,e3]@3
    [e2,g2,b2]@1.5 [b2,d#3,f#3]@1.5 [e2,g2,b2]@3
`;

/**
 * Kulkuset (James Lord Pierpont, 1857) – kertosäe g-mollissa pomotaisteluun. Yksikkö = neljäsosa.
 */
export const KULKUSET_MELODY = `
    bb4 bb4 bb4@2   bb4 bb4 bb4@2   bb4 d5 g4@1.5 a4@0.5   bb4@4
    c5 c5 c5@1.5 c5@0.5   c5 bb4 bb4 bb4@0.5 bb4@0.5   bb4 a4 a4 bb4   a4@2 d5@2
    bb4 bb4 bb4@2   bb4 bb4 bb4@2   bb4 d5 g4@1.5 a4@0.5   bb4@4
    c5 c5 c5 c5   c5 bb4 bb4 bb4@0.5 bb4@0.5   d5 d5 c5 a4   g4@4
`;

export const KULKUSET_CHORDS = `
    [g2,bb2,d3]@8 [g2,bb2,d3]@4 [g2,bb2,d3]@4
    [c3,eb3,g3]@4 [g2,bb2,d3]@4 [a2,c3,eb3]@4 [d3,f#3,a3]@4
    [g2,bb2,d3]@8 [g2,bb2,d3]@4 [g2,bb2,d3]@4
    [c3,eb3,g3]@4 [g2,bb2,d3]@4 [d3,f#3,a3]@4 [g2,bb2,d3]@4
`;

/** Lyhyt alkuperäinen voittofanfaari ja häviöjingle */
export const FANFARE = `e4@0.5 g#4@0.5 b4@0.5 e5@1.5 c#5@0.5 e5@0.5 [e4,g#4,b4,e5]@4`;
export const DEFEAT = `g3@1 f#3@1 f3@1 e3@4`;

export interface NoteEv {
  /** iskuina */
  beat: number;
  dur: number;
  midi: number;
  inst: string;
  vel: number;
  /** soitetaan vain kun intensiteetti >= layer */
  layer?: number;
}

export interface Song {
  id: string;
  title: string;
  bpm: number;
  loopBeats: number;
  events: NoteEv[];
  loop: boolean;
}

const mel = parseSeq(SYLVIA_MELODY);
const chords = parseSeq(SYLVIA_CHORDS);

function push(out: NoteEv[], seq: SeqEvent[], unit: number, inst: string, vel: number, transpose = 0, layer?: number, durMul = 1): void {
  for (const e of seq) for (const n of e.notes) out.push({ beat: e.at * unit, dur: e.dur * unit * durMul, midi: n + transpose, inst, vel, layer });
}

/** Valikko: soittorasia + jouset, rauhallinen kuten alkuperäinen tummaSylvia */
function sylviaMenu(): Song {
  const unit = 1;
  const ev: NoteEv[] = [];
  push(ev, mel.events, unit, 'bell', 1, 12);
  push(ev, mel.events, unit, 'bell', 0.35, 24);
  push(ev, chords.events, unit, 'strings', 1, 12);
  // basso: soinnun pohjasävel joka tahdin alussa ja puolivälissä
  for (let u = 0; u < chords.length; u += 3) {
    const c = chordAt(chords.events, u);
    if (c.length) ev.push({ beat: u * unit, dur: 2.6 * unit, midi: c[0] - 12, inst: 'strings', vel: 1.1 });
  }
  // kulkuset hiljaa tahdin iskuilla
  for (let u = 6; u < mel.length; u += 1.5) ev.push({ beat: u * unit, dur: 0.1, midi: 0, inst: 'sleigh', vel: u % 3 === 0 ? 0.22 : 0.12 });
  return { id: 'sylvia', title: 'Sylvian joululaulu', bpm: 104, loopBeats: mel.length * unit, events: ev, loop: true };
}

/** Taistelu: Sylvia-trance 140 BPM. 6 yksikköä = 4 iskua (kolmimuunteinen svengi). */
function sylviaBattle(): Song {
  const unit = 4 / 6;
  const beats = mel.length * unit; // 68
  const ev: NoteEv[] = [];
  for (let b = 0; b < beats; b++) {
    ev.push({ beat: b, dur: 0.3, midi: 0, inst: 'kick', vel: 1 });
    ev.push({ beat: b + 0.5, dur: 0.25, midi: 0, inst: 'hat', vel: 0.8 });
    ev.push({ beat: b + 0.25, dur: 0.05, midi: 0, inst: 'hat', vel: 0.25 });
    ev.push({ beat: b + 0.75, dur: 0.05, midi: 0, inst: 'hat', vel: 0.3 });
    if (b % 2 === 1) ev.push({ beat: b, dur: 0.2, midi: 0, inst: 'clap', vel: 0.8 });
    // rullaava basso
    const c = chordAt(chords.events, b / unit);
    const root = c[0] !== undefined ? ((c[0] % 12) + 36) : 40;
    for (const off of [0.25, 0.5, 0.75]) ev.push({ beat: b + off, dur: 0.22, midi: root, inst: 'bass', vel: off === 0.5 ? 1 : 0.75 });
    // arpeggio 16-osin
    const tones = c.length ? c : [52, 55, 59];
    for (let s = 0; s < 4; s++) {
      const n = tones[(b * 4 + s) % tones.length] + 12 + (s === 3 ? 12 : 0);
      ev.push({ beat: b + s * 0.25, dur: 0.2, midi: n, inst: 'pluck', vel: 0.8, layer: 0 });
    }
    if (b % 16 === 0) ev.push({ beat: b, dur: 1, midi: 0, inst: 'crash', vel: 0.6 });
  }
  push(ev, chords.events, unit, 'pad', 1, 12);
  push(ev, mel.events, unit, 'supersaw', 1, 12);
  push(ev, mel.events, unit, 'square', 0.7, 24, 1);
  return { id: 'battle', title: 'Sylvia Battle', bpm: 140, loopBeats: beats, events: ev, loop: true };
}

/** Uunin areena: Sylvia-humppa */
function sylviaHumppa(): Song {
  const unit = 4 / 6;
  const beats = mel.length * unit;
  const ev: NoteEv[] = [];
  for (let b = 0; b < beats; b++) {
    const c = chordAt(chords.events, b / unit);
    const tones = c.length ? c : [40, 43, 47];
    const root = (tones[0] % 12) + 36;
    if (b % 2 === 0) {
      ev.push({ beat: b, dur: 0.5, midi: (b % 4 === 0 ? root : root + 7) - (b % 4 === 0 ? 0 : 12), inst: 'tuba', vel: 1 });
      ev.push({ beat: b, dur: 0.2, midi: 0, inst: 'kick', vel: 0.55 });
    } else {
      for (const n of tones) ev.push({ beat: b, dur: 0.3, midi: n + 12, inst: 'accordion', vel: 0.55 });
      ev.push({ beat: b, dur: 0.2, midi: 0, inst: 'snare', vel: 0.35 });
    }
    ev.push({ beat: b + 0.5, dur: 0.05, midi: 0, inst: 'hat', vel: 0.3 });
    ev.push({ beat: b + 0.5, dur: 0.1, midi: 0, inst: 'sleigh', vel: 0.15, layer: 1 });
  }
  push(ev, mel.events, unit, 'accordion', 1.2, 12, undefined, 0.9);
  push(ev, mel.events, unit, 'square', 0.45, 24, 1, 0.8);
  return { id: 'humppa', title: 'Sylvia-humppa', bpm: 176, loopBeats: beats, events: ev, loop: true };
}

/** Pomotaistelu: Kulkuset g-mollissa, metallina */
function kulkusetMetal(): Song {
  const m = parseSeq(KULKUSET_MELODY);
  const ch = parseSeq(KULKUSET_CHORDS);
  const intro = 8;
  const beats = intro + m.length;
  const ev: NoteEv[] = [];
  for (let b = 0; b < beats; b++) {
    const local = b - intro;
    const c = local < 0 ? [43, 46, 50] : chordAt(ch.events, local);
    const root = (c[0] % 12) + 36;
    for (const off of [0, 0.25, 0.5, 0.75]) ev.push({ beat: b + off, dur: 0.1, midi: 0, inst: 'kick', vel: off === 0 ? 0.9 : 0.55 });
    if (b % 2 === 1) ev.push({ beat: b, dur: 0.2, midi: 0, inst: 'snare', vel: 1 });
    ev.push({ beat: b, dur: 0.1, midi: 0, inst: 'hat', vel: 0.4 });
    ev.push({ beat: b + 0.5, dur: 0.1, midi: 0, inst: 'hat', vel: 0.35 });
    // vaimennettu chug 8-osin, aksentti tahdin alussa
    for (const off of [0, 0.5]) {
      const accent = off === 0 && b % 4 === 0;
      ev.push({ beat: b + off, dur: accent ? 0.9 : 0.16, midi: root, inst: 'guitar', vel: accent ? 1.1 : 0.85 });
    }
    ev.push({ beat: b, dur: 0.45, midi: root - 12, inst: 'bass', vel: 0.9 });
    ev.push({ beat: b + 0.5, dur: 0.45, midi: root - 12, inst: 'bass', vel: 0.8 });
    ev.push({ beat: b + 0.5, dur: 0.1, midi: 0, inst: 'sleigh', vel: 0.35 });
    if (b % 16 === 0 || b === intro) ev.push({ beat: b, dur: 1, midi: 0, inst: 'crash', vel: 0.8 });
  }
  for (const e of m.events) for (const n of e.notes) {
    ev.push({ beat: intro + e.at, dur: e.dur, midi: n, inst: 'square', vel: 1.2 });
    ev.push({ beat: intro + e.at, dur: e.dur, midi: n - 12, inst: 'supersaw', vel: 0.8 });
    ev.push({ beat: intro + e.at, dur: e.dur, midi: n + 12, inst: 'bell', vel: 0.5, layer: 1 });
  }
  return { id: 'boss', title: 'Kulkuset (g-molli)', bpm: 172, loopBeats: beats, events: ev, loop: true };
}

function jingle(id: string, src: string, inst: string, bpm: number, transpose = 0): Song {
  const p = parseSeq(src);
  const ev: NoteEv[] = [];
  push(ev, p.events, 1, inst, 1.1, transpose);
  if (id === 'fanfare') {
    push(ev, p.events, 1, 'bell', 0.6, 12);
    ev.push({ beat: 1.5, dur: 1, midi: 0, inst: 'crash', vel: 0.5 });
    for (let b = 0; b < 4; b += 0.5) ev.push({ beat: b, dur: 0.1, midi: 0, inst: 'sleigh', vel: 0.3 });
  }
  return { id, title: id, bpm, loopBeats: p.length + 2, events: ev, loop: false };
}

export const SONGS: Record<string, Song> = {
  sylvia: sylviaMenu(),
  battle: sylviaBattle(),
  humppa: sylviaHumppa(),
  boss: kulkusetMetal(),
  fanfare: jingle('fanfare', FANFARE, 'brass', 132),
  defeat: jingle('defeat', DEFEAT, 'brass', 80, -12),
};
