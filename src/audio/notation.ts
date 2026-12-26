/**
 * Pieni Strudel-tyylinen minikielen jäsennin: "b3@1.5 e4 ~@0.5 [e2,g2,b2]@6".
 * Sävelmerkintä c4 = MIDI 60, # ylennys, b alennus (bb3 = b-alennettu 3).
 */

export interface SeqEvent {
  /** alkukohta yksiköissä */
  at: number;
  /** kesto yksiköissä */
  dur: number;
  notes: number[];
}

const SEMIS: Record<string, number> = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };

export function noteToMidi(n: string): number {
  const m = /^([a-g])(#|s|b)?(-?\d)$/.exec(n.trim().toLowerCase());
  if (!m) throw new Error(`tuntematon sävel: ${n}`);
  const acc = m[2] === '#' || m[2] === 's' ? 1 : m[2] === 'b' ? -1 : 0;
  return 12 * (Number(m[3]) + 1) + SEMIS[m[1]] + acc;
}

export function parseSeq(src: string): { events: SeqEvent[]; length: number } {
  const tokens = src.replace(/\/\/.*$/gm, '').split(/\s+/).filter(Boolean);
  const events: SeqEvent[] = [];
  let at = 0;
  for (const tok of tokens) {
    const [body, w] = tok.split('@');
    const dur = w === undefined || w === '' ? 1 : Number(w);
    if (body && body !== '~') {
      const notes = body.startsWith('[') ? body.slice(1, -1).split(',').map(noteToMidi) : [noteToMidi(body)];
      events.push({ at, dur, notes });
    }
    at += dur;
  }
  return { events, length: at };
}

/** palauttaa yksikössä `at` soivan soinnun (tai edellisen) */
export function chordAt(chords: SeqEvent[], at: number): number[] {
  let cur = chords[0]?.notes ?? [];
  for (const c of chords) {
    if (c.at <= at + 1e-6) cur = c.notes;
    else break;
  }
  return cur;
}
