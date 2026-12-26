import type { CharDef } from '../game/characters';
import { hex } from '../render/common';

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string> = {}, html = ''): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  if (html) el.innerHTML = html;
  return el;
}

export function esc(s: string): string {
  return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
}

/** pieni CSS-laatikkomuotokuva */
export function portrait(def: CharDef | null, locked = false): string {
  if (!def || locked) {
    return `<div class="pt" style="--food:#444;--crust:#333;--dish:#555;--rim:#666"><div class="food"></div><div class="dish"></div><div class="q">?</div></div>`;
  }
  const s = `--food:${hex(def.food.base)};--crust:${hex(def.food.crust)};--dish:${hex(def.dish.color)};--rim:${hex(def.dish.rim)}`;
  return `<div class="pt" style="${s}"><div class="food"></div><div class="crust"></div><div class="dish"></div><div class="eye l"></div><div class="eye r"></div><div class="mouth"></div></div>`;
}

export const PIP_SVG = `<svg class="pip" viewBox="0 0 24 24"><path d="M12 21s-8-5.2-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 5.8-8 11-8 11z" fill="#b8641e" stroke="#fff4dc" stroke-width="1.6"/><path d="M8 9.5q1.2-1.6 2.4 0M13.6 9.5q1.2-1.6 2.4 0M9 14q3 2.4 6 0" fill="none" stroke="#fff4dc" stroke-width="1.2" stroke-linecap="round"/></svg>`;

let bannerTimer = 0;
export function showBanner(text: string, style: string, sub = '', ms = 1400): void {
  const el = document.getElementById('banner')!;
  el.innerHTML = `<div><div class="t ${style}">${esc(text)}</div>${sub ? `<div class="s">${esc(sub)}</div>` : ''}</div>`;
  window.clearTimeout(bannerTimer);
  bannerTimer = window.setTimeout(() => {
    const inner = el.firstElementChild;
    inner?.classList.add('out');
    bannerTimer = window.setTimeout(() => (el.innerHTML = ''), 300);
  }, ms);
}

export function clearBanner(): void {
  window.clearTimeout(bannerTimer);
  document.getElementById('banner')!.innerHTML = '';
}

export function statBar(label: string, v: number, max = 10): string {
  return `<div class="stat"><span>${label}</span><div class="bar"><i style="width:${(v / max) * 100}%"></i></div></div>`;
}
