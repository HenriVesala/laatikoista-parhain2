import type { InputFrame } from '../core/input';
import { CHARACTERS, derived, type CharDef, type CharId, type SpecialKind } from './characters';

export const DT = 1 / 60;
export const GRAVITY = 34;
export const ARENA_HALF = 7.4;
export const HALF_W = 0.72;
export const BODY_H = 1.5;
export const MAX_STAMINA = 100;
export const MAX_METER = 100;
/** erikoislyönti vie kolmanneksen Joulumielestä */
export const SPECIAL2_COST = MAX_METER / 3;

export type FState =
  | 'intro' | 'idle' | 'walk' | 'air' | 'block' | 'attack' | 'stomp' | 'recover'
  | 'special' | 'hitstun' | 'blockstun' | 'knockdown' | 'getup' | 'dizzy' | 'ko' | 'victory';

export type AttackId = 'light' | 'heavy';

export interface AttackSpec {
  id: AttackId;
  startup: number;
  active: number;
  recovery: number;
  dmg: number;
  reach: number;
  kb: number;
  launch: number;
  hitstun: number;
  blockstun: number;
  stamina: number;
  hitstop: number;
}

export const ATTACKS: Record<AttackId, AttackSpec> = {
  light: { id: 'light', startup: 5, active: 4, recovery: 9, dmg: 6, reach: 0.95, kb: 2.6, launch: 0, hitstun: 15, blockstun: 9, stamina: 9, hitstop: 4 },
  heavy: { id: 'heavy', startup: 13, active: 5, recovery: 19, dmg: 12, reach: 1.25, kb: 6.5, launch: 3.5, hitstun: 26, blockstun: 15, stamina: 18, hitstop: 8 },
};

export const STOMP_COST = 14;
export const JUMP_COST = 7;

export type Expression = 'normal' | 'angry' | 'hurt' | 'happy' | 'ko' | 'tired' | 'focus';

export class Fighter {
  readonly def: CharDef;
  readonly side: 0 | 1;
  readonly stats: ReturnType<typeof derived>;
  maxHp: number;
  /** boss-/vaikeuskerroin vahingolle */
  dmgScale = 1;
  /** tumma peilihahmo (maksa vs maksa) */
  shadow = false;

  x = 0;
  y = 0;
  vx = 0;
  vy = 0;
  facing: 1 | -1 = 1;
  grounded = true;

  hp: number;
  stamina = MAX_STAMINA;
  meter = 0;
  wins = 0;

  state: FState = 'intro';
  stateTime = 0;
  stunFrames = 0;
  attack: AttackSpec | null = null;
  attackHit = false;
  attackTired = false;
  /** vuorotteleva käsi kevyissä lyönneissä */
  punchArm: 0 | 1 = 0;
  air = false;
  stompStartY = 0;
  invuln = 0;
  armor = false;
  /** Janssonin kovistelu: pitää vastustajaa kiinni */
  holding = false;
  combo = 0;
  comboTimer = 0;
  sinceSpend = 99;
  specialHits = 0;
  /** onko käynnissä toinen erikoisisku */
  spec2 = false;
  /** Imelletty kuori päällä */
  counter = false;
  /** pyörryksen kesto ruutuina */
  dizzyFrames = 75;
  /** punajuuren värjäämä: ruutuja jäljellä, ottaa enemmän vahinkoa */
  stained = 0;
  /** kiusattu: ei Mehevyyden palautumista, torjunta kalliimpaa (ruutua) */
  teased = 0;
  /** soseen liimaama: ruutuja jäljellä */
  slow = 0;
  /** viimeisin osuman laji, jolla kestävyys laski */
  lastHitKind = '';

  expression: Expression = 'normal';
  exprTimer = 0;
  /** 0..1 – kertynyt vaurio mustelmia varten (ei nollaudu kesken erän) */
  bruise = 0;
  lastHitFrame = -999;

  constructor(id: CharId, side: 0 | 1) {
    this.def = CHARACTERS[id];
    this.side = side;
    this.stats = derived(this.def);
    this.maxHp = this.def.hp;
    this.hp = this.maxHp;
  }

  resetForRound(): void {
    this.x = this.side === 0 ? -3 : 3;
    this.y = 0;
    this.vx = 0;
    this.vy = 0;
    this.facing = this.side === 0 ? 1 : -1;
    this.grounded = true;
    this.hp = this.maxHp;
    this.stamina = MAX_STAMINA;
    this.setState('intro');
    this.attack = null;
    this.invuln = 0;
    this.armor = false;
    this.holding = false;
    this.slow = 0;
    this.stained = 0;
    this.teased = 0;
    this.spec2 = false;
    this.counter = false;
    this.lastHitKind = '';
    this.combo = 0;
    this.expression = 'normal';
    this.bruise = 0;
    // joulumieli säilyy osittain erien välillä
    this.meter = Math.min(this.meter, 50);
  }

  setState(s: FState): void {
    this.state = s;
    this.stateTime = 0;
    if (s !== 'attack') this.attack = null;
    if (s !== 'special') {
      this.armor = false;
      this.counter = false;
      this.holding = false;
    }
    if (s === 'dizzy') this.dizzyFrames = 75;
  }

  setExpr(e: Expression, frames: number): void {
    this.expression = e;
    this.exprTimer = frames;
  }

  get actionable(): boolean {
    return this.state === 'idle' || this.state === 'walk' || this.state === 'block';
  }

  get alive(): boolean {
    return this.hp > 0;
  }

  spend(cost: number): boolean {
    const ok = this.stamina >= cost;
    this.stamina = Math.max(0, this.stamina - cost);
    this.sinceSpend = 0;
    return ok;
  }

  gainMeter(v: number): void {
    this.meter = Math.min(MAX_METER, this.meter + v);
  }

  /** käynnissä olevan erikoisiskun laji */
  get activeSpecial(): SpecialKind {
    return this.spec2 ? this.def.special2.kind : this.def.special.kind;
  }

  /** onko vastustaja edessä (puolustus toimii vain eteenpäin) */
  faces(other: Fighter): boolean {
    return Math.sign(other.x - this.x) === this.facing || Math.abs(other.x - this.x) < 0.05;
  }

  /** Ohjauksen käsittely. Palauttaa tapahtumatunnisteet äänille. */
  control(inp: InputFrame, opp: Fighter, cues: string[]): void {
    const st = this.slow > 0 ? { ...this.stats, walkSpeed: this.stats.walkSpeed * 0.55, jumpVel: this.stats.jumpVel * 0.82 } : this.stats;
    if (this.actionable) {
      // käänny vastustajaa kohti
      if (this.grounded) this.facing = opp.x >= this.x ? 1 : -1;
      const dirIn = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
      // ↓ + erikois: Joulumieli-erikoisisku (täysi mittari)
      if (inp.specialP && inp.block) {
        // Tähtiloikka tehdään ilmassa, ei maasta
        if (this.meter >= MAX_METER && this.def.special.kind !== 'leap') {
          this.spec2 = false;
          this.meter = 0;
          this.specialHits = 0;
          this.setState('special');
          this.setExpr('focus', 60);
          cues.push('special');
          this.vx = 0;
          return;
        }
      } else if (inp.specialP && this.grounded) {
        // erikois yksin: erikoislyönti, vie kolmanneksen Joulumielestä
        if (this.meter >= SPECIAL2_COST - 0.01) {
          this.meter = Math.max(0, this.meter - SPECIAL2_COST);
          this.spec2 = true;
          this.specialHits = 0;
          this.setState('special');
          this.setExpr('focus', 40);
          cues.push('special2');
          this.vx = 0;
          return;
        }
      }
      if (inp.heavyP) return this.startAttack('heavy', cues);
      if (inp.lightP) return this.startAttack('light', cues);
      if (inp.jumpP && this.grounded) {
        this.spend(JUMP_COST);
        this.vy = st.jumpVel * (this.stamina <= 0 ? 0.8 : 1);
        this.vx = dirIn * st.walkSpeed * 0.95;
        this.grounded = false;
        this.setState('air');
        cues.push('jump');
        return;
      }
      if (inp.block && this.stamina > 0) {
        if (this.state !== 'block') this.setState('block');
        this.vx = 0;
        return;
      }
      if (dirIn !== 0) {
        if (this.state !== 'walk') this.setState('walk');
        const back = dirIn !== this.facing;
        this.vx = dirIn * st.walkSpeed * (back ? 0.8 : 1);
      } else {
        if (this.state !== 'idle') this.setState('idle');
        this.vx = 0;
      }
      return;
    }
    if (this.state === 'air') {
      const dirIn = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
      this.vx += dirIn * 14 * DT;
      const cap = st.walkSpeed * 1.05;
      this.vx = Math.max(-cap, Math.min(cap, this.vx));
      // Tähtiloikka: ilmassa erikois täydellä Joulumielellä -> tainnuttava päällehyppy
      if (inp.specialP && this.meter >= MAX_METER && this.def.special.kind === 'leap' && this.stateTime > 3) {
        this.spec2 = false;
        this.meter = 0;
        this.specialHits = 0;
        this.setState('special');
        this.setExpr('focus', 40);
        this.stompStartY = this.y;
        cues.push('special');
        return;
      }
      if (inp.heavyP) {
        const ok = this.spend(STOMP_COST);
        this.setState('stomp');
        this.attackTired = !ok;
        this.stompStartY = this.y;
        this.vy = Math.min(this.vy, 2);
        this.vx *= 0.5;
        cues.push('stomp');
        return;
      }
      if (inp.lightP && this.stateTime > 3) {
        this.startAttack('light', cues, true);
      }
    }
  }

  startAttack(id: AttackId, cues: string[], air = false): void {
    const spec = ATTACKS[id];
    const ok = this.spend(spec.stamina);
    this.setState('attack');
    this.attack = spec;
    this.attackHit = false;
    this.attackTired = !ok;
    this.air = air;
    if (!air) this.vx = id === 'heavy' ? this.facing * 1.5 : 0;
    if (id === 'light') this.punchArm = this.punchArm === 0 ? 1 : 0;
    this.setExpr(ok ? 'angry' : 'tired', 20);
    cues.push(ok ? `swing-${id}` : 'tired');
  }

  /** onko lyönti aktiivisessa vaiheessa */
  get attackActive(): boolean {
    if (this.state !== 'attack' || !this.attack || this.attackHit) return false;
    const t = this.stateTime;
    return t >= this.attack.startup && t < this.attack.startup + this.attack.active;
  }

  /** lyönnin ojentuma 0..1 renderöintiä varten */
  get punchExtend(): number {
    if (this.state !== 'attack' || !this.attack) return 0;
    const a = this.attack;
    const t = this.stateTime;
    if (t < a.startup) return -0.35 * (t / a.startup);
    if (t < a.startup + a.active) return 1;
    const r = (t - a.startup - a.active) / a.recovery;
    return Math.max(0, 1 - r * 1.4);
  }

  physics(cues: string[]): void {
    const wasGrounded = this.grounded;
    if (!this.grounded) {
      const diving = this.state === 'stomp' || (this.state === 'special' && this.activeSpecial === 'leap' && this.stateTime > 6);
      const g = diving ? GRAVITY * 2.6 : GRAVITY;
      this.vy -= g * DT;
    }
    this.x += this.vx * DT;
    this.y += this.vy * DT;

    if (this.y <= 0) {
      this.y = 0;
      if (!wasGrounded) {
        this.grounded = true;
        const impact = -this.vy;
        this.vy = 0;
        this.onLand(impact, cues);
      }
    }

    // kitka maassa
    if (this.grounded) {
      const sliding = this.state === 'hitstun' || this.state === 'blockstun' || this.state === 'knockdown' ||
        this.state === 'ko' || this.state === 'recover' || this.state === 'dizzy' || this.state === 'getup' ||
        (this.state === 'attack' && this.attack?.id === 'heavy');
      if (sliding) this.vx *= 0.86;
      if (this.state === 'idle' || this.state === 'block') this.vx = 0;
    }

    const lim = ARENA_HALF - HALF_W;
    if (this.x < -lim || this.x > lim) {
      this.x = Math.max(-lim, Math.min(lim, this.x));
      if (this.state === 'knockdown' || this.state === 'ko') this.vx *= -0.4;
      else if (this.state !== 'special') this.vx = 0;
    }
  }

  onLand(impact: number, cues: string[]): void {
    cues.push(impact > 9 ? 'land-hard' : 'land');
    switch (this.state) {
      case 'air':
        this.setState('idle');
        this.vx = 0;
        break;
      case 'attack':
        if (this.air) this.setState('idle');
        break;
      case 'stomp':
        this.setState('recover');
        this.stunFrames = 16;
        cues.push('stomp-miss');
        break;
      case 'hitstun':
        if (this.stunFrames - this.stateTime < 6) this.stunFrames = this.stateTime + 6;
        break;
      case 'knockdown':
      case 'ko':
        if (impact > 6) {
          this.vy = impact * 0.32;
          this.grounded = false;
          cues.push('bounce');
        }
        break;
      default:
        break;
    }
  }

  /** ajastimet ja tilasiirtymät; kutsutaan joka askeleella */
  tick(): void {
    this.stateTime++;
    if (this.invuln > 0) this.invuln--;
    if (this.slow > 0) this.slow--;
    if (this.stained > 0) this.stained--;
    if (this.teased > 0) this.teased--;
    if (this.exprTimer > 0 && --this.exprTimer === 0) this.expression = this.hp < this.maxHp * 0.25 ? 'tired' : 'normal';
    if (this.comboTimer > 0 && --this.comboTimer === 0) this.combo = 0;
    this.sinceSpend++;

    if (this.state === 'block') {
      this.stamina = Math.max(0, this.stamina - 5 * DT);
      if (this.stamina <= 0) this.setState('idle');
    } else if (this.sinceSpend > this.stats.juiceDelay && this.state !== 'dizzy' && this.teased <= 0) {
      this.stamina = Math.min(MAX_STAMINA, this.stamina + this.stats.juiceRegen * DT);
    }

    switch (this.state) {
      case 'attack':
        if (this.attack && this.stateTime >= this.attack.startup + this.attack.active + this.attack.recovery) {
          this.setState(this.grounded ? 'idle' : 'air');
        }
        break;
      case 'hitstun':
      case 'blockstun':
      case 'recover':
        if (this.stateTime >= this.stunFrames && this.grounded) this.setState('idle');
        else if (this.stateTime >= this.stunFrames && !this.grounded && this.state === 'hitstun') this.setState('air');
        break;
      case 'dizzy':
        if (this.stateTime >= this.dizzyFrames) {
          this.setState('idle');
          this.stamina = Math.max(this.stamina, 40);
        }
        break;
      case 'knockdown':
        if (this.grounded && this.stateTime >= 44) {
          this.setState('getup');
          this.invuln = 24;
        }
        break;
      case 'getup':
        if (this.stateTime >= 20) this.setState('idle');
        break;
      default:
        break;
    }
  }
}
