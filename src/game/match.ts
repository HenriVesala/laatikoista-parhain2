import { emptyInput, type InputFrame } from '../core/input';
import { SPECIAL_HIT_KINDS, type CharId } from './characters';
import { ARENA_HALF, ATTACKS, BODY_H, DT, Fighter, HALF_W, MAX_METER, MAX_STAMINA } from './fighter';

export const ROUND_TIME = 60;
export const WINS_NEEDED = 2;

export type ProjKind = 'carrot' | 'fireball' | 'raisin' | 'shockwave' | 'mash' | 'cloud' | 'ketchup' | 'jam' | 'beet' | 'root' | 'fish' | 'taunt';

export interface Projectile {
  id: number;
  owner: 0 | 1;
  kind: ProjKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity: number;
  r: number;
  dmg: number;
  kb: number;
  knockdown: boolean;
  life: number;
  age: number;
  dead: boolean;
  /** osuman jälkeinen hidastus (ruutua) */
  slow?: number;
  /** osuma vie Joulumieltä */
  drain?: number;
  /** värjää (ruutua) */
  stain?: number;
  /** nykäisee kohteen ampujan eteen */
  pull?: boolean;
  /** kiusaa kohdetta (ruutua), myös torjuttuna */
  tease?: number;
}

export type GameEvent =
  | { t: 'hit'; x: number; y: number; dmg: number; heavy: boolean; kind: string; attacker: 0 | 1; victim: 0 | 1; combo: number }
  | { t: 'block'; x: number; y: number; victim: 0 | 1 }
  | { t: 'guardbreak'; who: 0 | 1 }
  | { t: 'cue'; who: 0 | 1; cue: string; x: number; y: number }
  | { t: 'announce'; text: string; sub?: string; style: 'round' | 'fight' | 'ko' | 'info' | 'win' }
  | { t: 'ko'; loser: 0 | 1; special: boolean }
  | { t: 'poison'; victim: 0 | 1; x: number; y: number }
  | { t: 'slowed'; victim: 0 | 1; x: number; y: number }
  | { t: 'counter'; who: 0 | 1; x: number; y: number }
  | { t: 'stunned'; who: 0 | 1; x: number; y: number }
  | { t: 'heal'; who: 0 | 1; x: number; y: number }
  | { t: 'swapped'; a: 0 | 1; x0: number; x1: number }
  | { t: 'fxText'; x: number; y: number; text: string; color: string }
  | { t: 'roundStart'; round: number }
  | { t: 'fight' }
  | { t: 'roundOver'; winner: 0 | 1 | -1 }
  | { t: 'matchOver'; winner: 0 | 1 }
  | { t: 'spawn'; kind: ProjKind; x: number; y: number }
  | { t: 'projDie'; kind: ProjKind; x: number; y: number }
  | { t: 'shake'; amount: number }
  | { t: 'special'; who: 0 | 1 }
  | { t: 'tired'; who: 0 | 1 };

export type Phase = 'intro' | 'fight' | 'ko' | 'timeup' | 'roundEnd' | 'matchEnd';

export interface HitSpec {
  dmg: number;
  kb: number;
  launch: number;
  hitstun: number;
  blockstun: number;
  hitstop: number;
  unblockable?: boolean;
  knockdown?: boolean;
  slow?: number;
  /** tainnutus (ruutua) maassa olevalle */
  stun?: number;
  /** torjujan Mehevyyden menetyksen lisäkerroin */
  guardMul?: number;
  /** vie Joulumieltä */
  drain?: number;
  /** värjää kohteen (ruutua) */
  stain?: number;
  /** vie Mehevyyttä (torjuttuna puolet) */
  staminaDrain?: number;
  kind: string;
  heavy: boolean;
  x: number;
  y: number;
}

export interface MatchOptions {
  p1: CharId;
  p2: CharId;
  bossSide?: 0 | 1;
  shadowSide?: 0 | 1;
  /** odotetaanko intro-animaatiota (demossa lyhyempi) */
  quickIntro?: boolean;
  /** demossa erä alkaa heti uudelleen eikä ottelu pääty */
  endless?: boolean;
}

export class Match {
  readonly f: [Fighter, Fighter];
  projectiles: Projectile[] = [];
  events: GameEvent[] = [];
  phase: Phase = 'intro';
  phaseTime = 0;
  round = 1;
  timer = ROUND_TIME * 60;
  hitstop = 0;
  /** hidastus KO:n jälkeen (sovellus skaalaa askelia) */
  timeScale = 1;
  frame = 0;
  winner: 0 | 1 | -1 = -1;
  private nextId = 1;
  readonly opts: MatchOptions;

  constructor(opts: MatchOptions) {
    this.opts = opts;
    this.f = [new Fighter(opts.p1, 0), new Fighter(opts.p2, 1)];
    if (opts.bossSide !== undefined) {
      const b = this.f[opts.bossSide];
      b.maxHp = Math.round(b.maxHp * 1.2);
      b.dmgScale = 1.1;
    }
    if (opts.shadowSide !== undefined) this.f[opts.shadowSide].shadow = true;
    this.startRound();
  }

  private emit(e: GameEvent): void {
    this.events.push(e);
  }

  startRound(): void {
    for (const f of this.f) f.resetForRound();
    this.projectiles = [];
    this.timer = ROUND_TIME * 60;
    this.phase = 'intro';
    this.phaseTime = 0;
    this.timeScale = 1;
    this.emit({ t: 'roundStart', round: this.round });
    const last = this.f[0].wins === WINS_NEEDED - 1 && this.f[1].wins === WINS_NEEDED - 1;
    this.emit({ t: 'announce', text: last ? 'RATKAISUERÄ' : `ERÄ ${this.round}`, style: 'round' });
  }

  get introLength(): number {
    return this.opts.quickIntro ? 70 : 140;
  }

  /** yksi 60 Hz:n logiikka-askel */
  step(inputs: [InputFrame, InputFrame]): void {
    this.frame++;
    this.phaseTime++;
    const [a, b] = this.f;

    if (this.phase === 'intro') {
      if (this.phaseTime === this.introLength - 45) this.emit({ t: 'announce', text: 'TAISTELE!', style: 'fight' });
      if (this.phaseTime >= this.introLength) {
        this.phase = 'fight';
        this.phaseTime = 0;
        for (const f of this.f) f.setState('idle');
        this.emit({ t: 'fight' });
      }
      return;
    }

    if (this.hitstop > 0) {
      this.hitstop--;
      return;
    }

    const fighting = this.phase === 'fight';
    const cues: [string[], string[]] = [[], []];
    const ins = fighting ? inputs : [emptyInput(), emptyInput()];
    a.control(ins[0], b, cues[0]);
    b.control(ins[1], a, cues[1]);

    for (const f of this.f) if (f.state === 'special') this.updateSpecial(f, f === a ? b : a);

    a.physics(cues[0]);
    b.physics(cues[1]);
    this.pushApart();
    a.tick();
    b.tick();

    for (let i = 0 as 0 | 1; i < 2; i = (i + 1) as 0 | 1) {
      const f = this.f[i];
      for (const c of cues[i]) {
        if (c === 'tired') this.emit({ t: 'tired', who: i });
        if (c === 'special' || c === 'special2') this.emit({ t: 'special', who: i });
        this.emit({ t: 'cue', who: i, cue: c, x: f.x, y: f.y });
      }
    }

    if (fighting) {
      this.checkMelee(a, b);
      this.checkMelee(b, a);
      this.checkStomp(a, b);
      this.checkStomp(b, a);
    }
    this.updateProjectiles();

    if (this.phase === 'fight') {
      this.timer--;
      this.checkRoundEnd();
    } else if (this.phase === 'ko' || this.phase === 'timeup') {
      if (this.phase === 'ko') this.timeScale = this.phaseTime < 50 ? 0.3 : 1;
      if (this.phaseTime === 90 && this.winner !== -1) {
        const w = this.f[this.winner];
        w.setState('victory');
        w.setExpr('happy', 400);
        w.vx = 0;
      }
      if (this.phaseTime >= 170) this.endRound();
    } else if (this.phase === 'roundEnd') {
      if (this.phaseTime >= 130) {
        if (!this.opts.endless && (a.wins >= WINS_NEEDED || b.wins >= WINS_NEEDED)) {
          this.phase = 'matchEnd';
          this.phaseTime = 0;
          const w = a.wins >= WINS_NEEDED ? 0 : 1;
          this.emit({ t: 'matchOver', winner: w });
        } else {
          if (this.opts.endless && (a.wins >= WINS_NEEDED || b.wins >= WINS_NEEDED)) {
            a.wins = 0;
            b.wins = 0;
            this.round = 0;
          }
          this.round++;
          this.startRound();
        }
      }
    }
  }

  private pushApart(): void {
    const [a, b] = this.f;
    // Salamaryntäys sujahtaa läpi
    const ghost = (f: Fighter) => f.state === 'special' && f.activeSpecial === 'dash' && f.stateTime >= 8;
    if (ghost(a) || ghost(b)) return;
    const dx = b.x - a.x;
    const overlapX = HALF_W * 2 - Math.abs(dx);
    if (overlapX <= 0) return;
    // toinen hyppää päälle: ei työnnetä sivulle kun jalat ovat pään yläpuolella
    const aAbove = a.y > b.y + BODY_H - 0.3;
    const bAbove = b.y > a.y + BODY_H - 0.3;
    if (aAbove || bAbove) {
      // liu'utetaan ylempi sivuun ettei jää seisomaan päälle
      const top = aAbove ? a : b;
      const other = aAbove ? b : a;
      if (top.y < other.y + BODY_H + 0.05 && top.vy <= 0 && top.state !== 'stomp') {
        top.x += (top.x >= other.x ? 1 : -1) * 0.12;
      }
      return;
    }
    const pa = a.stats.weight, pb = b.stats.weight;
    const tot = pa + pb;
    const dir = dx >= 0 ? 1 : -1;
    a.x -= dir * overlapX * (pb / tot);
    b.x += dir * overlapX * (pa / tot);
  }

  private hurtbox(f: Fighter) {
    const lying = f.state === 'knockdown' || f.state === 'ko';
    return { x0: f.x - HALF_W, x1: f.x + HALF_W, y0: f.y, y1: f.y + (lying && f.grounded ? 0.8 : BODY_H) };
  }

  private checkMelee(att: Fighter, def: Fighter): void {
    if (!att.attackActive || !att.attack) return;
    const spec = att.attack;
    const front = att.x + att.facing * HALF_W;
    const hx0 = Math.min(front, front + att.facing * spec.reach);
    const hx1 = Math.max(front, front + att.facing * spec.reach);
    const hy0 = att.y + 0.35, hy1 = att.y + 1.25;
    const hb = this.hurtbox(def);
    if (hx1 < hb.x0 || hx0 > hb.x1 || hy1 < hb.y0 || hy0 > hb.y1) return;
    if (def.invuln > 0 || def.state === 'ko') return;
    att.attackHit = true;
    const heavy = spec.id === 'heavy';
    const tired = att.attackTired ? 0.5 : 1;
    // ilmasta ilmaan: tehokkaampi isku, joka lennättää lyödyn taaksepäin
    if (att.air && !att.grounded && !def.grounded && def.state !== 'knockdown') {
      this.applyHit(att, def, {
        dmg: spec.dmg * 1.6 * tired, kb: 9, launch: 4.5, hitstun: 30, blockstun: spec.blockstun, hitstop: 10,
        knockdown: true, kind: 'air', heavy: true,
        x: (hx0 + hx1) / 2 * 0.4 + def.x * 0.6, y: att.y + 0.9,
      });
      return;
    }
    this.applyHit(att, def, {
      dmg: spec.dmg * tired,
      kb: spec.kb,
      launch: spec.launch,
      hitstun: spec.hitstun,
      blockstun: spec.blockstun,
      hitstop: spec.hitstop,
      knockdown: heavy && (def.combo >= 3 || !def.grounded),
      kind: heavy ? 'heavy' : 'light',
      heavy,
      x: (hx0 + hx1) / 2 * 0.4 + def.x * 0.6,
      y: att.y + 0.9,
    });
  }

  private checkStomp(att: Fighter, def: Fighter): void {
    if (att.state !== 'stomp' || att.vy > 0) return;
    if (def.invuln > 0 || def.state === 'ko') return;
    const top = def.y + (def.state === 'knockdown' && def.grounded ? 0.8 : BODY_H);
    if (Math.abs(att.x - def.x) > HALF_W * 1.7) return;
    if (att.y > top + 0.25 || att.y < top - 0.55) return;
    const fall = Math.max(0, att.stompStartY - att.y + top);
    const dmg = (6 + Math.min(fall, 4) * 2.1) * (att.attackTired ? 0.5 : 1);
    this.applyHit(att, def, {
      dmg, kb: 2, launch: 0, hitstun: 24, blockstun: 0, hitstop: 7, unblockable: true,
      knockdown: fall > 2.6, kind: 'stomp', heavy: true, x: def.x, y: top,
    });
    const st = att.state as string;
    if (st === 'knockdown' || st === 'ko') return; // vastaisku ehti väliin
    att.setState('air');
    att.vy = 8;
    att.vx = (att.x >= def.x ? 1 : -1) * 3;
    att.grounded = false;
  }

  applyHit(att: Fighter, def: Fighter, h: HitSpec): void {
    const dir = (Math.sign(def.x - att.x) || att.facing) as 1 | -1;
    const blockable = !h.unblockable;
    const blocking = blockable && (def.state === 'block' || def.state === 'blockstun') && def.faces(att);
    const ai = att.side, vi = def.side;
    // Imelletty kuori: osuma kimpoaa, lähellä oleva hyökkääjä saa vastaiskun
    if (def.counter && def.state === 'special') {
      def.counter = false;
      this.emit({ t: 'counter', who: vi, x: def.x, y: def.y + 1.2 });
      this.hitstop = Math.max(this.hitstop, 10);
      def.setState('recover');
      def.stunFrames = 12;
      if (Math.abs(att.x - def.x) < 2.4 && att.state !== 'ko') {
        def.facing = att.x >= def.x ? 1 : -1;
        this.applyHit(def, att, {
          dmg: 15, kb: 8, launch: 6, hitstun: 30, blockstun: 16, hitstop: 12, knockdown: true, unblockable: true,
          kind: 'counter', heavy: true, x: (att.x + def.x) / 2, y: def.y + 0.9,
        });
      }
      return;
    }
    if (blocking) {
      def.hp = Math.max(1, def.hp - h.dmg * 0.12 * att.dmgScale);
      def.stamina -= (h.dmg * 2.1 * def.stats.guardCost * (h.guardMul ?? 1) + (h.staminaDrain ?? 0) * 0.5) * (def.teased > 0 ? 1.6 : 1);
      if (h.kind === 'light' || h.kind === 'heavy') att.stamina = Math.max(0, att.stamina - h.dmg * def.stats.guardDrain);
      def.vx = dir * h.kb * 0.6;
      def.gainMeter(h.dmg * 0.4);
      att.gainMeter(h.dmg * 0.25);
      this.emit({ t: 'block', x: h.x, y: h.y, victim: vi });
      this.hitstop = Math.max(this.hitstop, Math.ceil(h.hitstop * 0.6));
      if (def.stamina <= 0) {
        def.stamina = 0;
        def.setState('dizzy');
        def.setExpr('hurt', 75);
        this.emit({ t: 'guardbreak', who: vi });
        this.emit({ t: 'shake', amount: 0.25 });
      } else {
        def.setState('blockstun');
        def.stunFrames = h.blockstun;
      }
      return;
    }

    def.combo = def.comboTimer > 0 ? def.combo + 1 : 1;
    def.comboTimer = 50;
    const scale = Math.max(0.45, 1 - (def.combo - 1) * 0.12);
    const dmg = h.dmg * att.stats.dmgMul * att.dmgScale * scale * (def.stained > 0 ? 1.3 : 1);
    def.hp = Math.max(0, def.hp - dmg);
    def.bruise = Math.min(1, def.bruise + dmg / def.maxHp);
    def.lastHitFrame = this.frame;
    def.lastHitKind = h.kind;
    if (h.drain) def.meter = Math.max(0, def.meter - h.drain);
    if (h.staminaDrain) def.stamina = Math.max(0, def.stamina - h.staminaDrain);
    if (h.stain && def.hp > 0) {
      def.stained = Math.max(def.stained, h.stain);
      this.emit({ t: 'fxText', x: def.x, y: def.y + 2.1, text: 'VÄRJÄTTY!', color: '#e0407e' });
    }
    if (h.slow && def.hp > 0) {
      def.slow = Math.max(def.slow, h.slow);
      this.emit({ t: 'slowed', victim: vi, x: def.x, y: 1.6 });
    }
    def.gainMeter(dmg * 0.7);
    att.gainMeter(dmg * 1.0);
    def.setExpr('hurt', 30);
    att.setExpr('angry', 30);
    this.hitstop = Math.max(this.hitstop, h.hitstop);
    this.emit({ t: 'hit', x: h.x, y: h.y, dmg, heavy: h.heavy, kind: h.kind, attacker: ai, victim: vi, combo: def.combo });
    if (h.heavy) this.emit({ t: 'shake', amount: h.knockdown ? 0.3 : 0.16 });

    if (def.armor && def.hp > 0) return;

    if (def.hp <= 0) {
      def.setState('ko');
      def.setExpr('ko', 9999);
      def.vx = dir * 7;
      def.vy = 8;
      def.grounded = false;
      return;
    }
    if (h.stun && def.grounded) {
      def.setState('dizzy');
      def.dizzyFrames = h.stun;
      def.vx = 0;
      def.setExpr('hurt', h.stun);
      this.emit({ t: 'stunned', who: vi, x: def.x, y: def.y + 1.9 });
      return;
    }
    if (h.knockdown) {
      def.setState('knockdown');
      def.vx = dir * h.kb * 1.1;
      def.vy = Math.max(6, h.launch + 3);
      def.grounded = false;
      def.combo = 0;
      return;
    }
    def.setState('hitstun');
    def.stunFrames = h.hitstun;
    def.vx = dir * h.kb;
    if (h.launch > 0 || !def.grounded) {
      def.vy = Math.max(def.vy, h.launch || 4);
      def.grounded = false;
    }
  }

  private spawn(p: Omit<Projectile, 'id' | 'age' | 'dead'>): void {
    this.projectiles.push({ ...p, id: this.nextId++, age: 0, dead: false });
    this.emit({ t: 'spawn', kind: p.kind, x: p.x, y: p.y });
  }

  private updateSpecial(f: Fighter, opp: Fighter): void {
    const t = f.stateTime;
    const side = f.side;
    switch (f.activeSpecial) {
      case 'quake': {
        if (t === 6) {
          f.vy = 12.5;
          f.vx = f.facing * 1.5;
          f.grounded = false;
        }
        if (t > 10 && f.grounded) {
          // jysähdys osuu vieressä seisovaan, aallot kauempana oleviin
          if (Math.abs(opp.x - f.x) < 1.8 && opp.grounded && opp.invuln <= 0 && opp.state !== 'ko') {
            this.applyHit(f, opp, { dmg: 14, kb: 5, launch: 6, hitstun: 26, blockstun: 16, hitstop: 10, knockdown: true, unblockable: true, kind: 'shockwave', heavy: true, x: opp.x, y: 0.5 });
          }
          for (const d of [-1, 1]) {
            this.spawn({ owner: side, kind: 'shockwave', x: f.x + d * 0.8, y: 0.15, vx: d * 12, vy: 0, gravity: 0, r: 0.45, dmg: 20, kb: 4, knockdown: true, life: 90 });
          }
          this.emit({ t: 'shake', amount: 0.45 });
          f.setState('recover');
          f.stunFrames = 18;
        } else if (t > 100) {
          f.setState('idle');
        }
        break;
      }
      case 'rush': {
        f.armor = t >= 10 && t < 50;
        if (t < 12) f.vx = -f.facing * 1.2;
        else if (t < 50) {
          f.vx = f.facing * 13;
          if (f.specialHits === 0 && Math.abs(opp.x - f.x) < HALF_W * 2 + 0.25 && Math.abs(opp.y - f.y) < 1.2 && opp.invuln <= 0 && opp.state !== 'ko') {
            f.specialHits = 1;
            this.applyHit(f, opp, { dmg: 24, kb: 17, launch: 7, hitstun: 30, blockstun: 18, hitstop: 12, knockdown: true, kind: 'rush', heavy: true, x: (f.x + opp.x) / 2, y: f.y + 0.8 });
            this.emit({ t: 'shake', amount: 0.4 });
            f.vx = f.facing * 1;
            f.setState('recover');
            f.stunFrames = 18;
          }
        } else {
          f.setState('recover');
          f.stunFrames = 20;
        }
        break;
      }
      case 'rockets': {
        if (t === 8 || t === 18 || t === 28) {
          this.spawn({ owner: side, kind: 'carrot', x: f.x + f.facing * 0.8, y: 0.95, vx: f.facing * 13, vy: 1.2, gravity: 3, r: 0.25, dmg: 5.5, kb: 3, knockdown: t === 28, life: 80 });
        }
        if (t >= 40) f.setState('idle');
        break;
      }
      case 'fireball': {
        if (t === 16) {
          this.spawn({ owner: side, kind: 'fireball', x: f.x + f.facing * 0.9, y: 0.85, vx: f.facing * 7.5, vy: 0, gravity: 0, r: 0.5, dmg: 11, kb: 7, knockdown: true, life: 140 });
        }
        if (t >= 38) f.setState('idle');
        break;
      }
      case 'tornado': {
        if (t < 64) {
          f.facing = opp.x >= f.x ? 1 : -1;
          f.vx = f.facing * 4.8;
          const near = Math.abs(opp.x - f.x) < HALF_W * 2 + 0.35 && Math.abs(opp.y - f.y) < 1.4;
          if (t % 9 === 0 && t > 6 && near && opp.invuln <= 0 && opp.state !== 'ko') {
            const last = t >= 54;
            this.applyHit(f, opp, {
              dmg: last ? 7 : 3.5, kb: last ? 7 : 1.2, launch: last ? 6 : 0, hitstun: 16, blockstun: 10, hitstop: last ? 8 : 3,
              knockdown: last, kind: 'tornado', heavy: last, x: (f.x + opp.x) / 2, y: f.y + 0.8,
            });
          }
        } else {
          f.setState('recover');
          f.stunFrames = 14;
        }
        break;
      }
      case 'dash': {
        // neljä ohitusta vastustajan läpi, jokainen kerran osuva
        if (t < 8) {
          f.vx = 0;
          break;
        }
        const k = t - 8, pass = Math.floor(k / 11);
        if (pass >= 4) {
          f.vx = 0;
          f.setState('recover');
          f.stunFrames = 14;
          break;
        }
        if (k % 11 === 0) f.facing = opp.x >= f.x ? 1 : -1;
        f.vx = f.facing * 21;
        const bit = 1 << pass;
        if (!(f.specialHits & bit) && Math.abs(opp.x - f.x) < HALF_W * 1.6 && Math.abs(opp.y - f.y) < 1.3 && opp.invuln <= 0 && opp.state !== 'ko') {
          f.specialHits |= bit;
          const last = pass === 3;
          this.applyHit(f, opp, {
            dmg: last ? 9 : 5, kb: last ? 7 : 1.5, launch: last ? 6 : 0, hitstun: 22, blockstun: 10, hitstop: last ? 9 : 3,
            knockdown: last, kind: 'dash', heavy: last, x: opp.x, y: opp.y + 0.8,
          });
        }
        break;
      }
      case 'leap': {
        // ilmasta alas syöksyvä tähti: kuin päällehyppy, mutta kovempi ja tainnuttava
        if (t < 6) {
          f.vy = Math.max(f.vy, 1.5);
          f.vx *= 0.8;
          break;
        }
        if (!f.grounded) {
          f.vx = Math.max(-6, Math.min(6, (opp.x - f.x) * 3));
          if (f.specialHits === 0 && f.vy <= 0 && opp.invuln <= 0 && opp.state !== 'ko') {
            const top = opp.y + (opp.state === 'knockdown' && opp.grounded ? 0.8 : BODY_H);
            if (Math.abs(f.x - opp.x) < HALF_W * 1.8 && f.y <= top + 0.3 && f.y >= top - 0.6) {
              f.specialHits = 1;
              const fall = Math.max(0, f.stompStartY - f.y + top);
              this.applyHit(f, opp, {
                dmg: 12 + Math.min(fall, 4) * 2.5, kb: 2, launch: 0, hitstun: 24, blockstun: 0, hitstop: 10, unblockable: true,
                stun: 75, kind: 'leap', heavy: true, x: opp.x, y: top,
              });
              this.emit({ t: 'shake', amount: 0.4 });
              f.setState('air');
              f.vy = 9;
              f.vx = (f.x >= opp.x ? 1 : -1) * 3;
              f.grounded = false;
              break;
            }
          }
          if (t > 150) f.setState('air');
        } else {
          // ohi pään: jysähdys maahan tainnuttaa vieressä seisovan heikommin
          this.emit({ t: 'shake', amount: 0.35 });
          this.emit({ t: 'cue', who: side, cue: 'bigland', x: f.x, y: 0 });
          if (Math.abs(opp.x - f.x) < 1.6 && opp.grounded && opp.invuln <= 0 && opp.state !== 'ko') {
            this.applyHit(f, opp, { dmg: 8, kb: 2, launch: 0, hitstun: 20, blockstun: 0, hitstop: 8, unblockable: true, stun: 55, kind: 'leap', heavy: true, x: opp.x, y: 1.0 });
          }
          f.vx = 0;
          f.setState('recover');
          f.stunFrames = 16;
        }
        break;
      }
      case 'slam': {
        if (t < 12 || t > 20) f.vx = 0;
        else f.vx = f.facing * 2.5;
        if (t === 16) {
          this.emit({ t: 'shake', amount: 0.35 });
          this.emit({ t: 'cue', who: side, cue: 'bigland', x: f.x + f.facing * 1.2, y: 0 });
          const front = f.x + f.facing * HALF_W;
          const dx = (opp.x - front) * f.facing;
          if (dx > -0.9 && dx < 1.6 + HALF_W && Math.abs(opp.y - f.y) < 1.4 && opp.invuln <= 0 && opp.state !== 'ko') {
            this.applyHit(f, opp, { dmg: 16, kb: 6, launch: 4, hitstun: 30, blockstun: 20, hitstop: 12, knockdown: true, guardMul: 3, kind: 'slam', heavy: true, x: front + f.facing * 0.6, y: f.y + 1.1 });
          }
        }
        if (t >= 38) f.setState('idle');
        break;
      }
      case 'shakedown': {
        // kauluksesta kiinni, ilmaan ja ravistelu – lopuksi tönäisy pois. Ei voi torjua.
        f.vx = 0;
        const front = f.x + f.facing * HALF_W;
        if (t === 8 && opp.invuln <= 0 && opp.hp > 0) {
          const dx = (opp.x - front) * f.facing;
          if (dx > -HALF_W && dx < 0.9 + HALF_W && Math.abs(opp.y - f.y) < 1.0) {
            if (opp.counter && opp.state === 'special') {
              // Perunan kuori kestää: vastaisku laukeaa
              this.applyHit(f, opp, { dmg: 6, kb: 2, launch: 0, hitstun: 20, blockstun: 0, hitstop: 6, unblockable: true, kind: 'shakedown', heavy: false, x: front, y: f.y + 1 });
            } else {
              f.holding = true;
              opp.setState('hitstun');
              opp.stunFrames = 10;
              opp.attack = null;
              opp.combo = 0;
              const meter = opp.meter, stam = opp.stamina * 0.5;
              opp.meter = 0;
              f.meter = Math.min(MAX_METER, f.meter + meter * 0.6);
              opp.stamina = Math.max(0, opp.stamina - stam);
              f.stamina = Math.min(MAX_STAMINA, f.stamina + stam);
              this.emit({ t: 'cue', who: side, cue: 'grab', x: front, y: f.y + 1.1 });
              this.emit({ t: 'fxText', x: opp.x, y: opp.y + 2.2, text: 'HIT MED JULSTÄMNINGEN!', color: '#fecb00' });
            }
          }
        }
        if (f.holding) {
          if (opp.hp <= 0 || opp.state !== 'hitstun') f.holding = false;
          else {
            // pidetään kiinni edessä ilmassa ja ravistellaan
            const shake = Math.sin(t * 1.7);
            opp.x = Math.max(-ARENA_HALF + HALF_W, Math.min(ARENA_HALF - HALF_W, f.x + f.facing * (HALF_W * 2 + 0.05) + shake * 0.16));
            opp.y = f.y + 0.4 + Math.abs(shake) * 0.22;
            opp.vx = 0;
            opp.vy = 0;
            opp.grounded = false;
            opp.facing = f.x >= opp.x ? 1 : -1;
            opp.stunFrames = opp.stateTime + 8;
            if (t === 16 || t === 24 || t === 32 || t === 40) {
              this.applyHit(f, opp, { dmg: 2.5, kb: 0, launch: 0, hitstun: 10, blockstun: 0, hitstop: 2, unblockable: true, kind: 'shakedown', heavy: false, x: opp.x, y: opp.y + 1 });
              opp.vx = 0;
            }
            if (t === 48) {
              f.holding = false;
              this.applyHit(f, opp, { dmg: 10, kb: 9, launch: 6, hitstun: 30, blockstun: 0, hitstop: 12, knockdown: true, unblockable: true, kind: 'shakedown', heavy: true, x: opp.x, y: opp.y + 1 });
              this.emit({ t: 'shake', amount: 0.3 });
            }
          }
        }
        // ohi mennyt nappaus jättää kiusaajan hölmistyneenä paikalleen; onnistunut päättyy tönäisyyn
        if (t >= 58) f.setState('idle');
        break;
      }
      case 'taunt': {
        f.vx = 0;
        if (t === 14) {
          this.spawn({ owner: side, kind: 'taunt', x: f.x + f.facing * 0.9, y: 1.15, vx: f.facing * 7.5, vy: 0, gravity: 0, r: 0.42, dmg: 3, kb: 0.5, knockdown: false, life: 120, tease: 240 });
        }
        if (t >= 30) f.setState('idle');
        break;
      }
      case 'stain': {
        // punajuuriliemi vyöryy lattiaa pitkin eteenpäin
        f.vx = 0;
        if (t === 12) {
          this.spawn({ owner: side, kind: 'beet', x: f.x + f.facing * 0.9, y: 0.15, vx: f.facing * 11, vy: 0, gravity: 0, r: 0.5, dmg: 12, kb: 2.5, knockdown: false, life: 110, stain: 300 });
        }
        if (t >= 30) f.setState('idle');
        break;
      }
      case 'hook': {
        f.vx = 0;
        if (t === 8) {
          this.spawn({ owner: side, kind: 'root', x: f.x + f.facing * 0.9, y: 0.95, vx: f.facing * 16, vy: 0, gravity: 0, r: 0.3, dmg: 8, kb: 0, knockdown: false, life: 26, pull: true });
        }
        if (t >= 28) f.setState('idle');
        break;
      }
      case 'school': {
        // silakkaparvi: kuusi kalaa eri korkeuksilla takaa ohi
        f.vx = 0;
        const heights = [0.45, 1.3, 2.05, 0.45, 1.3, 2.05];
        if (t >= 10 && t <= 45 && (t - 10) % 7 === 0) {
          const i = (t - 10) / 7;
          this.spawn({ owner: side, kind: 'fish', x: f.x - f.facing * 0.6, y: heights[i], vx: f.facing * 11, vy: 0, gravity: 0, r: 0.3, dmg: 7, kb: 1.5, knockdown: i === 5, life: 100 });
        }
        if (t >= 52) f.setState('idle');
        break;
      }
      case 'salt': {
        f.vx = 0;
        if (t === 8) {
          this.emit({ t: 'cue', who: side, cue: 'saltspray', x: f.x + f.facing * 1.3, y: 1.0 });
          const front = f.x + f.facing * HALF_W;
          const dx = (opp.x - front) * f.facing;
          if (dx > -HALF_W && dx < 1.9 + HALF_W && Math.abs(opp.y - f.y) < 1.6 && opp.invuln <= 0 && opp.state !== 'ko') {
            this.applyHit(f, opp, { dmg: 8, kb: 2, launch: 0, hitstun: 22, blockstun: 12, hitstop: 5, staminaDrain: 45, kind: 'salt', heavy: false, x: front + f.facing * 0.8, y: f.y + 1.0 });
            this.emit({ t: 'fxText', x: opp.x, y: opp.y + 2.1, text: 'SUOLAA!', color: '#e8f4ff' });
          }
        }
        if (t >= 26) f.setState('idle');
        break;
      }
      case 'swap': {
        // nopea lyönti; osuessa tai torjuttuna laatikot vaihtavat paikkaa
        f.vx = 0;
        if (t === 5 && opp.invuln <= 0 && opp.state !== 'ko') {
          const front = f.x + f.facing * HALF_W;
          const dx = (opp.x - front) * f.facing;
          if (dx > -HALF_W && dx < 1.05 + HALF_W && Math.abs(opp.y - f.y) < 1.2) {
            const countered = opp.counter && opp.state === 'special';
            this.applyHit(f, opp, { dmg: 13.5, kb: 3, launch: 0, hitstun: 26, blockstun: 14, hitstop: 7, kind: 'swap', heavy: true, x: front + f.facing * 0.5, y: f.y + 0.9 });
            if (!countered && f.state === 'special') {
              const ax = f.x, bx = opp.x;
              this.emit({ t: 'swapped', a: side, x0: ax, x1: bx });
              f.x = bx;
              opp.x = ax;
              // vastustaja jää selkä Porkkanaan päin, kunnes ehtii kääntyä
              f.facing = (opp.x >= f.x ? 1 : -1);
              opp.vx = -opp.vx;
            }
          }
        }
        if (t >= 20) f.setState('idle');
        break;
      }
      case 'counter': {
        f.vx = 0;
        f.counter = t >= 3 && t < 48;
        if (t >= 48) {
          f.setState('recover');
          f.stunFrames = 18;
        }
        break;
      }
      case 'ketchup': {
        if (t === 10) {
          this.spawn({ owner: side, kind: 'ketchup', x: f.x + f.facing * 0.9, y: 1.0, vx: f.facing * 12, vy: 0.5, gravity: 2, r: 0.3, dmg: 9, kb: 3, knockdown: false, life: 90, drain: 35 });
        }
        if (t >= 26) f.setState('idle');
        break;
      }
      case 'uppercut': {
        f.vx = 0;
        f.armor = t >= 4 && t < 18;
        if (t >= 6 && t <= 16 && f.specialHits === 0 && opp.invuln <= 0 && opp.state !== 'ko') {
          const front = f.x + f.facing * HALF_W;
          const dx = (opp.x - front) * f.facing;
          if (dx > -1.0 && dx < 1.3 && opp.y < f.y + 3.4 && opp.y + BODY_H > f.y + 0.6) {
            f.specialHits = 1;
            this.applyHit(f, opp, {
              dmg: opp.grounded ? 11 : 15, kb: 4, launch: 10, hitstun: 30, blockstun: 14, hitstop: 10, knockdown: true,
              kind: 'uppercut', heavy: true, x: front + f.facing * 0.4, y: Math.max(f.y + 1.2, opp.y + 0.6),
            });
          }
        }
        if (t >= 34) {
          f.setState('recover');
          f.stunFrames = 8;
        }
        break;
      }
      case 'stew': {
        f.vx = 0;
        if (t >= 6 && t < 76) {
          f.hp = Math.min(f.maxHp, f.hp + 0.35);
          f.bruise = Math.max(0, f.bruise - 0.002);
          if (t % 15 === 0) this.emit({ t: 'heal', who: side, x: f.x, y: f.y + 1.7 });
        }
        if (t >= 80) f.setState('idle');
        break;
      }
      case 'jam': {
        f.vx = 0;
        if (t === 12) {
          for (const p of this.projectiles) if (p.kind === 'jam' && p.owner === side) p.dead = true;
          const x = Math.max(-ARENA_HALF + 0.8, Math.min(ARENA_HALF - 0.8, f.x + f.facing * 2.4));
          this.spawn({ owner: side, kind: 'jam', x, y: 0.02, vx: 0, vy: 0, gravity: 0, r: 0.75, dmg: 5, kb: 1, knockdown: false, life: 360, slow: 100 });
        }
        if (t >= 26) f.setState('idle');
        break;
      }
      case 'mash': {
        if (t === 18) {
          // kaari, joka laskeutuu vastustajan kohdalle (lentoaika ~1,1 s)
          const x0 = f.x + f.facing * 0.7, y0 = 1.6, vy = 7.5, g = 15;
          const T = (vy + Math.sqrt(vy * vy + 2 * g * (y0 - 0.75))) / g;
          const lead = opp.vx * T * 0.5;
          const vx = Math.max(-8.5, Math.min(8.5, (opp.x + lead - x0) / T));
          this.spawn({ owner: side, kind: 'mash', x: x0, y: y0, vx: Math.abs(vx) < 1.5 ? f.facing * 1.5 : vx, vy, gravity: g, r: 0.55, dmg: 15, kb: 2.5, knockdown: false, life: 150, slow: 130 });
        }
        if (t >= 40) f.setState('idle');
        break;
      }
      case 'cloud': {
        if (t === 16) {
          this.spawn({ owner: side, kind: 'cloud', x: f.x + f.facing * 1.4, y: 0.85, vx: f.facing * 2.2, vy: 0, gravity: 0, r: 1.05, dmg: 2.7, kb: 0, knockdown: false, life: 360 });
        }
        if (t >= 34) f.setState('idle');
        break;
      }
      case 'raisins': {
        if (t === 14) {
          for (let i = 0; i < 9; i++) {
            this.spawn({
              owner: side, kind: 'raisin', x: opp.x + (i - 4) * 0.42 + (Math.random() - 0.5) * 0.3,
              y: 6.5 + i * 0.55 + Math.random() * 0.6, vx: 0, vy: -2, gravity: 16, r: 0.22, dmg: 2.5, kb: 1.2, knockdown: false, life: 120,
            });
          }
        }
        if (t >= 36) f.setState('idle');
        break;
      }
    }
  }

  /** kaalipilven katku: ei keskeytä, kalvaa kestävyyttä ja Mehevyyttä */
  private poison(att: Fighter, def: Fighter, p: Projectile): void {
    const dmg = p.dmg * att.stats.dmgMul * att.dmgScale;
    def.hp = Math.max(0, def.hp - dmg);
    def.stamina = Math.max(0, def.stamina - 7);
    def.bruise = Math.min(1, def.bruise + dmg / def.maxHp);
    def.lastHitKind = 'cloud';
    def.lastHitFrame = this.frame;
    att.gainMeter(dmg * 0.4);
    if (def.expression !== 'ko') def.setExpr('hurt', 14);
    this.emit({ t: 'poison', victim: def.side, x: def.x, y: def.y + 1.2 });
    if (def.hp <= 0) {
      const dir = (Math.sign(def.x - p.x) || 1) as 1 | -1;
      def.setState('ko');
      def.setExpr('ko', 9999);
      def.vx = dir * 4;
      def.vy = 6;
      def.grounded = false;
    }
  }

  private updateProjectiles(): void {
    for (const p of this.projectiles) {
      if (p.dead) continue;
      p.age++;
      if (p.kind === 'jam') {
        // hilloansa odottaa lattialla
        if (p.age > p.life) {
          p.dead = true;
          continue;
        }
        const tgt = this.f[p.owner === 0 ? 1 : 0];
        if (tgt.invuln > 0 || tgt.state === 'ko' || !tgt.grounded || this.phase !== 'fight') continue;
        if (Math.abs(tgt.x - p.x) < p.r + HALF_W * 0.6) {
          p.dead = true;
          this.applyHit(this.f[p.owner], tgt, { dmg: p.dmg, kb: 1, launch: 0, hitstun: 18, blockstun: 0, hitstop: 5, unblockable: true, kind: 'jam', heavy: false, x: tgt.x, y: 0.4, slow: p.slow });
          this.emit({ t: 'projDie', kind: p.kind, x: p.x, y: 0.1 });
        }
        continue;
      }
      if (p.kind === 'cloud') {
        const tgt = this.f[p.owner === 0 ? 1 : 0];
        // pilvi hiipii hitaasti kohti vastustajaa, mutta karkuun pääsee kävelemällä
        p.vx = Math.max(-2.1, Math.min(2.1, p.vx + Math.sign(tgt.x - p.x) * 0.04));
        p.x = Math.max(-8, Math.min(8, p.x + p.vx * DT));
        p.y = 0.85 + Math.sin(p.age * 0.05) * 0.12;
        if (p.age > p.life) p.dead = true;
        if (p.dead || tgt.state === 'ko' || tgt.invuln > 0 || this.phase !== 'fight') continue;
        const inside = Math.abs(tgt.x - p.x) < p.r + HALF_W * 0.5 && tgt.y < 2.2;
        if (inside && p.age % 12 === 0) this.poison(this.f[p.owner], tgt, p);
        continue;
      }
      p.vy -= p.gravity * DT;
      p.x += p.vx * DT;
      p.y += p.vy * DT;
      if (p.age > p.life || Math.abs(p.x) > 9) p.dead = true;
      if (p.y < 0 && p.kind !== 'shockwave') {
        p.dead = true;
        this.emit({ t: 'projDie', kind: p.kind, x: p.x, y: 0 });
        continue;
      }
      if (p.dead) continue;
      const tgt = this.f[p.owner === 0 ? 1 : 0];
      const att = this.f[p.owner];
      if (tgt.invuln > 0 || tgt.state === 'ko') continue;
      if ((p.kind === 'shockwave' || p.kind === 'beet') && tgt.y > 0.35) continue;
      const hb = this.hurtbox(tgt);
      const cx = Math.max(hb.x0, Math.min(p.x, hb.x1));
      const cy = Math.max(hb.y0, Math.min(p.y, hb.y1));
      if ((cx - p.x) ** 2 + (cy - p.y) ** 2 > p.r * p.r) continue;
      p.dead = true;
      this.applyHit(att, tgt, {
        dmg: p.dmg, kb: p.kb, launch: p.knockdown ? 5 : 0, hitstun: 20, blockstun: 12, hitstop: p.knockdown ? 9 : 4,
        knockdown: p.knockdown, kind: p.kind, heavy: p.knockdown || p.kind === 'mash', x: p.x, y: p.y, slow: p.slow, drain: p.drain, stain: p.stain,
      });
      // härnäys: sanat sattuvat torjuttunakin
      if (p.tease && tgt.hp > 0) {
        tgt.teased = Math.max(tgt.teased, p.tease);
        this.emit({ t: 'fxText', x: tgt.x, y: tgt.y + 2.1, text: 'MOBBAD!', color: '#5aa0ff' });
      }
      // juurikoukku nykäisee kohteen eteen (ei torjuttuna)
      if (p.pull && tgt.hp > 0 && tgt.state !== 'blockstun' && tgt.state !== 'dizzy') {
        const nx = att.x + att.facing * (HALF_W * 2 + 0.15);
        tgt.x = Math.max(-ARENA_HALF + HALF_W, Math.min(ARENA_HALF - HALF_W, nx));
        tgt.vx = 0;
        tgt.facing = att.x >= tgt.x ? 1 : -1;
        if (tgt.state === 'hitstun') tgt.stunFrames = 34; // aikaa jatkoiskulle
        this.emit({ t: 'fxText', x: tgt.x, y: tgt.y + 2.1, text: 'NYKÄS!', color: '#e0407e' });
      }
      this.emit({ t: 'projDie', kind: p.kind, x: p.x, y: p.y });
    }
    // vastakkaiset ammukset kumoavat toisensa
    const live = this.projectiles.filter((p) => !p.dead && p.kind !== 'raisin' && p.kind !== 'shockwave' && p.kind !== 'cloud' && p.kind !== 'jam' && p.kind !== 'beet' && p.kind !== 'fish');
    for (let i = 0; i < live.length; i++) {
      for (let j = i + 1; j < live.length; j++) {
        const p = live[i], q = live[j];
        if (p.owner === q.owner || p.dead || q.dead) continue;
        if ((p.x - q.x) ** 2 + (p.y - q.y) ** 2 < (p.r + q.r) ** 2) {
          if (p.kind === 'fireball' && q.kind === 'carrot') q.dead = true;
          else if (q.kind === 'fireball' && p.kind === 'carrot') p.dead = true;
          else {
            p.dead = true;
            q.dead = true;
          }
          this.emit({ t: 'projDie', kind: p.kind, x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 });
        }
      }
    }
    this.projectiles = this.projectiles.filter((p) => !p.dead);
  }

  private checkRoundEnd(): void {
    const [a, b] = this.f;
    if (!a.alive || !b.alive) {
      this.phase = 'ko';
      this.phaseTime = 0;
      if (!a.alive && !b.alive) {
        this.winner = -1;
        this.emit({ t: 'announce', text: 'TUPLATYRMÄYS!', style: 'ko' });
      } else {
        this.winner = a.alive ? 0 : 1;
        const loser = a.alive ? 1 : 0;
        this.emit({ t: 'ko', loser, special: SPECIAL_HIT_KINDS.has(this.f[loser].lastHitKind) });
        this.emit({ t: 'announce', text: 'TYRMÄYS!', style: 'ko' });
      }
      return;
    }
    if (this.timer <= 0) {
      this.phase = 'timeup';
      this.phaseTime = 0;
      const ra = a.hp / a.maxHp, rb = b.hp / b.maxHp;
      this.winner = Math.abs(ra - rb) < 0.001 ? -1 : ra > rb ? 0 : 1;
      this.emit({ t: 'announce', text: 'AIKA LOPPUI!', style: 'ko' });
      for (const f of this.f) if (f.actionable) f.setState('idle');
    }
  }

  private endRound(): void {
    this.phase = 'roundEnd';
    this.phaseTime = 0;
    const w = this.winner;
    if (w !== -1) this.f[w].wins++;
    this.emit({ t: 'roundOver', winner: w });
    if (w !== -1) {
      const wf = this.f[w];
      const perfect = wf.hp >= wf.maxHp;
      this.emit({ t: 'announce', text: perfect ? 'TÄYDELLINEN!' : `${wf.def.name.toUpperCase()} VOITTAA`, sub: perfect ? `${wf.def.name} ei saanut naarmuakaan` : undefined, style: 'win' });
    } else {
      this.emit({ t: 'announce', text: 'TASAPELI', style: 'win' });
    }
    this.winner = -1;
  }

  /** meter täynnä -> UI näyttää vihjeen */
  specialReady(i: 0 | 1): boolean {
    return this.f[i].meter >= MAX_METER;
  }

  get attackSpecs() {
    return ATTACKS;
  }
}
