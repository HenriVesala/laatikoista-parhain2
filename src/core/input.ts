/** Näppäimistö + peliohjaimet. Pelilogiikka lukee InputFrame-olioita kerran per 60 Hz -askel. */

export interface InputFrame {
  left: boolean;
  right: boolean;
  up: boolean;
  block: boolean;
  jumpP: boolean;
  lightP: boolean;
  heavyP: boolean;
  specialP: boolean;
}

export const emptyInput = (): InputFrame => ({
  left: false, right: false, up: false, block: false, jumpP: false, lightP: false, heavyP: false, specialP: false,
});

interface Binding {
  left: string[];
  right: string[];
  up: string[];
  block: string[];
  light: string[];
  heavy: string[];
  special: string[];
}

/** Yksinpelissä kumpikin kaavio ohjaa pelaajaa. Kaksinpelissä P1 = WASD, P2 = nuolet. */
export const BINDINGS: Record<'p1' | 'p2' | 'solo', Binding> = {
  p1: { left: ['KeyA'], right: ['KeyD'], up: ['KeyW'], block: ['KeyS'], light: ['KeyF'], heavy: ['KeyG'], special: ['KeyH'] },
  p2: {
    left: ['ArrowLeft'], right: ['ArrowRight'], up: ['ArrowUp'], block: ['ArrowDown'],
    light: ['Comma', 'KeyK', 'Numpad1'], heavy: ['Period', 'KeyL', 'Numpad2'], special: ['Slash', 'Semicolon', 'Numpad3'],
  },
  solo: {
    left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'], up: ['KeyW', 'ArrowUp'], block: ['KeyS', 'ArrowDown', 'Space'],
    light: ['KeyF', 'KeyZ', 'KeyJ'], heavy: ['KeyG', 'KeyX', 'KeyK'], special: ['KeyH', 'KeyC', 'KeyL'],
  },
};

const held = new Set<string>();
const pressedQueue = new Set<string>();
const listeners: ((code: string, e: KeyboardEvent) => void)[] = [];

window.addEventListener('keydown', (e) => {
  if (e.repeat) {
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    return;
  }
  held.add(e.code);
  pressedQueue.add(e.code);
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Slash'].includes(e.code)) e.preventDefault();
  for (const l of listeners) l(e.code, e);
});
window.addEventListener('keyup', (e) => held.delete(e.code));
window.addEventListener('blur', () => held.clear());

export function onKey(fn: (code: string, e: KeyboardEvent) => void): () => void {
  listeners.push(fn);
  return () => {
    const i = listeners.indexOf(fn);
    if (i >= 0) listeners.splice(i, 1);
  };
}

// ── Peliohjaimet ──
interface PadState { buttons: boolean[]; axes: number[] }
const padPrev: PadState[] = [];
const padNow: PadState[] = [];

export function pollPads(): void {
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  for (let i = 0; i < 2; i++) {
    padPrev[i] = padNow[i] ?? { buttons: [], axes: [] };
    const p = pads[i];
    padNow[i] = p ? { buttons: p.buttons.map((b) => b.pressed), axes: [...p.axes] } : { buttons: [], axes: [] };
  }
}

function padFrame(i: number): InputFrame | null {
  const n = padNow[i];
  const o = padPrev[i];
  if (!n || !n.buttons.length) return null;
  const b = (k: number) => !!n.buttons[k];
  const p = (k: number) => !!n.buttons[k] && !(o && o.buttons[k]);
  const ax = n.axes[0] ?? 0;
  const ay = n.axes[1] ?? 0;
  const upNow = b(12) || ay < -0.6 || b(0);
  const upPrev = o ? !!o.buttons[12] || (o.axes[1] ?? 0) < -0.6 || !!o.buttons[0] : false;
  return {
    left: b(14) || ax < -0.4,
    right: b(15) || ax > 0.4,
    up: upNow,
    block: b(13) || ay > 0.6 || b(4) || b(6),
    jumpP: upNow && !upPrev,
    lightP: p(2),
    heavyP: p(3),
    specialP: p(1) || p(5) || p(7),
  };
}

function merge(a: InputFrame, b: InputFrame | null): InputFrame {
  if (!b) return a;
  return {
    left: a.left || b.left, right: a.right || b.right, up: a.up || b.up, block: a.block || b.block,
    jumpP: a.jumpP || b.jumpP, lightP: a.lightP || b.lightP, heavyP: a.heavyP || b.heavyP, specialP: a.specialP || b.specialP,
  };
}

const any = (codes: string[], set: Set<string>) => codes.some((c) => set.has(c));

/** Lukee pelaajan syötteen; painallukset (P) kulutetaan kerran. */
export function readInput(scheme: 'p1' | 'p2' | 'solo', padIndex: number): InputFrame {
  const bnd = BINDINGS[scheme];
  const f: InputFrame = {
    left: any(bnd.left, held),
    right: any(bnd.right, held),
    up: any(bnd.up, held),
    block: any(bnd.block, held),
    jumpP: any(bnd.up, pressedQueue),
    lightP: any(bnd.light, pressedQueue),
    heavyP: any(bnd.heavy, pressedQueue),
    specialP: any(bnd.special, pressedQueue),
  };
  return merge(f, padFrame(padIndex));
}

/** Kutsutaan kerran per logiikka-askel kun kaikki syötteet on luettu. */
export function consumePresses(): void {
  pressedQueue.clear();
}

/** Valikoille: peliohjaimen painallukset näppäinkoodeiksi */
export function padMenuPresses(): string[] {
  const out: string[] = [];
  for (let i = 0; i < 2; i++) {
    const n = padNow[i];
    const o = padPrev[i];
    if (!n || !n.buttons.length) continue;
    const p = (k: number) => !!n.buttons[k] && !(o && o.buttons[k]);
    const ax = n.axes[0] ?? 0, ay = n.axes[1] ?? 0;
    const oax = o?.axes[0] ?? 0, oay = o?.axes[1] ?? 0;
    if (p(12) || (ay < -0.6 && oay >= -0.6)) out.push('ArrowUp');
    if (p(13) || (ay > 0.6 && oay <= 0.6)) out.push('ArrowDown');
    if (p(14) || (ax < -0.6 && oax >= -0.6)) out.push('ArrowLeft');
    if (p(15) || (ax > 0.6 && oax <= 0.6)) out.push('ArrowRight');
    if (p(0) || p(9)) out.push('Enter');
    if (p(1) || p(8)) out.push('Escape');
  }
  return out;
}
