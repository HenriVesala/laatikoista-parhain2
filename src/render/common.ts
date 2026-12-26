import * as THREE from 'three';

/** Proseduraaliset kangastekstuurit (canvas) */
export function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void, repeat?: [number, number], color = true): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat[0], repeat[1]);
  }
  t.anisotropy = 4;
  return t;
}

export const hex = (c: number) => '#' + c.toString(16).padStart(6, '0');

export function shade(c: number, f: number): number {
  const col = new THREE.Color(c);
  if (f >= 1) col.lerp(new THREE.Color(0xffffff), f - 1);
  else col.multiplyScalar(f);
  return col.getHex();
}

/** pseudo-satunnainen, toistettava */
export function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** laatikkoruoan pinta: täplikäs kylki */
export function foodSideTex(base: number, light: number, dark: number, seed: number): THREE.CanvasTexture {
  const r = rng(seed);
  return canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = hex(base);
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) {
      g.fillStyle = r() < 0.5 ? hex(light) : hex(dark);
      g.globalAlpha = 0.15 + r() * 0.35;
      const s = 1 + r() * 4;
      g.beginPath();
      g.ellipse(r() * w, r() * h, s, s * (0.5 + r()), r() * 3, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;
  });
}

/** paistunut kuori */
export function crustTex(base: number, crust: number, seed: number): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const r1 = rng(seed);
  const map = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = hex(shade(base, 0.85));
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 220; i++) {
      const x = r1() * w, y = r1() * h, s = 6 + r1() * 26;
      const grd = g.createRadialGradient(x, y, 0, x, y, s);
      grd.addColorStop(0, hex(crust));
      grd.addColorStop(1, 'rgba(0,0,0,0)');
      g.globalAlpha = 0.25 + r1() * 0.45;
      g.fillStyle = grd;
      g.fillRect(x - s, y - s, s * 2, s * 2);
    }
    g.globalAlpha = 0.5;
    for (let i = 0; i < 500; i++) {
      g.fillStyle = r1() < 0.6 ? hex(shade(crust, 0.7)) : hex(shade(base, 1.25));
      g.fillRect(r1() * w, r1() * h, 2, 2);
    }
    g.globalAlpha = 1;
  });
  const r2 = rng(seed + 7);
  const bump = canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#808080';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) {
      const v = Math.floor(80 + r2() * 160);
      g.fillStyle = `rgb(${v},${v},${v})`;
      g.globalAlpha = 0.5;
      g.beginPath();
      g.arc(r2() * w, r2() * h, 1 + r2() * 5, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;
  }, undefined, false);
  return { map, bump };
}

/** pehmeä pallo hiukkasille */
let softDot: THREE.CanvasTexture | null = null;
export function softDotTex(): THREE.CanvasTexture {
  if (softDot) return softDot;
  softDot = canvasTex(64, 64, (g, w) => {
    const grd = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.4, 'rgba(255,255,255,0.6)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, w, w);
  });
  return softDot;
}

let starTex: THREE.CanvasTexture | null = null;
export function starSpriteTex(): THREE.CanvasTexture {
  if (starTex) return starTex;
  starTex = canvasTex(64, 64, (g, w) => {
    g.translate(w / 2, w / 2);
    g.fillStyle = '#fff';
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? 30 : 11;
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
      g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    g.closePath();
    g.fill();
  });
  return starTex;
}

/** valoisa liekki / hehku */
export function glowSprite(color: number, size: number, opacity = 1): THREE.Sprite {
  const m = new THREE.SpriteMaterial({ map: softDotTex(), color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending });
  const s = new THREE.Sprite(m);
  s.scale.setScalar(size);
  return s;
}

export function std(color: number, opts: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.7, metalness: 0, ...opts });
}

export function setShadows(obj: THREE.Object3D, cast: boolean, receive: boolean): void {
  obj.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) {
      o.castShadow = cast;
      o.receiveShadow = receive;
    }
  });
}

/** Tekstisprite (onomatopoeia, nimilaput) */
const textCache = new Map<string, THREE.CanvasTexture>();
export function textTex(text: string, fill: string, stroke: string, size = 128): THREE.CanvasTexture {
  const key = `${text}|${fill}|${stroke}|${size}`;
  const hit = textCache.get(key);
  if (hit) return hit;
  const t = canvasTex(512, 256, (g, w, h) => {
    const fam = '"Trebuchet MS", "Arial Black", sans-serif';
    g.font = `900 ${size}px ${fam}`;
    const fit = Math.min(size, (size * (w * 0.9)) / Math.max(1, g.measureText(text).width));
    g.font = `900 ${fit}px ${fam}`;
    size = fit;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    g.lineWidth = size * 0.16;
    g.strokeStyle = stroke;
    g.strokeText(text, w / 2, h / 2);
    g.fillStyle = fill;
    g.fillText(text, w / 2, h / 2);
  });
  textCache.set(key, t);
  return t;
}
