import { MAX_METER, MAX_STAMINA } from '../game/fighter';
import { WINS_NEEDED, type Match } from '../game/match';
import { hex } from '../render/common';
import { esc, PIP_SVG } from './dom';

interface SideEls {
  ghost: HTMLElement;
  fill: HTMLElement;
  st: HTMLElement;
  jm: HTMLElement;
  jmBox: HTMLElement;
  jmLbl: HTMLElement;
  pips: HTMLElement;
}

/** Taistelun HUD: kestopalkit, mehevyys, joulumieli, munakello */
export class Hud {
  private root = document.getElementById('hud')!;
  private sides: SideEls[] = [];
  private timer!: HTMLElement;
  private timerNum!: HTMLElement;
  private comboEl: (HTMLElement | null)[] = [null, null];
  private hint: HTMLElement | null = null;
  private lastWins = [-1, -1];

  build(m: Match, labels: [string, string], roundLabel: string, controlsHint: string | null): void {
    const sideHtml = (i: 0 | 1) => {
      const f = m.f[i];
      return `<div class="side ${i ? 'r' : ''}">
        <div class="nameRow"><span class="chip" style="background:${hex(f.def.food.base)}"></span>${esc(f.def.name)}${f.shadow ? ' (varjo)' : ''}<small style="opacity:.7;font-size:.6em">${esc(labels[i])}</small></div>
        <div class="hp"><i class="ghost" style="width:100%"></i><i class="fill" style="width:100%"></i></div>
        <div class="mini"><div class="b st"><i style="width:100%"></i></div>Mehevyys</div>
        <div class="mini"><div class="b jm"><i style="width:0%"></i><b class="third" style="left:33.3%"></b><b class="third" style="left:66.6%"></b></div><span class="jl">Joulumieli</span></div>
        <div class="pips">${Array.from({ length: WINS_NEEDED }, () => PIP_SVG).join('')}</div>
      </div>`;
    };
    this.root.innerHTML = `<div class="hud-top">${sideHtml(0)}<div class="timer"><span>60</span><small>${esc(roundLabel)}</small></div>${sideHtml(1)}</div>
      ${controlsHint ? `<div class="ctl-hint">${controlsHint}</div>` : ''}`;
    this.sides = [...this.root.querySelectorAll<HTMLElement>('.side')].map((s) => ({
      ghost: s.querySelector('.ghost')!,
      fill: s.querySelector('.fill')!,
      st: s.querySelector('.st i')!,
      jm: s.querySelector('.jm i')!,
      jmBox: s.querySelector('.jm')!,
      jmLbl: s.querySelector('.jl')!,
      pips: s.querySelector('.pips')!,
    }));
    this.timer = this.root.querySelector('.timer')!;
    this.timerNum = this.timer.querySelector('span')!;
    this.hint = this.root.querySelector('.ctl-hint');
    if (this.hint) setTimeout(() => this.hint && (this.hint.style.opacity = '0'), 9000);
    this.lastWins = [-1, -1];
    this.comboEl = [null, null];
  }

  setRoundLabel(t: string): void {
    const s = this.timer?.querySelector('small');
    if (s) s.textContent = t;
  }

  show(v: boolean): void {
    this.root.classList.toggle('hidden', !v);
  }

  update(m: Match): void {
    for (let i = 0; i < 2; i++) {
      const f = m.f[i];
      const s = this.sides[i];
      if (!s) continue;
      const hp = Math.max(0, f.hp / f.maxHp) * 100;
      s.fill.style.width = `${hp}%`;
      s.ghost.style.width = `${hp}%`;
      s.fill.className = `fill ${hp < 25 ? 'low' : hp < 50 ? 'mid' : ''}`;
      s.st.style.width = `${(f.stamina / MAX_STAMINA) * 100}%`;
      s.st.classList.toggle('dry', f.stamina < 15);
      s.jm.style.width = `${(f.meter / MAX_METER) * 100}%`;
      const full = f.meter >= MAX_METER;
      s.jmBox.classList.toggle('full', full);
      s.jmLbl.innerHTML = full ? '<span class="full-txt">Erikoisisku valmis! ↓ + erikois</span>' : 'Joulumieli';
      if (this.lastWins[i] !== f.wins) {
        this.lastWins[i] = f.wins;
        s.pips.querySelectorAll('.pip').forEach((p, k) => p.classList.toggle('on', k < f.wins));
      }
    }
    const secs = Math.max(0, Math.ceil(m.timer / 60));
    this.timerNum.textContent = String(secs);
    this.timer.classList.toggle('low', secs <= 10 && m.phase === 'fight');
  }

  combo(side: 0 | 1, n: number, swedish = false): void {
    // side = hyökkääjän puoli
    this.comboEl[side]?.remove();
    const el = document.createElement('div');
    el.className = `combo ${side ? 'r' : 'l'}`;
    el.innerHTML = swedish
      ? `${n} SMÄLLAR!<small>${n >= 5 ? 'Ett riktigt julmirakel!' : n >= 4 ? 'Smaskens!' : 'Inte illa'}</small>`
      : `${n} OSUMAA!<small>${n >= 5 ? 'Joulun ihme!' : n >= 4 ? 'Herkullista!' : 'Hyvä sarja'}</small>`;
    this.root.appendChild(el);
    this.comboEl[side] = el;
    setTimeout(() => {
      if (this.comboEl[side] === el) {
        el.remove();
        this.comboEl[side] = null;
      }
    }, 1100);
  }
}
