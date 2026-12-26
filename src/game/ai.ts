import { emptyInput, type InputFrame } from '../core/input';
import { ATTACKS, HALF_W, MAX_METER, type Fighter } from './fighter';
import type { Match } from './match';

/** Tekoälyn vaikeustasot 1–5 */
const LEVELS = [
  { react: 26, block: 0.12, aggro: 0.25, combo: 0.2, think: 18, special: 0.3, stomp: 0.03 },
  { react: 20, block: 0.28, aggro: 0.4, combo: 0.35, think: 14, special: 0.5, stomp: 0.06 },
  { react: 15, block: 0.45, aggro: 0.55, combo: 0.55, think: 11, special: 0.7, stomp: 0.09 },
  { react: 11, block: 0.6, aggro: 0.65, combo: 0.7, think: 8, special: 0.85, stomp: 0.11 },
  { react: 8, block: 0.72, aggro: 0.75, combo: 0.85, think: 6, special: 1, stomp: 0.13 },
];

type Plan = 'approach' | 'retreat' | 'wait' | 'attack' | 'block' | 'jumpin' | 'special';

interface Seen { state: string; x: number; y: number; vy: number; attacking: boolean; frame: number }

export class AI {
  readonly cfg: (typeof LEVELS)[number];
  private plan: Plan = 'wait';
  private planTimer = 0;
  private history: Seen[] = [];
  private comboLeft = 0;
  private cooldown = 0;
  private jumpDir = 0;

  constructor(level: number) {
    this.cfg = LEVELS[Math.max(0, Math.min(LEVELS.length - 1, level - 1))];
  }

  private setPlan(p: Plan, frames: number): void {
    this.plan = p;
    this.planTimer = frames;
  }

  think(me: Fighter, opp: Fighter, match: Match): InputFrame {
    const inp = emptyInput();
    const c = this.cfg;
    this.history.push({
      state: opp.state, x: opp.x, y: opp.y, vy: opp.vy,
      attacking: opp.state === 'attack' || opp.state === 'stomp' || opp.state === 'special', frame: match.frame,
    });
    if (this.history.length > 40) this.history.shift();
    const seen = this.history[Math.max(0, this.history.length - 1 - c.react)];
    if (match.phase !== 'fight') return inp;

    const dx = seen.x - me.x;
    const dist = Math.abs(dx) - HALF_W * 2;
    const toward = dx >= 0 ? 'right' : 'left';
    const away = dx >= 0 ? 'left' : 'right';
    if (this.cooldown > 0) this.cooldown--;

    // ammukset tulossa -> hyppy tai puolustus
    // hilloansa kävelysuunnassa -> loikka yli
    const jam = match.projectiles.find((p) => p.kind === 'jam' && p.owner !== me.side && Math.abs(p.x - me.x) < 1.9 && Math.sign(p.x - me.x) === Math.sign(dx));
    if (jam && me.actionable && me.grounded && Math.random() < 0.2 + c.block * 0.6) {
      inp.jumpP = true;
      inp.up = true;
      inp[toward] = true;
      return inp;
    }
    // kaalipilvi lähellä -> perääntymään
    const cloud = match.projectiles.find((p) => p.kind === 'cloud' && p.owner !== me.side && Math.abs(me.x - p.x) < p.r + 1.2);
    if (cloud && me.actionable && Math.random() < 0.15 + c.block * 0.6) {
      inp[me.x >= cloud.x ? 'right' : 'left'] = true;
      if (Math.abs(me.x) > 6.6 && Math.random() < 0.08) {
        inp.jumpP = true;
        inp.up = true;
        inp[me.x >= cloud.x ? 'left' : 'right'] = true;
        inp[me.x >= cloud.x ? 'right' : 'left'] = false;
      }
      return inp;
    }
    const threat = match.projectiles.find((p) => p.kind !== 'cloud' && p.owner !== me.side && Math.sign(me.x - p.x) === Math.sign(p.vx) && Math.abs(me.x - p.x) < 3.2);
    if (threat && me.actionable && Math.random() < c.block * 0.9) {
      if (threat.kind === 'shockwave' || threat.kind === 'beet' || (threat.kind !== 'raisin' && threat.kind !== 'fish' && Math.random() < 0.4)) {
        inp.jumpP = true;
        inp.up = true;
      } else inp.block = true;
      return inp;
    }

    // reaktio vastustajan hyökkäykseen
    if (seen.attacking && dist < 1.8 && me.actionable && opp.state !== 'stomp') {
      if (this.plan !== 'block' && Math.random() < c.block) this.setPlan('block', 22 + Math.floor(Math.random() * 10));
    }
    // vastustaja hyppää päälle -> väistä
    if (opp.state === 'stomp' && Math.abs(opp.x - me.x) < 1.8 && me.actionable && Math.random() < c.block * 0.5) {
      this.setPlan('retreat', 16);
    }

    if (--this.planTimer <= 0) this.choosePlan(me, opp, dist);

    // Tähtiloikka: ilmassa vastustajan yllä, maasta hypätään ensin kohti
    if (me.meter >= MAX_METER && me.def.special.kind === 'leap' && this.cooldown <= 0) {
      if (me.state === 'air' && me.stateTime > 4 && Math.abs(opp.x - me.x) < 2.2 && me.vy < 5 && opp.grounded && Math.random() < 0.15 + c.special * 0.5) {
        inp.specialP = true;
        this.cooldown = 40;
        return inp;
      }
      if (me.actionable && dist < 3.5 && Math.random() < c.special * 0.05) {
        inp.jumpP = true;
        inp.up = true;
        inp[toward] = true;
        return inp;
      }
    }
    // joulumieli täynnä
    if (me.meter >= MAX_METER && me.actionable && this.cooldown <= 0 && Math.random() < c.special * 0.08) {
      const kind = me.def.special.kind;
      const good =
        (kind === 'rockets' || kind === 'fireball') ? dist > 1.5 :
        kind === 'mash' ? dist > 1.2 && dist < 7.5 :
        kind === 'dash' ? dist < 5 :
        kind === 'stain' ? dist < 6.5 && opp.grounded :
        kind === 'shakedown' ? dist < 0.9 && opp.grounded :
        kind === 'school' ? dist > 1.2 :
        kind === 'leap' ? false :
        kind === 'cloud' ? dist < 4 :
        kind === 'raisins' ? true :
        kind === 'quake' ? dist < 4.5 && opp.grounded :
        kind === 'rush' ? dist < 6 :
        dist < 2.5;
      if (good) {
        inp.block = true;
        inp.specialP = true;
        this.cooldown = 40;
        return inp;
      }
    }

    // vastustaja lyöntietäisyydellä ja iskun jäljiltä jumissa (esim. Juurikoukku) -> jatkoisku
    if (opp.state === 'hitstun' && opp.stunFrames - opp.stateTime > 10 && me.actionable && dist < ATTACKS.heavy.reach && Math.random() < c.combo * 0.5) {
      inp.heavyP = true;
      return inp;
    }
    // vastustaja selkä päin (esim. Vipinävaihdon jälkeen) -> lyö heti, torjunta ei pidä
    const backTurned = opp.facing !== (me.x >= opp.x ? 1 : -1) && opp.grounded && opp.state !== 'knockdown' && opp.state !== 'ko';
    if (backTurned && me.actionable && dist < ATTACKS.light.reach && Math.random() < c.combo) {
      inp.lightP = true;
      return inp;
    }
    // erikoislyönti (erikois yksin), maksaa kolmanneksen Joulumielestä
    if (me.meter >= MAX_METER / 3 && me.meter < MAX_METER && me.actionable && me.grounded && this.cooldown <= 0 && Math.random() < c.special * 0.015) {
      const k2 = me.def.special2.kind;
      const near = Math.abs(opp.x - me.x) < 2.2;
      const good =
        k2 === 'slam' ? dist < 1.1 && opp.grounded :
        k2 === 'swap' ? dist < 0.9 :
        k2 === 'hook' ? dist > 2 && dist < 5.5 :
        k2 === 'taunt' ? dist > 1.8 && opp.teased <= 0 :
        k2 === 'salt' ? dist < 1.5 && opp.stamina > 40 :
        k2 === 'counter' ? seen.attacking && dist < 1.6 :
        k2 === 'uppercut' ? (!opp.grounded && near) || opp.state === 'stomp' :
        k2 === 'stew' ? dist > 3 && me.hp < me.maxHp * 0.95 :
        k2 === 'jam' ? dist > 2 && dist < 5 :
        k2 === 'ketchup' ? dist > 1.5 && opp.meter > 40 :
        dist > 1.5;
      if (good) {
        inp.specialP = true;
        this.cooldown = 50;
        return inp;
      }
    }

    switch (this.plan) {
      case 'block':
        inp.block = true;
        break;
      case 'approach':
        if (dist > 0.4) inp[toward] = true;
        else this.setPlan('attack', 10);
        break;
      case 'retreat':
        inp[away] = true;
        if (Math.abs(me.x) > 6.2 && Math.random() < 0.05) {
          inp.jumpP = true;
          inp[toward] = true;
        }
        break;
      case 'attack': {
        if (dist > ATTACKS.light.reach + 0.05) {
          inp[toward] = true;
          break;
        }
        if (me.actionable && this.cooldown <= 0) {
          if (me.stamina < 15 && Math.random() < 0.6) {
            this.setPlan('retreat', 30);
            break;
          }
          if (this.comboLeft <= 0) this.comboLeft = 1 + (Math.random() < c.combo ? 2 : 0) + (Math.random() < c.combo * 0.5 ? 1 : 0);
          const finisher = this.comboLeft === 1 && Math.random() < 0.45 && dist < ATTACKS.heavy.reach;
          if (finisher) inp.heavyP = true;
          else inp.lightP = true;
          this.comboLeft--;
          this.cooldown = this.comboLeft > 0 ? 3 : 14 + Math.floor((1 - c.aggro) * 20);
          if (this.comboLeft <= 0) this.setPlan(Math.random() < 0.5 ? 'wait' : 'retreat', 10 + Math.floor(Math.random() * 20));
        }
        break;
      }
      case 'jumpin':
        if (me.actionable && me.grounded) {
          inp.jumpP = true;
          inp.up = true;
          inp[this.jumpDir > 0 ? 'right' : 'left'] = true;
        } else if (me.state === 'air') {
          inp[toward] = true;
          if (me.vy < 1 && Math.abs(opp.x - me.x) < 0.9) inp.heavyP = true;
          else if (me.vy < -2 && Math.abs(opp.x - me.x) < 2) inp.lightP = Math.random() < 0.1;
        }
        break;
      case 'wait':
      default:
        if (Math.random() < 0.04) inp[Math.random() < 0.5 ? toward : away] = true;
        break;
    }
    return inp;
  }

  private choosePlan(me: Fighter, opp: Fighter, dist: number): void {
    const c = this.cfg;
    const r = Math.random();
    if (me.stamina < 20) return this.setPlan('retreat', 25 + Math.floor(Math.random() * 20));
    if (opp.state === 'dizzy' || opp.state === 'recover' || opp.state === 'getup') return this.setPlan('attack', 30);
    if (dist > 2.2) {
      if (r < c.stomp && dist < 4.5 && opp.grounded) {
        this.jumpDir = Math.sign(opp.x - me.x);
        return this.setPlan('jumpin', 50);
      }
      if (r < c.aggro + 0.25) return this.setPlan('approach', c.think + 20);
      return this.setPlan('wait', c.think + 10);
    }
    if (r < c.aggro) return this.setPlan('attack', c.think + 14);
    if (r < c.aggro + c.stomp && opp.grounded) {
      this.jumpDir = Math.sign(opp.x - me.x);
      return this.setPlan('jumpin', 45);
    }
    if (r < 0.85) return this.setPlan('wait', c.think);
    return this.setPlan('retreat', c.think + 10);
  }
}
