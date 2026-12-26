import * as THREE from 'three';
import { audio } from './audio/engine';
import { music } from './audio/music';
import { announce, announcerAvailable, setAnnouncer, sfx } from './audio/sfx';
import { consumePresses, emptyInput, onKey, padMenuPresses, pollPads, readInput, type InputFrame } from './core/input';
import { params } from './core/params';
import { detectQuality, type Quality } from './core/quality';
import { award, persist, save, trophyOf, unlock } from './core/storage';
import { AI } from './game/ai';
import { BASE_ROSTER, CHARACTERS, ROSTER, type CharId } from './game/characters';
import { DT, Fighter } from './game/fighter';
import { ROUND_TIME, Match, type GameEvent } from './game/match';
import { ARENAS, createArena, type Arena, type ArenaId } from './render/arenas';
import { FighterView } from './render/fighterModel';
import { FX } from './render/fx';
import { Stage } from './render/stage';
import { clearBanner, esc, portrait, showBanner, statBar } from './ui/dom';
import { Hud } from './ui/hud';

type Screen = 'title' | 'cup' | 'howto' | 'settings' | 'select' | 'arena' | 'ladder' | 'challenger' | 'fight' | 'pause' | 'result' | 'unlock' | 'ending';
type Mode = 'solo' | 'versus' | 'demo';
type Cup = 'joulu' | 'parhain';
const CUP_NAME: Record<Cup, string> = { joulu: 'Joululaatikko-cup', parhain: 'Laatikoista parhain -cup' };
type Scheme = 'p1' | 'p2' | 'solo';

interface Rung {
  id: CharId;
  level: number;
  arena: ArenaId;
  challenger?: boolean;
  /** ehdolla ilmestynyt salainen haastaja */
  secret?: boolean;
  boss?: boolean;
  /** cupin viimeinen ottelu */
  final?: boolean;
  shadow?: boolean;
  done?: boolean;
  skipped?: boolean;
}

interface Preview {
  f: Fighter;
  v: FighterView;
}

const ARENA_ORDER: ArenaId[] = ['poyta', 'uuni', 'piha'];
const NUM_WORDS = ['nolla', 'yksi', 'kaksi', 'kolme', 'neljä', 'viisi', 'kuusi'];

const SOLO_HINT = '<kbd>←</kbd><kbd>→</kbd> liiku · <kbd>↑</kbd> hyppää · <kbd>↓</kbd> puolusta · <kbd>Z</kbd> lyönti · <kbd>X</kbd> raskas · <kbd>C</kbd> erikoislyönti · <kbd>↓</kbd>+<kbd>C</kbd> erikoisisku · ilmassa <kbd>X</kbd> = päällehyppy';
const VS_HINT = 'P1: <kbd>WASD</kbd> + <kbd>F</kbd><kbd>G</kbd><kbd>H</kbd> &nbsp;·&nbsp; P2: <kbd>nuolet</kbd> + <kbd>,</kbd><kbd>.</kbd><kbd>-</kbd>';

function shuffle<T>(a: T[]): T[] {
  const r = [...a];
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
}

function pick<T>(a: T[]): T {
  return a[Math.floor(Math.random() * a.length)];
}

export class Game {
  readonly quality: Quality;
  readonly stage: Stage;
  private arena: Arena | null = null;
  private arenaId: ArenaId | null = null;
  private fx: FX;
  private match: Match | null = null;
  private views: (FighterView | null)[] = [null, null];
  private ais: (AI | null)[] = [null, null];
  private humans: (Scheme | null)[] = [null, null];
  private mode: Mode = 'demo';
  private screen: Screen = 'title';
  private paused = false;
  private ui = document.getElementById('ui')!;
  private hud = new Hud();
  private keyHandler: ((code: string) => void) | null = null;
  private previews: Preview[] = [];
  private acc = 0;
  private time = 0;
  private last = performance.now();
  private lastSecond = -1;
  private hintShown = false;
  private fpsFrames = 0;
  private fpsT = 0;
  fps = 0;

  // valinnat
  private sel: [number, number] = [0, 1];
  private confirmed: [boolean, boolean] = [false, false];
  private chars: [CharId, CharId] = ['lanttu', 'peruna'];
  private ladder: Rung[] = [];
  /** käynnissä oleva yksinpelin cup */
  private cup: Cup = 'joulu';
  private ladderIdx = 0;
  /** salaiset haastajat: jo tällä pelikerralla ilmestyneet ja odottamassa olevat */
  private secretSeen = new Set<CharId>();
  private secretPending: CharId[] = [];
  /** peräkkäiset ottelut voitettuna ilman hävittyä erää */
  private flawlessStreak = 0;
  /** pelaajan torjunnat tässä ottelussa (Silakan ehto) */
  private blocksThisMatch = 0;
  /** erät tässä ottelussa ja hävisikö pelaaja ensimmäisen (Janssonin ehto) */
  private roundsThisMatch = 0;
  private lostFirstRound = false;
  private vsArena: ArenaId | 'random' = 'random';
  private resultTimer = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.quality = detectQuality();
    this.stage = new Stage(canvas, this.quality);
    this.fx = new FX(this.quality.particles);
    this.stage.scene.add(this.fx.group);
    audio.setVolumes(save.musicVol, save.sfxVol);
    audio.setMuted(params.mute);
    // Aloitusruudun painallus avaa äänet eikä valitse valikosta mitään (capture ennen muita kuuntelijoita)
    const gesture = (e: Event) => {
      if (!params.mute) audio.ensure();
      if (this.splash) {
        e.stopImmediatePropagation();
        e.preventDefault();
        this.hideSplash();
      }
    };
    window.addEventListener('keydown', gesture, true);
    window.addEventListener('pointerdown', gesture, true);
    onKey((code) => this.onKey(code));
    this.exposeDebug();
  }

  private splash: HTMLElement | null = null;

  /** Yritetään soittaa heti; jos selain estää, näytetään "paina mitä tahansa" -ruutu. */
  private tryAutoplay(): void {
    if (params.mute) return;
    audio.ensure();
    const ctx = audio.ctx;
    if (!ctx) return;
    // jotkin selaimet päästävät resume():n läpi ilman elettä (esim. sallitut sivustot)
    void ctx.resume().catch(() => undefined);
    setTimeout(() => {
      if ((ctx.state === 'running' && params.debug !== 'splash') || this.screen !== 'title') return;
      const el = document.createElement('div');
      el.id = 'splash';
      el.innerHTML = `<div class="press">Paina mitä tahansa näppäintä tai klikkaa</div><div class="hint">♪ ja joulumusiikki alkaa</div>`;
      document.body.appendChild(el);
      this.splash = el;
    }, 250);
  }

  private hideSplash(): void {
    const el = this.splash;
    if (!el) return;
    this.splash = null;
    sfx.bell();
    el.classList.add('out');
    setTimeout(() => el.remove(), 500);
  }

  // ───────────────────────── käynnistys ─────────────────────────

  boot(): void {
    const sc = params.scene;
    if (sc === 'fight') {
      const p1 = (ROSTER.includes(params.p1 as CharId) ? params.p1 : 'lanttu') as CharId;
      const p2 = (ROSTER.includes(params.p2 as CharId) ? params.p2 : 'maksa') as CharId;
      const ar = (ARENA_ORDER.includes(params.arena as ArenaId) ? params.arena : 'poyta') as ArenaId;
      this.mode = 'versus';
      this.chars = [p1, p2];
      this.startFight({ p1, p2, arena: ar, cpu: [params.cpu2, true], levels: [3, 3], boss: p2 === 'maksa', label: 'Testi' });
    } else if (sc === 'select') this.showSelect(params.p2 === 'vs' ? 'versus' : 'solo');
    else if (sc === 'ending') {
      this.chars = [(params.p1 as CharId) || 'lanttu', 'peruna'];
      this.showEnding();
    } else if (sc === 'howto') {
      this.showTitle();
      this.showHowto();
    } else if (sc === 'settings') {
      this.showTitle();
      this.showSettings();
    } else this.showTitle();

    requestAnimationFrame((t) => this.frame(t));
    this.tryAutoplay();
    if (params.advance > 0) for (let i = 0; i < params.advance; i++) this.stepMatch();
    setTimeout(() => {
      const l = document.getElementById('loading');
      if (l) {
        l.style.opacity = '0';
        setTimeout(() => l.remove(), 600);
      }
    }, 100);
  }

  // ───────────────────────── silmukka ─────────────────────────

  private frameErrors = 0;

  private frame(now: number): void {
    requestAnimationFrame((t) => this.frame(t));
    try {
      this.frameInner(now);
    } catch (err) {
      if (this.frameErrors++ < 3) console.error(err);
      this.last = now;
      this.stage.render();
    }
  }

  private frameInner(now: number): void {
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    this.time += dt;
    this.fpsFrames++;
    this.fpsT += dt;
    if (this.fpsT >= 1) {
      this.fps = Math.round(this.fpsFrames / this.fpsT);
      this.fpsFrames = 0;
      this.fpsT = 0;
    }
    pollPads();
    for (const code of padMenuPresses()) this.onKey(code);

    const running = this.match && !this.paused && (this.screen === 'fight' || this.mode === 'demo' || this.screen === 'result' || this.screen === 'unlock');
    if (running && this.match) {
      this.acc += dt * this.match.timeScale;
      let steps = 0;
      while (this.acc >= DT && steps < 6) {
        this.stepMatch();
        this.acc -= DT;
        steps++;
      }
      if (steps === 6) this.acc = 0;
    } else consumePresses();

    const m = this.match;
    if (m) {
      for (let i = 0; i < 2; i++) this.views[i]?.update(m.f[i], dt, this.time, 0.6);
      this.fx.syncProjectiles(m.projectiles, dt, this.time);
      this.stage.fx = [m.f[0].x, m.f[1].x];
      this.stage.fy = [m.f[0].y, m.f[1].y];
      if (this.screen === 'fight' || this.screen === 'pause') this.hud.update(m);
      // savuava laatikko kun kestävyys vähissä
      for (const f of m.f) if (f.hp < f.maxHp * 0.3 && f.hp > 0 && Math.random() < dt * 4) this.fx.steam(f.x, f.y + 1.5);
      // Salamaryntäyksen jälkikuvat ja Imelletyn kuoren hehku
      for (let i = 0; i < 2; i++) {
        const f = m.f[i];
        if (f.state === 'special' && f.activeSpecial === 'dash' && f.stateTime >= 8) this.fx.puff(f.x, f.y + 0.8, 0, f.def.food.base, 1.3, 0, 0.22);
        if (f.counter) this.views[i]?.setFlash(0xffd35a, 0.35);
      }
      // punajuuren värjäämä hehkuu purppuraa
      for (let i = 0; i < 2; i++) if (m.f[i].stained > 0 && Math.random() < dt * 20) this.views[i]?.setFlash(0xb0205a, 0.3);
      // kiusattu nuokkuu sinisenä
      for (let i = 0; i < 2; i++) if (m.f[i].teased > 0 && Math.random() < dt * 14) this.views[i]?.setFlash(0x3a6ad0, 0.25);
      // soseen liimaama: valuvaa sosetta jaloissa
      for (const f of m.f) if (f.slow > 0 && Math.random() < dt * 14) this.fx.puff(f.x + (Math.random() - 0.5) * 1.2, f.y + 0.25 + Math.random() * 0.5, 0.5, 0xf7ecc8, 0.3, -0.4, 0.6);
      if (this.mode !== 'demo' && this.screen === 'fight') {
        const tense = m.f.some((f) => f.hp < f.maxHp * 0.3) || (m.f[0].wins === 1 && m.f[1].wins === 1);
        music.setIntensity(tense ? 1 : 0);
      }
    }
    for (const p of this.previews) {
      if (!p) continue;
      p.f.stateTime++;
      p.v.update(p.f, dt, this.time, 1);
    }
    this.fx.update(dt);
    this.arena?.update(dt, this.time);
    this.stage.updateCamera(dt, this.time);
    this.stage.render();
  }

  private stepMatch(): void {
    const m = this.match;
    if (!m) return;
    const inputs: InputFrame[] = [0, 1].map((i) => {
      const hum = this.humans[i];
      if (hum) return readInput(hum, i);
      const ai = this.ais[i];
      if (ai) return ai.think(m.f[i], m.f[1 - i], m);
      return emptyInput();
    });
    consumePresses();
    m.step([inputs[0], inputs[1]]);
    const evs = m.events;
    m.events = [];
    for (const e of evs) this.handleEvent(e);
    if (m.phase === 'fight' && this.mode !== 'demo') {
      const secs = Math.ceil(m.timer / 60);
      if (secs !== this.lastSecond) {
        if (secs <= 10 && secs > 0) sfx.tick();
        if (secs === 0) sfx.ding();
        this.lastSecond = secs;
      }
    }
  }

  private colorsOf(i: number): number[] {
    const d = this.match!.f[i].def.food;
    return [d.base, d.light, d.crust, d.dark];
  }

  private handleEvent(e: GameEvent): void {
    const m = this.match!;
    const demo = this.mode === 'demo';
    switch (e.t) {
      case 'fxText':
        this.fx.popText(e.x, e.y, 'custom', e.text, e.color);
        break;
      case 'swapped':
        for (const x of [e.x0, e.x1]) this.fx.puff(x, 0.9, 0.2, 0xffa060, 1.4, 0.4, 0.35, true);
        this.fx.popText((e.x0 + e.x1) / 2, 2.2, 'custom', 'VIUH!', '#ffa060');
        break;
      case 'counter':
        this.fx.popText(e.x, e.y + 0.8, 'custom', 'VASTAISKU!', '#ffd35a');
        this.fx.sparks(e.x, e.y, 0xffe08a, 16);
        this.views[e.who]?.setFlash(0xffd35a, 1);
        if (!demo) sfx.block();
        break;
      case 'stunned':
        this.fx.popText(e.x, e.y, 'custom', 'TAINNUKSISSA!', '#ffe14d');
        break;
      case 'heal':
        this.fx.popText(e.x + (Math.random() - 0.5) * 0.4, e.y, 'custom', '+', '#8fe07a');
        this.fx.steam(e.x, e.y - 0.2);
        break;
      case 'poison':
        this.fx.puff(e.x + (Math.random() - 0.5) * 0.6, e.y, 0.4, 0x9fb850, 0.7, 0.8, 0.8);
        if (Math.random() < 0.3) this.fx.popText(e.x, e.y + 0.4, 'custom', pick(['KÖH!', 'HYI!', 'KATKU!']), '#c8e070');
        if (!demo) sfx.cough();
        break;
      case 'slowed':
        this.fx.popText(e.x, e.y + 0.3, 'custom', 'LIIMAA!', '#fff3d0');
        this.fx.crumbBurst(e.x, 1.2, 0, [0xf7ecc8, 0xfbf0cf, 0x7a4428], 20, 1.1);
        if (!demo) sfx.splat();
        break;
      case 'hit': {
        const att = m.f[e.attacker], vic = m.f[e.victim];
        this.views[e.victim]?.setFlash(0xffffff, 1);
        const dir = Math.sign(vic.x - att.x) || 1;
        this.fx.crumbBurst(e.x, e.y, dir, this.colorsOf(e.victim), e.heavy ? 24 : 10, e.heavy ? 1.3 : 1);
        this.fx.sparks(e.x, e.y, 0xffe08a, e.heavy ? 8 : 4);
        if (e.kind === 'air') this.fx.popText(e.x, e.y, 'custom', 'ILMAOSUMA!', '#7fd8ff');
        else if (!demo || Math.random() < 0.5) this.fx.popText(e.x, e.y, e.heavy ? 'heavy' : 'light', undefined, undefined, att.def.id === 'jansson');
        if (!demo && this.mode === 'solo' && e.attacker === 0 && e.combo >= 6) this.triggerSecret('punajuuri');
        if (!demo) {
          sfx.hit(e.heavy, 0.85 + Math.random() * 0.3);
          if (e.combo >= 3) this.hud.combo(e.attacker, e.combo, att.def.id === 'jansson');
        }
        break;
      }
      case 'block':
        if (!demo && this.mode === 'solo' && e.victim === 0 && ++this.blocksThisMatch >= 10) this.triggerSecret('silakka');
        this.fx.sparks(e.x, e.y, 0x9fd0ff, 5);
        this.fx.popText(e.x, e.y, 'block', undefined, undefined, m.f[e.victim].def.id === 'jansson');
        if (!demo) sfx.block();
        break;
      case 'guardbreak':
        this.fx.popText(m.f[e.who].x, 1.8, 'custom', 'LÄSSÄHTI!', '#ff8a5a');
        this.fx.crumbBurst(m.f[e.who].x, 1.2, 0, this.colorsOf(e.who), 30, 1.4);
        if (!demo) sfx.guardBreak();
        break;
      case 'tired':
        this.fx.popText(m.f[e.who].x, 1.9, 'custom', 'KUIVA!', '#ffb13a');
        if (!demo) sfx.tired();
        break;
      case 'cue':
        this.handleCue(e.cue, e.x, e.who, demo);
        break;
      case 'special': {
        const f = m.f[e.who];
        this.views[e.who]?.setFlash(0xffcc55, 1);
        this.fx.sparks(f.x, 1.2, 0xffd35a, 14);
        // Jansson huutaa ruotsiksi erikoisiskun nimen sijaan
        const svShout = f.def.id === 'jansson' ? (f.spec2 ? 'HAHA, TÖNT!' : 'KOM HIT DU!') : null;
        this.fx.popText(f.x, 2.2, 'custom', svShout ?? (f.spec2 ? f.def.special2.name : f.def.special.name).toUpperCase(), f.spec2 ? '#ffb13a' : '#ffd35a');
        this.stage.setBloom(1.4);
        setTimeout(() => this.stage.setBloom(this.arena?.bloom ?? 0.6), 500);
        if (!demo) sfx.special(f.activeSpecial);
        break;
      }
      case 'spawn':
        if (e.kind === 'shockwave') {
          this.fx.shockwave(e.x);
          this.fx.dust(e.x, 10, this.arena?.dust);
        }
        break;
      case 'projDie':
        this.fx.sparks(e.x, e.y, e.kind === 'fireball' ? 0xff7a20 : 0xffe0a0, e.kind === 'fireball' ? 12 : 3);
        if (e.kind === 'mash') this.fx.crumbBurst(e.x, Math.max(0.1, e.y), 0, [0xf7ecc8, 0xfbf0cf, 0x7a4428], 16, 0.9);
        if (!demo) sfx.projectileDie(e.kind);
        break;
      case 'shake':
        this.stage.addShake(e.amount);
        break;
      case 'announce':
        if (!demo) {
          showBanner(e.text, e.style, e.sub ?? '', e.style === 'fight' ? 800 : e.style === 'round' ? 1100 : 1600);
          announce(this.speakable(e.text));
        }
        break;
      case 'ko':
        if (!demo && e.special && this.mode === 'solo' && e.loser === 1) this.triggerSecret('lihaperuna');
        this.stage.koX = m.f[e.loser].x;
        this.stage.setMode('ko');
        if (!demo) sfx.ko();
        break;
      case 'roundStart':
        this.fx.clear();
        for (let i = 0; i < 2; i++) this.views[i]?.pos.set(m.f[i].x, 0, 0);
        this.stage.setMode('intro');
        this.lastSecond = -1;
        break;
      case 'fight':
        this.stage.setMode('fight');
        break;
      case 'roundOver':
        if (!demo && this.mode === 'solo' && e.winner === 0 && m.f[0].hp >= m.f[0].maxHp * 0.9) this.triggerSecret('kaali');
        if (!demo && this.roundsThisMatch++ === 0) this.lostFirstRound = e.winner === 1;
        if (e.winner !== -1) {
          this.stage.winnerX = m.f[e.winner].x;
          this.stage.setMode('victory');
        }
        break;
      case 'matchOver':
        if (!demo) {
          window.clearTimeout(this.resultTimer);
          this.resultTimer = window.setTimeout(() => this.onMatchOver(e.winner), 900);
        }
        break;
    }
  }

  private handleCue(cue: string, x: number, who: 0 | 1, demo: boolean): void {
    const dust = this.arena?.dust ?? 0xdddddd;
    switch (cue) {
      case 'jump':
        if (!demo) sfx.jump();
        break;
      case 'land':
        this.fx.dust(x, 3, dust);
        if (!demo) sfx.land(false);
        break;
      case 'grab':
        this.fx.sparks(x, 1.1, 0xfecb00, 8);
        if (!demo) sfx.block();
        break;
      case 'saltspray':
        for (let i = 0; i < 14; i++) this.fx.puff(x + (Math.random() - 0.5) * 1.4, 0.7 + Math.random() * 0.8, 0.3, 0xf4f8ff, 0.3, 0.3, 0.5);
        break;
      case 'bigland':
        this.fx.dust(x, 16, dust);
        this.fx.shockwave(x);
        if (!demo) sfx.land(true);
        break;
      case 'land-hard':
      case 'bounce':
        this.fx.dust(x, 8, dust);
        if (!demo) sfx.land(true);
        break;
      case 'swing-light':
      case 'swing-heavy':
        if (!demo) sfx.swing(cue === 'swing-heavy');
        break;
      case 'stomp':
        if (!demo) sfx.stomp();
        break;
      case 'stomp-miss':
        this.fx.dust(x, 10, dust);
        this.stage.addShake(0.12);
        if (!demo) sfx.land(true);
        break;
      default:
        break;
    }
    void who;
  }

  private speakable(text: string): string {
    let t = text.toLowerCase().replace(/\d/g, (d) => NUM_WORDS[Number(d)] ?? d);
    t = t.charAt(0).toUpperCase() + t.slice(1);
    return t;
  }

  // ───────────────────────── näkymäapurit ─────────────────────────

  private loadArena(id: ArenaId): void {
    if (this.arenaId === id && this.arena) return;
    if (this.arena) {
      this.stage.scene.remove(this.arena.group);
      this.arena.dispose();
    }
    this.arena = createArena(id, this.quality, this.stage.scene);
    this.arenaId = id;
    this.stage.scene.add(this.arena.group);
    this.stage.camLimit = this.arena.camLimit;
    this.stage.setBloom(this.arena.bloom);
  }

  private clearFight(): void {
    for (const v of this.views) {
      if (!v) continue;
      this.stage.scene.remove(v.root, v.blob);
      v.dispose();
    }
    this.views = [null, null];
    this.match = null;
    this.ais = [null, null];
    this.humans = [null, null];
    this.fx.clear();
    this.hud.show(false);
    clearBanner();
    window.clearTimeout(this.resultTimer);
  }

  private clearPreviews(): void {
    for (const p of this.previews) {
      if (!p) continue;
      this.stage.scene.remove(p.v.root, p.v.blob);
      p.v.dispose();
    }
    this.previews = [];
  }

  private setPreview(slot: number, id: CharId, x: number, facing: 1 | -1, state: Fighter['state'] = 'idle', shadow = false): void {
    const old = this.previews[slot];
    if (old && old.f.def.id === id && old.v.root.parent && old.f.shadow === shadow) {
      if (old.f.state !== state) old.f.setState(state);
      old.f.x = x;
      return;
    }
    if (old) {
      this.stage.scene.remove(old.v.root, old.v.blob);
      old.v.dispose();
    }
    const f = new Fighter(id, slot as 0 | 1);
    f.x = x;
    f.facing = facing;
    f.shadow = shadow;
    f.setState(state);
    const v = new FighterView(CHARACTERS[id], shadow);
    v.pos.set(x, 0, 0);
    this.stage.scene.add(v.root, v.blob);
    this.previews[slot] = { f, v };
  }

  private setScreen(s: Screen, html: string, handler: ((code: string) => void) | null): HTMLElement {
    this.screen = s;
    this.ui.innerHTML = html;
    this.keyHandler = handler;
    return this.ui;
  }

  private onKey(code: string): void {
    if (this.splash) {
      if (!params.mute) audio.ensure();
      this.hideSplash();
      return;
    }
    if (!this.keyHandler) {
      if (this.screen === 'fight' && (code === 'Escape' || code === 'KeyP')) this.togglePause();
      return;
    }
    this.keyHandler(code);
  }

  /** valikon näppäin- ja hiirinavigointi */
  private bindMenu(items: HTMLElement[], onPick: (i: number) => void, onBack?: () => void, start = 0, horizontal = false): (code: string) => void {
    let idx = start;
    const paint = () => items.forEach((b, i) => b.classList.toggle('sel', i === idx));
    paint();
    items.forEach((b, i) => {
      b.addEventListener('mouseenter', () => {
        if (idx !== i) {
          idx = i;
          paint();
          sfx.menuMove();
        }
      });
      b.addEventListener('click', () => {
        idx = i;
        sfx.menuOk();
        onPick(i);
      });
    });
    const prev = horizontal ? ['ArrowLeft', 'KeyA', 'ArrowUp', 'KeyW'] : ['ArrowUp', 'KeyW'];
    const next = horizontal ? ['ArrowRight', 'KeyD', 'ArrowDown', 'KeyS'] : ['ArrowDown', 'KeyS'];
    return (code) => {
      if (prev.includes(code)) {
        idx = (idx - 1 + items.length) % items.length;
        paint();
        sfx.menuMove();
      } else if (next.includes(code)) {
        idx = (idx + 1) % items.length;
        paint();
        sfx.menuMove();
      } else if (['Enter', 'Space', 'KeyF', 'KeyZ', 'NumpadEnter'].includes(code)) {
        sfx.menuOk();
        onPick(idx);
      } else if (code === 'Escape' && onBack) {
        sfx.menuBack();
        onBack();
      }
    };
  }

  /** Laatikoista parhain -cup näytetään vasta, kun jokin muu kuin Joululaatikko-cupin laatikko on avattu. */
  private bestCupVisible(): boolean {
    const jouluCup: CharId[] = [...BASE_ROSTER, 'maksa', 'bataatti'];
    return [...this.unlockedSet()].some((id) => !jouluCup.includes(id));
  }

  /** Laatikoista parhain -cup avautuu, kun kaikki laatikot on avattu. */
  private bestCupOpen(): boolean {
    return this.unlockedSet().size >= ROSTER.length;
  }

  private unlockedSet(): Set<CharId> {
    const s = new Set<CharId>(BASE_ROSTER);
    for (const id of save.unlocked) s.add(id as CharId);
    if (params.unlockAll) ROSTER.forEach((r) => s.add(r));
    return s;
  }

  // ───────────────────────── demo & päävalikko ─────────────────────────

  private startDemo(): void {
    this.clearFight();
    this.clearPreviews();
    const unlocked = [...this.unlockedSet()];
    const a = pick(unlocked);
    const b = pick(unlocked.filter((c) => c !== a));
    this.loadArena(this.arenaId ?? 'poyta');
    this.mode = 'demo';
    this.match = new Match({ p1: a, p2: b, quickIntro: true, endless: true });
    this.ais = [new AI(3), new AI(3)];
    this.humans = [null, null];
    this.createViews();
  }

  private createViews(): void {
    const m = this.match!;
    for (let i = 0; i < 2; i++) {
      const v = new FighterView(m.f[i].def, m.f[i].shadow);
      v.pos.set(m.f[i].x, 0, 0);
      this.stage.scene.add(v.root, v.blob);
      this.views[i] = v;
    }
  }

  showTitle(): void {
    if (this.mode !== 'demo' || !this.match) {
      this.loadArena(this.arenaId && this.screen !== 'ending' ? this.arenaId : 'poyta');
      this.startDemo();
    }
    this.paused = false;
    this.stage.setMode('orbit');
    music.play('sylvia');
    const total = ROSTER.length;
    const have = this.unlockedSet().size;
    const el = this.setScreen('title', `
      <div class="screen" style="justify-content:space-between;padding:6vh 0 5vh">
        <div class="logo"><div class="l1">LAATIKOISTA PARHAIN</div><div class="l2">II</div><div class="sub">Joulupöydän suurin taistelu jatkuu</div></div>
        <div style="flex:1"></div>
        <div class="menu title-menu">
          <button>Yksinpeli</button>
          <button>Kaksinpeli</button>
          <button>Ohjeet</button>
          <button>Asetukset</button>
        </div>
        <div class="hint" style="margin-top:2vh"><kbd>←</kbd><kbd>→</kbd> valitse · <kbd>Enter</kbd> vahvista · peliohjaimet toimivat</div>
        <div class="corner-l">Laatikoita avattu ${have}/${total}</div>
        <div class="corner">♪ Sylvian joululaulu</div>
      </div>`, null);
    const btns = [...el.querySelectorAll<HTMLElement>('.menu button')];
    const actions = [() => (this.bestCupVisible() ? this.showCupSelect() : this.showSelect('solo', 'joulu')), () => this.showSelect('versus'), () => this.showHowto(), () => this.showSettings()];
    this.keyHandler = this.bindMenu(btns, (i) => actions[i](), undefined, 0, true);
  }

  /** Yksinpelin cupin valinta. Laatikoista parhain -cup on lukossa, kunnes kaikki laatikot on avattu. */
  private showCupSelect(): void {
    const open = this.bestCupOpen();
    const have = this.unlockedSet().size;
    const trophies = (kind: 'hat' | 'crown') => (kind === 'hat' ? save.hats : save.crowns).length;
    const el = this.setScreen('cup', `
      <div class="screen dim">
        <div class="select-title">Yksinpeli – valitse cup</div>
        <div class="cup-list">
          <button class="cup-card">
            <div class="cup-ico">🎅</div>
            <b>Joululaatikko-cup</b>
            <p>Taistelu joulupöydän kuninkuudesta.</p>
            <small>Tonttulakkeja: ${trophies('hat')}/${ROSTER.length}</small>
          </button>
          <button class="cup-card ${open ? 'gold' : 'locked'}">
            <div class="cup-ico">${open ? '👑' : '🔒'}</div>
            <b>Laatikoista parhain&nbsp;-cup</b>
            <p>${open ? 'Taistelu laatikoiden ikuisesta kunniasta.' : 'Avautuu, kun kaikki laatikot on avattu.'}</p>
            <small>${open ? `Kruunuja: ${trophies('crown')}/${ROSTER.length}` : `Laatikoita avattu ${have}/${ROSTER.length}`}</small>
          </button>
        </div>
        <div class="hint"><kbd>←</kbd><kbd>→</kbd> valitse · <kbd>Enter</kbd> vahvista · <kbd>Esc</kbd> takaisin</div>
      </div>`, null);
    const btns = [...el.querySelectorAll<HTMLElement>('.cup-card')];
    this.keyHandler = this.bindMenu(btns, (i) => {
      if (i === 0) this.showSelect('solo', 'joulu');
      else if (open) this.showSelect('solo', 'parhain');
      else sfx.menuBack();
    }, () => this.showTitle(), this.cup === 'parhain' && open ? 1 : 0, true);
  }

  private showHowto(): void {
    const back = () => this.showTitle();
    const el = this.setScreen('howto', `
      <div class="screen dim"><div class="panel">
        <h2>Näin taistelet</h2>
        <h3>Yksinpeli</h3>
        <table class="keys">
          <tr><td>Liiku</td><td><kbd>←</kbd><kbd>→</kbd> tai <kbd>A</kbd><kbd>D</kbd></td></tr>
          <tr><td>Hyppää</td><td><kbd>↑</kbd> tai <kbd>W</kbd></td></tr>
          <tr><td>Puolusta</td><td><kbd>↓</kbd>, <kbd>S</kbd> tai <kbd>Välilyönti</kbd> (pidä pohjassa)</td></tr>
          <tr><td>Kevyt lyönti</td><td><kbd>Z</kbd>, <kbd>F</kbd> tai <kbd>J</kbd> – vuorotellen kummallakin patakintaalla</td></tr>
          <tr><td>Raskas tuplanyrkki</td><td><kbd>X</kbd>, <kbd>G</kbd> tai <kbd>K</kbd></td></tr>
          <tr><td>Päällehyppy</td><td>raskas lyönti ilmassa – ei voi torjua, korkeampi hyppy = kovempi isku</td></tr>
          <tr><td>Erikoislyönti</td><td><kbd>C</kbd>, <kbd>H</kbd> tai <kbd>L</kbd>, vie kolmanneksen Joulumielestä</td></tr>
          <tr><td>Erikoisisku</td><td>puolustus + erikois (<kbd>↓</kbd>+<kbd>C</kbd>) kun Joulumieli on täynnä</td></tr>
          <tr><td>Tauko</td><td><kbd>Esc</kbd> tai <kbd>P</kbd></td></tr>
        </table>
        <h3>Kaksinpeli</h3>
        <table class="keys">
          <tr><td>Pelaaja 1</td><td><kbd>A</kbd><kbd>D</kbd> liiku · <kbd>W</kbd> hyppy · <kbd>S</kbd> puolustus · <kbd>F</kbd> kevyt · <kbd>G</kbd> raskas · <kbd>H</kbd> erikois</td></tr>
          <tr><td>Pelaaja 2</td><td><kbd>←</kbd><kbd>→</kbd> liiku · <kbd>↑</kbd> hyppy · <kbd>↓</kbd> puolustus · <kbd>,</kbd> kevyt · <kbd>.</kbd> raskas · <kbd>-</kbd> erikois (myös <kbd>K</kbd><kbd>L</kbd><kbd>Ö</kbd>)</td></tr>
          <tr><td>Peliohjain</td><td>tikku/ristiohjain · A hyppy · X kevyt · Y raskas · B erikois · olkanappi puolustus</td></tr>
        </table>
        <h3>Mittarit</h3>
        <p><b>Mehevyys</b> kuluu lyönneistä, hypyistä ja puolustamisesta. Kuiva laatikko lyö puolella teholla – ja jos mehevyys loppuu kesken torjunnan, puolustus lässähtää.</p>
        <p><b>Joulumieli</b> kertyy osumista ja torjunnoista. Täysi mittari vapauttaa laatikon oman erikoisiskun.</p>
        <p><b>Erikoislyönti</b> on jokaisen laatikon toinen erikoisisku. Se vie kolmanneksen Joulumielestä – Joulumielipalkin jakoviivat näyttävät, montako lyöntiä on käytettävissä. Täysi mittari kannattaa ehkä säästää erikoisiskuun.</p>
        <p>Ottelut ratkaistaan kahdella voitetulla erällä. Joululaatikko-cupissa kohtaat peruslaatikot, Rusinaruhtinaan ja finaalissa Bataattilaatikon – ja matkalla voi ilmaantua salaisia haastajia. Cupin voittaja saa tonttulakin. Kun kaikki laatikot on avattu, avautuu Laatikoista parhain -cup, jonka palkintona on kruunu.</p>
        <div class="row" style="margin-top:16px"><button class="btn">Takaisin</button></div>
      </div></div>`, null);
    this.keyHandler = this.bindMenu([el.querySelector<HTMLElement>('.btn')!], back, back);
  }

  private showSettings(): void {
    const qualities: ('' | 'low' | 'med' | 'high')[] = ['', 'low', 'med', 'high'];
    const qName = (q: string) => (q === '' ? `Automaattinen (${this.quality.tier})` : q === 'low' ? 'Matala' : q === 'med' ? 'Keski' : 'Korkea');
    let announcerOn = localStorage.getItem('lp2.announcer') !== '0';
    const render = () => {
      const el = this.setScreen('settings', `
        <div class="screen dim"><div class="panel" style="min-width:min(560px,90vw)">
          <h2>Asetukset</h2>
          <div class="set-row" data-i="0"><span>Musiikki</span><input type="range" min="0" max="10" value="${Math.round(save.musicVol * 10)}"><b>${Math.round(save.musicVol * 10)}</b></div>
          <div class="set-row" data-i="1"><span>Äänitehosteet</span><input type="range" min="0" max="10" value="${Math.round(save.sfxVol * 10)}"><b>${Math.round(save.sfxVol * 10)}</b></div>
          <div class="set-row" data-i="2"><span>Kuuluttaja</span><span>${announcerAvailable() ? (announcerOn ? 'Päällä' : 'Pois') : 'Ei suomenkielistä ääntä'}</span><b></b></div>
          <div class="set-row" data-i="3"><span>Grafiikka</span><span>${qName(save.quality)}</span><b></b></div>
          <div class="set-row" data-i="4"><span>Tallennus</span><span>Nollaa avatut laatikot ja palkinnot</span><b></b></div>
          <p class="hint">Muutos: <kbd>←</kbd><kbd>→</kbd> · grafiikan muutos lataa sivun uudelleen</p>
          <div class="row"><button class="btn">Takaisin</button></div>
        </div></div>`, null);
      return el;
    };
    let row = 0;
    const apply = (dir: number) => {
      if (row === 0) save.musicVol = Math.max(0, Math.min(1, save.musicVol + dir * 0.1));
      if (row === 1) save.sfxVol = Math.max(0, Math.min(1, save.sfxVol + dir * 0.1));
      if (row === 2) {
        announcerOn = !announcerOn;
        localStorage.setItem('lp2.announcer', announcerOn ? '1' : '0');
        setAnnouncer(announcerOn);
      }
      if (row === 3) {
        const i = qualities.indexOf(save.quality);
        save.quality = qualities[(i + dir + qualities.length) % qualities.length];
      }
      if (row === 4 && dir !== 0) {
        if (confirm('Nollataanko avatut laatikot, tonttulakit ja kruunut?')) {
          save.unlocked = [];
          save.hats = [];
          save.crowns = [];
          persist();
        }
      }
      audio.setVolumes(save.musicVol, save.sfxVol);
      persist();
      sfx.menuMove();
      draw();
    };
    const draw = () => {
      const el = render();
      const rows = [...el.querySelectorAll<HTMLElement>('.set-row')];
      rows.forEach((r, i) => {
        r.classList.toggle('sel', i === row);
        r.addEventListener('click', () => {
          row = i;
          if (i >= 2) apply(1);
          else draw();
        });
        const inp = r.querySelector('input');
        inp?.addEventListener('input', () => {
          const v = Number(inp.value) / 10;
          if (i === 0) save.musicVol = v;
          else save.sfxVol = v;
          audio.setVolumes(save.musicVol, save.sfxVol);
          persist();
          r.querySelector('b')!.textContent = inp.value;
        });
      });
      el.querySelector('.btn')!.addEventListener('click', leave);
    };
    const startQ = save.quality;
    const leave = () => {
      sfx.menuBack();
      if (save.quality !== startQ) {
        const u = new URL(location.href);
        u.searchParams.delete('q');
        location.href = u.toString();
        return;
      }
      this.showTitle();
    };
    draw();
    this.keyHandler = (code) => {
      if (code === 'ArrowUp' || code === 'KeyW') {
        row = (row + 4) % 5;
        sfx.menuMove();
        draw();
      } else if (code === 'ArrowDown' || code === 'KeyS') {
        row = (row + 1) % 5;
        sfx.menuMove();
        draw();
      } else if (code === 'ArrowLeft' || code === 'KeyA') apply(-1);
      else if (code === 'ArrowRight' || code === 'KeyD') apply(1);
      else if (code === 'Enter' || code === 'Space') {
        if (row >= 2) apply(1);
      } else if (code === 'Escape') leave();
    };
  }

  // ───────────────────────── hahmovalinta ─────────────────────────

  private showSelect(mode: 'solo' | 'versus', cup: Cup = this.cup): void {
    this.clearFight();
    this.mode = mode;
    this.cup = cup === 'parhain' && this.bestCupOpen() ? 'parhain' : 'joulu';
    this.loadArena('poyta');
    this.stage.setMode('select');
    this.stage.selectX = 0;
    this.stage.selectDist = mode === 'versus' ? 8.5 : 5.6;
    music.play('sylvia');
    this.confirmed = [false, false];
    const unlocked = this.unlockedSet();
    if (this.sel[1] === this.sel[0]) this.sel[1] = (this.sel[0] + 1) % ROSTER.length;
    const versus = mode === 'versus';

    const el = this.setScreen('select', `
      <div class="select-wrap">
        <div class="select-title">${versus ? 'Kaksinpeli – valitkaa laatikkonne' : `${CUP_NAME[this.cup]} – valitse laatikkosi`}</div>
        <div class="select-mid">
          <div class="info p1"></div>
          <div class="spacer"></div>
          ${versus ? '<div class="info p2"></div>' : '<div class="spacer"></div>'}
        </div>
        <div>
          <div class="grid">${ROSTER.map((id) => {
            const d = CHARACTERS[id];
            const lock = !unlocked.has(id);
            const tr = lock ? null : trophyOf(id);
            return `<div class="card ${lock ? 'locked' : ''}" data-id="${id}">${tr ? `<i class="trophy" title="${tr === 'crown' ? 'Laatikoista parhain -cupin voittaja' : 'Joululaatikko-cupin voittaja'}">${tr === 'crown' ? '👑' : '🎅'}</i>` : ''}${portrait(d, lock)}<span>${lock ? '???' : esc(d.name)}</span><small>${lock ? (d.unlock === 'boss' ? 'Voita cupin taso 3' : d.unlock === 'secret' ? esc(d.hint ?? '') : 'Voita haastaja') : d.tag}</small></div>`;
          }).join('')}</div>
          <div class="hint">${versus ? 'P1: <kbd>A</kbd><kbd>D</kbd> + <kbd>F</kbd> &nbsp;·&nbsp; P2: <kbd>←</kbd><kbd>→</kbd> + <kbd>Enter</kbd> &nbsp;·&nbsp; <kbd>G</kbd>/<kbd>.</kbd> peru' : '<kbd>←</kbd><kbd>→</kbd> valitse · <kbd>Enter</kbd> vahvista'} · <kbd>Esc</kbd> takaisin</div>
        </div>
      </div>`, null);
    const cards = [...el.querySelectorAll<HTMLElement>('.card')];
    const infos = [el.querySelector<HTMLElement>('.info.p1')!, el.querySelector<HTMLElement>('.info.p2')];

    const paint = () => {
      cards.forEach((c, i) => {
        c.classList.toggle('p1', this.sel[0] === i);
        c.classList.toggle('p2', versus && this.sel[1] === i);
        c.querySelectorAll('.tag').forEach((t) => t.remove());
        if (this.sel[0] === i) c.insertAdjacentHTML('beforeend', '<div class="tag t1">P1</div>');
        if (versus && this.sel[1] === i) c.insertAdjacentHTML('beforeend', '<div class="tag t2">P2</div>');
      });
      for (let p = 0; p < (versus ? 2 : 1); p++) {
        const id = ROSTER[this.sel[p]];
        const d = CHARACTERS[id];
        const lock = !unlocked.has(id);
        const box = infos[p]!;
        box.innerHTML = lock
          ? `<div class="who">${versus ? `PELAAJA ${p + 1}` : 'LUKITTU'}</div><h3>???</h3><p>${d.unlock === 'boss' ? 'Rusinaruhtinas odottaa Joululaatikko-cupin tasolla 3. Voita se avataksesi.' : d.unlock === 'secret' ? `Salainen haastaja. Yksinpelissä: ${esc((d.hint ?? '').toLowerCase())}, niin se haastaa sinut. Voita se, niin saat sen käyttöösi.` : 'Tämä laatikko ilmestyy yksinpelin tikapuille haastajaksi. Voita se, niin saat sen käyttöösi.'}</p>`
          : `<div class="who">${versus ? `PELAAJA ${p + 1}` : d.tag.toUpperCase()}</div><h3>${esc(d.name)}</h3><div class="ep">${esc(d.epithet)}</div><p>${esc(d.desc)}</p>
            ${statBar('Voima', d.power)}${statBar('Nopeus', d.speed)}${statBar('Hyppy', d.jump)}${statBar('Mehevyys', d.juice)}${statBar('Torjunta', d.guard)}${statBar('Kestävyys', d.hp, 140)}
            <div class="special"><b>${esc(d.special.name)}</b> <small>(${d.special.kind === 'leap' ? 'ilmassa erikois' : '↓ + erikois'}, täysi Joulumieli)</small> – ${esc(d.special.desc)}</div>
            <div class="special s2"><b>${esc(d.special2.name)}</b> <small>(erikois, ⅓ Joulumieltä)</small> – ${esc(d.special2.desc)}</div>
            ${this.confirmed[p] ? '<div class="ready">VALMIS!</div>' : ''}`;
        const x = versus ? (p === 0 ? -1.4 : 1.4) : 0;
        if (lock) {
          this.previews[p] && (this.stage.scene.remove(this.previews[p].v.root, this.previews[p].v.blob), this.previews[p].v.dispose());
          delete this.previews[p];
          this.previews = this.previews.filter(Boolean);
        } else this.setPreview(p, id, x, versus ? (p === 0 ? 1 : -1) : 1, this.confirmed[p] ? 'victory' : 'idle');
      }
    };
    this.clearPreviews();
    paint();

    const move = (p: number, dir: number) => {
      if (this.confirmed[p]) return;
      this.sel[p] = (this.sel[p] + dir + ROSTER.length) % ROSTER.length;
      sfx.menuMove();
      paint();
    };
    const confirmP = (p: number) => {
      const id = ROSTER[this.sel[p]];
      if (!unlocked.has(id)) {
        sfx.menuBack();
        return;
      }
      if (this.confirmed[p]) return;
      this.confirmed[p] = true;
      sfx.bell();
      paint();
      if (!versus) {
        this.chars[0] = id;
        setTimeout(() => this.beginLadder(id, this.cup), 600);
      } else if (this.confirmed[0] && this.confirmed[1]) {
        this.chars = [ROSTER[this.sel[0]], ROSTER[this.sel[1]]];
        setTimeout(() => this.showArenaSelect(), 700);
      }
    };
    const cancelP = (p: number) => {
      if (this.confirmed[p]) {
        this.confirmed[p] = false;
        sfx.menuBack();
        paint();
      }
    };
    cards.forEach((c, i) =>
      c.addEventListener('click', () => {
        const p = versus && this.confirmed[0] ? 1 : 0;
        this.sel[p] = i;
        paint();
        confirmP(p);
      }),
    );
    this.keyHandler = (code) => {
      if (code === 'Escape') {
        sfx.menuBack();
        this.clearPreviews();
        if (versus || !this.bestCupVisible()) this.showTitle();
        else this.showCupSelect();
        return;
      }
      if (!versus) {
        if (code === 'ArrowLeft' || code === 'KeyA') move(0, -1);
        else if (code === 'ArrowRight' || code === 'KeyD') move(0, 1);
        else if (['Enter', 'Space', 'KeyF', 'KeyZ', 'NumpadEnter'].includes(code)) confirmP(0);
        return;
      }
      if (code === 'KeyA') move(0, -1);
      else if (code === 'KeyD') move(0, 1);
      else if (code === 'KeyF' || code === 'Space') confirmP(0);
      else if (code === 'KeyG') cancelP(0);
      else if (code === 'ArrowLeft') move(1, -1);
      else if (code === 'ArrowRight') move(1, 1);
      else if (code === 'Enter' || code === 'Comma' || code === 'NumpadEnter') confirmP(1);
      else if (code === 'Period') cancelP(1);
    };
  }

  private showArenaSelect(): void {
    const opts: (ArenaId | 'random')[] = [...ARENA_ORDER, 'random'];
    const start = Math.max(0, opts.indexOf(this.vsArena));
    const el = this.setScreen('arena', `
      <div class="screen" style="justify-content:flex-end;padding-bottom:6vh">
        <div class="panel" style="text-align:center">
          <h2>Valitse areena</h2>
          <div class="row">${opts.map((o) => `<button class="btn">${o === 'random' ? 'Satunnainen' : ARENAS[o].name}</button>`).join('')}</div>
          <p class="desc" style="margin:14px 0 0"></p>
          <div class="hint"><kbd>←</kbd><kbd>→</kbd> valitse · <kbd>Enter</kbd> taisteluun · <kbd>Esc</kbd> takaisin</div>
        </div>
      </div>`, null);
    this.clearPreviews();
    this.stage.setMode('orbit');
    const desc = el.querySelector<HTMLElement>('.desc')!;
    const btns = [...el.querySelectorAll<HTMLElement>('.btn')];
    const showPreview = (i: number) => {
      const o = opts[i];
      desc.textContent = o === 'random' ? 'Arpa ratkaiskoon.' : ARENAS[o].desc;
      if (o !== 'random') this.loadArena(o);
    };
    const handler = this.bindMenu(btns, (i) => {
      const o = opts[i];
      this.vsArena = o;
      const ar = o === 'random' ? pick(ARENA_ORDER) : o;
      this.startFight({ p1: this.chars[0], p2: this.chars[1], arena: ar, cpu: [false, false], levels: [1, 1], label: 'Kaksinpeli' });
    }, () => this.showSelect('versus'), start, true);
    showPreview(start);
    btns.forEach((b, i) => b.addEventListener('mouseenter', () => showPreview(i)));
    this.keyHandler = (code) => {
      handler(code);
      const idx = btns.findIndex((b) => b.classList.contains('sel'));
      if (['ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD'].includes(code)) showPreview(idx);
    };
  }

  // ───────────────────────── tikapuut ─────────────────────────

  /**
   * Joululaatikko-cup: peruslaatikot (paitsi oma), sitten Maksalaatikko ja finaalissa Bataattilaatikko.
   * Laatikoista parhain -cup: kaikki muut laatikot, lopussa Maksa ja Bataatti.
   */
  private beginLadder(player: CharId, cup: Cup = 'joulu'): void {
    this.mode = 'solo';
    this.cup = cup === 'parhain' && this.bestCupOpen() ? 'parhain' : 'joulu';
    this.secretSeen.clear();
    this.secretPending = [];
    this.flawlessStreak = 0;
    const others = (ids: CharId[]) => ids.filter((c) => c !== player && c !== 'maksa' && c !== 'bataatti');
    const regular = this.cup === 'joulu'
      ? shuffle(others([...BASE_ROSTER]))
      : [...shuffle(others([...BASE_ROSTER])), ...shuffle(others(ROSTER.filter((c) => !BASE_ROSTER.includes(c))))];
    const rungs: Rung[] = regular.map((id, i) => ({
      id, arena: ARENA_ORDER[i % 3],
      level: this.cup === 'joulu' ? Math.min(4, 1 + i) : Math.min(4, 2 + Math.floor(i / 2)),
    }));
    if (player !== 'maksa') rungs.push({ id: 'maksa', level: 5, arena: 'piha', boss: true });
    // Bataatti haastaa, kun Maksalaatikko on kukistettu
    if (player !== 'bataatti') rungs.push({ id: 'bataatti', level: 5, arena: 'uuni', challenger: !this.unlockedSet().has('bataatti') });
    rungs[rungs.length - 1].final = true;
    this.ladder = rungs;
    this.ladderIdx = 0;
    this.chars[0] = player;
    this.showLadder();
  }

  /** Salainen haastaja ilmestyy kerran pelikerrassa, kun sen ehto täyttyy. */
  private triggerSecret(id: CharId): void {
    if (this.cup === 'parhain') return;
    if (this.chars[0] === id || this.secretSeen.has(id) || this.secretPending.includes(id)) return;
    if (this.ladder.some((r, i) => i > this.ladderIdx && r.id === id)) return;
    this.secretPending.push(id);
  }

  /** Voiton jälkeen odottavat salaiset haastajat seuraaviksi otteluiksi. Palauttaa lisättyjen määrän. */
  private insertSecrets(): number {
    const ids = this.secretPending.splice(0);
    ids.forEach((id, k) => {
      this.secretSeen.add(id);
      const arena: ArenaId = id === 'kaali' || id === 'silakka' ? 'piha' : id === 'makaroni' || id === 'punajuuri' ? 'poyta' : 'uuni';
      this.ladder.splice(this.ladderIdx + 1 + k, 0, { id, level: 4, arena, challenger: true, secret: true });
    });
    return ids.length;
  }

  /** Avaamaton Bataatti-finaali pysyy yllätyksenä, kunnes se on vuorossa. */
  private hiddenRung(r: Rung, i: number): boolean {
    return !!r.final && !!r.challenger && !r.done && i > this.ladderIdx;
  }

  private visibleCount(): number {
    return this.ladder.filter((r, i) => !this.hiddenRung(r, i)).length;
  }

  private currentRung(): Rung {
    return this.ladder[this.ladderIdx];
  }

  private showLadder(): void {
    const rung = this.currentRung();
    if (rung.challenger && !rung.done && !rung.skipped && this.screen !== 'challenger') {
      this.showChallenger();
      return;
    }
    this.clearFight();
    this.loadArena(rung.arena);
    const me = CHARACTERS[this.chars[0]];
    const opp = CHARACTERS[rung.id];
    const rows = this.ladder.flatMap((r, i) => {
      if (this.hiddenRung(r, i)) return [];
      const d = CHARACTERS[r.id];
      const known = this.unlockedSet().has(r.id) || i <= this.ladderIdx || r.boss;
      const tier = this.ladder.filter((x) => !x.challenger).indexOf(r) + 1;
      const lbl = r.final ? 'FINAALI' : r.boss ? (this.cup === 'joulu' ? `TASO ${tier}` : 'POMO') : r.challenger ? 'HAASTAJA' : `TASO ${r.level}`;
      return `<div class="rung ${i === this.ladderIdx ? 'cur' : ''} ${r.done || r.skipped ? 'done' : ''}">${portrait(d, !known)}<div><b>${known ? esc(d.name) + (r.shadow ? ' (varjo)' : '') : '???'}</b><small>${known ? esc(d.epithet) : 'Tuntematon haastaja'} · ${ARENAS[r.arena].name}</small></div><span class="lbl">${lbl}</span></div>`;
    });
    const el = this.setScreen('ladder', `
      <div class="screen dim" style="flex-direction:row;gap:5vw">
        <div class="ladder ${this.ladder.length > 6 ? 'long' : ''}">${rows.join('')}</div>
        <div style="text-align:center;max-width:36vw">
          <div class="select-title" style="font-size:22px">${CUP_NAME[this.cup]} · ${rung.final ? 'Finaali' : `Ottelu ${this.ladderIdx + 1}/${this.visibleCount()}`}</div>
          <div style="font:900 clamp(20px,2.4vw,34px) var(--head)">${esc(me.name)}</div>
          <div class="vs">VS</div>
          <div style="font:900 clamp(20px,2.4vw,34px) var(--head);color:var(--gold)">${esc(opp.name)}${rung.shadow ? ' (varjo)' : ''}</div>
          <div class="quote">“${esc(pick(opp.intro))}”</div>
          <div class="menu" style="margin:0 auto;max-width:300px"><button>Taisteluun!</button><button>Päävalikko</button></div>
        </div>
      </div>`, null);
    this.clearPreviews();
    this.stage.setMode('orbit');
    const btns = [...el.querySelectorAll<HTMLElement>('.menu button')];
    this.keyHandler = this.bindMenu(btns, (i) => {
      if (i === 0) this.startLadderFight();
      else {
        this.clearPreviews();
        this.showTitle();
      }
    }, () => {
      this.clearPreviews();
      this.showTitle();
    });
  }

  private showChallenger(): void {
    const rung = this.currentRung();
    const d = CHARACTERS[rung.id];
    this.clearFight();
    this.loadArena(rung.arena);
    this.clearPreviews();
    this.setPreview(0, rung.id, 0, 1, 'intro');
    this.stage.setMode('select');
    this.stage.selectX = 0;
    this.stage.selectDist = 7.5;
    music.sting('fanfare', null);
    sfx.guardBreak();
    const el = this.setScreen('challenger', `
      <div class="screen challenger" style="justify-content:flex-start;padding-top:8vh">
        <h1>UUSI HAASTAJA!</h1>
        <div class="stripe"><h2>${esc(d.name)} – ${esc(d.epithet)}</h2></div>
        <div style="flex:1"></div>
        <div class="quote">“${esc(d.intro[0])}”</div>
        <div class="menu" style="max-width:320px;margin-bottom:6vh"><button>Hyväksy haaste</button></div>
      </div>`, null);
    this.keyHandler = this.bindMenu([el.querySelector<HTMLElement>('button')!], () => this.showLadder());
  }

  private startLadderFight(): void {
    const r = this.currentRung();
    this.startFight({
      p1: this.chars[0], p2: r.id, arena: r.arena, cpu: [false, true], levels: [1, r.level],
      boss: !!r.boss, shadow: !!r.shadow, label: r.final ? 'Finaali' : `Ottelu ${this.ladderIdx + 1}/${this.visibleCount()}`,
    });
  }

  // ───────────────────────── ottelu ─────────────────────────

  private startFight(cfg: { p1: CharId; p2: CharId; arena: ArenaId; cpu: [boolean, boolean]; levels: [number, number]; boss?: boolean; shadow?: boolean; label: string }): void {
    this.clearFight();
    this.clearPreviews();
    this.loadArena(cfg.arena);
    this.blocksThisMatch = 0;
    this.roundsThisMatch = 0;
    this.lostFirstRound = false;
    this.match = new Match({ p1: cfg.p1, p2: cfg.p2, bossSide: cfg.boss ? 1 : undefined, shadowSide: cfg.shadow ? 1 : undefined });
    this.createViews();
    this.ais = [cfg.cpu[0] ? new AI(cfg.levels[0]) : null, cfg.cpu[1] ? new AI(cfg.levels[1]) : null];
    const versus = this.mode === 'versus';
    this.humans = [cfg.cpu[0] ? null : versus ? 'p1' : 'solo', cfg.cpu[1] ? null : 'p2'];
    const labels: [string, string] = versus ? [cfg.cpu[0] ? 'CPU' : 'P1', cfg.cpu[1] ? 'CPU' : 'P2'] : ['Sinä', 'CPU'];
    const hint = this.hintShown ? null : versus ? VS_HINT : SOLO_HINT;
    if (!versus || !cfg.cpu[1]) this.hintShown = true;
    this.hud.build(this.match, labels, cfg.label, hint);
    this.hud.show(true);
    this.paused = false;
    this.setScreen('fight', '', null);
    music.play(cfg.boss ? 'boss' : ARENAS[cfg.arena].music, true);
    this.stage.setMode('intro');
    this.stage.fx = [this.match.f[0].x, this.match.f[1].x];
    this.stage.snapCamera();
    this.stage.setMode('intro');
    this.acc = 0;
    consumePresses();
    // erän alun tapahtumat (ERÄ 1)
    const evs = this.match.events;
    this.match.events = [];
    for (const e of evs) this.handleEvent(e);
  }

  private togglePause(): void {
    if (this.screen === 'fight' && !this.paused) {
      this.paused = true;
      sfx.menuBack();
      const el = this.setScreen('pause', `
        <div class="screen dim"><div class="panel" style="text-align:center;min-width:320px">
          <h2>Tauko</h2>
          <div class="menu"><button>Jatka</button><button>Aloita ottelu alusta</button><button>Lopeta ottelu</button></div>
        </div></div>`, null);
      const btns = [...el.querySelectorAll<HTMLElement>('.menu button')];
      const resume = () => {
        this.paused = false;
        this.setScreen('fight', '', null);
      };
      this.keyHandler = this.bindMenu(btns, (i) => {
        if (i === 0) resume();
        else if (i === 1) this.restartMatch();
        else {
          this.paused = false;
          this.clearFight();
          this.showTitle();
        }
      }, resume);
      const base = this.keyHandler;
      this.keyHandler = (c) => (c === 'KeyP' ? resume() : base(c));
    }
  }

  private restartMatch(): void {
    if (this.mode === 'solo') this.startLadderFight();
    else {
      const m = this.match!;
      this.startFight({ p1: m.f[0].def.id, p2: m.f[1].def.id, arena: this.arenaId ?? 'poyta', cpu: [!this.humans[0], !this.humans[1]], levels: [3, 3], label: 'Kaksinpeli' });
    }
  }

  private onMatchOver(winner: 0 | 1): void {
    const m = this.match;
    if (!m) return;
    this.hud.show(false);
    clearBanner();
    const wf = m.f[winner];
    const quote = pick(wf.def.win);
    if (this.mode === 'versus') {
      music.sting('fanfare', 'sylvia');
      const el = this.setScreen('result', `
        <div class="screen result" style="justify-content:flex-end;padding-bottom:8vh">
          <h1>${this.humans[winner] ? `PELAAJA ${winner + 1}` : 'TIETOKONE'} VOITTAA!</h1>
          <div class="quote"><b>${esc(wf.def.name)}:</b> “${esc(quote)}”</div>
          <div class="row"><button class="btn">Uusintaottelu</button><button class="btn">Hahmovalinta</button><button class="btn">Päävalikko</button></div>
        </div>`, null);
      const btns = [...el.querySelectorAll<HTMLElement>('.btn')];
      this.keyHandler = this.bindMenu(btns, (i) => {
        if (i === 0) this.restartMatch();
        else if (i === 1) this.showSelect('versus');
        else this.showTitle();
      }, () => this.showTitle(), 0, true);
      return;
    }

    // yksinpeli
    const rung = this.currentRung();
    if (winner === 0) {
      rung.done = true;
      save.wins++;
      persist();
      music.sting('fanfare', 'sylvia');
      const newly = rung.challenger || rung.boss ? unlock(rung.id) : false;
      this.flawlessStreak = m.f[1].wins === 0 ? this.flawlessStreak + 1 : 0;
      if (this.flawlessStreak >= 3) this.triggerSecret('makaroni');
      // nousit kiusattuna: kiusaaja ei siedä sitä
      if (this.lostFirstRound) this.triggerSecret('jansson');
      // finaalin jälkeen ei enää uusia haastajia: cup päättyy
      if (rung.final) this.secretPending = [];
      const secrets = this.insertSecrets();
      const last = this.ladderIdx >= this.ladder.length - 1;
      const newTrophy = last ? award(this.cup === 'parhain' ? 'crown' : 'hat', this.chars[0]) : false;
      const next = () => {
        if (last) this.showEnding(newTrophy);
        else {
          this.ladderIdx++;
          this.showLadder();
        }
      };
      const el = this.setScreen('result', `
        <div class="screen result" style="justify-content:flex-end;padding-bottom:8vh">
          <h1>VOITTO!</h1>
          <div class="quote"><b>${esc(wf.def.name)}:</b> “${esc(quote)}”</div>
          ${secrets ? '<div class="teaser">Joku pöydän perältä on pannut sinut merkille…</div>' : ''}
          <div class="row"><button class="btn">${last ? 'Palkintojenjakoon' : this.hiddenRung(this.ladder[this.ladderIdx + 1], this.ladderIdx + 1) ? 'Jatka' : 'Seuraava ottelu'}</button><button class="btn">Päävalikko</button></div>
        </div>`, null);
      const btns = [...el.querySelectorAll<HTMLElement>('.btn')];
      this.keyHandler = this.bindMenu(btns, (i) => {
        if (i === 1) return this.showTitle();
        if (newly) this.showUnlock(rung.id, next);
        else next();
      }, undefined, 0, true);
    } else {
      this.flawlessStreak = 0;
      music.sting('defeat', 'sylvia');
      const lf = m.f[1];
      const el = this.setScreen('result', `
        <div class="screen result" style="justify-content:flex-end;padding-bottom:8vh">
          <h1 class="lose">HÄVISIT!</h1>
          <div class="quote"><b>${esc(lf.def.name)}:</b> “${esc(quote)}”</div>
          <div class="row"><button class="btn">Yritä uudelleen</button>${rung.challenger && !rung.final ? '<button class="btn">Ohita haastaja</button>' : ''}<button class="btn">Päävalikko</button></div>
        </div>`, null);
      const btns = [...el.querySelectorAll<HTMLElement>('.btn')];
      this.keyHandler = this.bindMenu(btns, (i) => {
        if (i === 0) this.startLadderFight();
        else if (rung.challenger && !rung.final && i === 1) {
          rung.skipped = true;
          this.ladderIdx++;
          this.showLadder();
        } else this.showTitle();
      }, () => this.showTitle(), 0, true);
    }
  }

  private showUnlock(id: CharId, then: () => void): void {
    const d = CHARACTERS[id];
    sfx.bell();
    const el = this.setScreen('unlock', `
      <div class="screen dim"><div class="panel" style="text-align:center">
        <h2>Uusi laatikko avattu!</h2>
        <div style="transform:scale(1.8);margin:30px 0">${portrait(d)}</div>
        <h3 style="font-size:28px;margin:0">${esc(d.name)}</h3>
        <p><i>${esc(d.epithet)}</i></p>
        <p>${esc(d.desc)}</p>
        ${this.bestCupOpen() ? '<p style="color:var(--gold);font-weight:900">Kaikki laatikot avattu – Laatikoista parhain -cup on nyt avoinna päävalikossa!</p>' : ''}
        <div class="row"><button class="btn">Jatka</button></div>
      </div></div>`, null);
    this.keyHandler = this.bindMenu([el.querySelector<HTMLElement>('.btn')!], then);
  }

  private showEnding(newTrophy = false): void {
    this.clearFight();
    this.loadArena('piha');
    this.clearPreviews();
    // palkinto on jo tallennettu, joten esikatselu saa lakin tai kruunun itse
    this.setPreview(0, this.chars[0], 0, 1, 'victory');
    const best = this.cup === 'parhain';
    this.stage.setMode('select');
    this.stage.selectX = 0;
    this.stage.selectDist = 6.5;
    music.sting('fanfare', 'sylvia');
    const d = CHARACTERS[this.chars[0]];
    const el = this.setScreen('ending', `
      <div class="credits"><div class="roll">
        <h1>${esc(d.name.toUpperCase())}</h1>
        ${best
          ? `<p style="font-size:26px">on</p><h1>LAATIKOISTA PARHAIN!</h1>
             <p>Jokainen joulupöydän laatikko on kaatunut. ${newTrophy ? 'Palkinnoksi pysyvä kruunu!' : 'Kruunu kiiltää entistä kirkkaammin.'}</p>`
          : `<p style="font-size:26px">voitti</p><h1>JOULULAATIKKO-CUPIN!</h1>
             <p>Rusinaruhtinas ja Bataattilaatikko on kukistettu. ${newTrophy ? 'Palkinnoksi pysyvä tonttulakki!' : 'Tonttulakki istuu yhä tiukasti päässä.'}</p>
             ${this.bestCupOpen() ? '<p>Laatikoista parhain -cup odottaa päävalikossa.</p>' : `<p>Avaa kaikki laatikot, niin pääset Laatikoista parhain -cupiin.</p>`}`}
        <h3>Musiikki</h3>
        <p>Sylvian joululaulu – Karl Collan / Zacharias Topelius</p>
        <p>sovitukset: soittorasia, Sylvia-trance, Sylvia-humppa</p>
        <p>Kulkuset (g-molli) – James Lord Pierpont</p>
        <h3>Laatikot</h3>
        ${ROSTER.map((r) => `<p>${esc(CHARACTERS[r].name)} – ${esc(CHARACTERS[r].epithet)}</p>`).join('')}
        <h3>Tekniikka</h3>
        <p>three.js · Web Audio · TypeScript · Vite</p>
        <h3>&nbsp;</h3>
        <h1>Hyvää joulua!</h1>
        <p>Laatikoita avattu: ${this.unlockedSet().size}/${ROSTER.length}</p>
      </div></div>
      <div class="corner">Enter = päävalikkoon</div>`, null);
    void el;
    this.keyHandler = (code) => {
      if (['Enter', 'Escape', 'Space'].includes(code)) {
        this.clearPreviews();
        this.showTitle();
      }
    };
  }

  // ───────────────────────── testaus-API ─────────────────────────

  private exposeDebug(): void {
    const w = window as unknown as { __game: unknown };
    w.__game = {
      state: () => ({
        screen: this.screen,
        mode: this.mode,
        arena: this.arenaId,
        phase: this.match?.phase,
        round: this.match?.round,
        fighters: this.match?.f.map((f) => ({ id: f.def.id, hp: Math.round(f.hp), st: f.state, x: +f.x.toFixed(2), wins: f.wins, meter: Math.round(f.meter) })),
        quality: this.quality.tier,
        fps: this.fps,
        music: music.currentId,
        audio: audio.ctx?.state ?? 'none',
        info: this.stage.renderer.info.render,
      }),
      steps: (n: number) => {
        for (let i = 0; i < n; i++) this.stepMatch();
      },
      setHp: (side: 0 | 1, v: number) => this.match && (this.match.f[side].hp = v),
      meter: (side: 0 | 1, v: number) => this.match && (this.match.f[side].meter = v),
      special: (side: 0 | 1, slot: 1 | 2 = 1) => {
        const m = this.match;
        if (!m) return;
        const f = m.f[side];
        f.meter = 0;
        f.specialHits = 0;
        f.spec2 = slot === 2;
        f.setState('special');
        m.events.push({ t: 'special', who: side });
      },
      ai: (side: 0 | 1, lvl: number) => (this.ais[side] = new AI(lvl)),
      pose: (side: 0 | 1, st: Fighter['state'], t = 10) => {
        const f = this.match?.f[side];
        if (!f) return;
        f.setState(st);
        f.stateTime = t;
        if (st === 'attack') f.attack = this.match!.attackSpecs.heavy;
      },
      cam: (m: string) => this.stage.setMode(m as never),
      title: () => this.showTitle(),
      select: (m: 'solo' | 'versus') => this.showSelect(m),
      ladder: (id: CharId, cup: Cup = 'joulu') => this.beginLadder(id, cup),
      award: (kind: 'hat' | 'crown', id: CharId) => award(kind, id),
      rung: (i: number) => {
        this.ladderIdx = i;
        this.showLadder();
      },
      key: (c: string) => this.onKey(c),
      match: () => this.match,
      stage: this.stage,
      audio,
      music,
      sim: (p1: CharId, p2: CharId, l1 = 3, l2 = 3, boss = false) => {
        const m = new Match({ p1, p2, bossSide: boss ? 1 : undefined });
        const ais = [new AI(l1), new AI(l2)];
        const stats = { frames: 0, rounds: 0, specials: [0, 0], hits: [0, 0], blocks: 0, stomps: 0, ko: 0, specialKo: 0, slowed: 0, poison: 0, timeups: 0, winner: -1, nan: false, stuck: 0, roundSecs: [] as { w: number; s: number }[], evc: {} as Record<string, number> };
        let lastX = [0, 0], still = 0;
        while (m.phase !== 'matchEnd' && stats.frames < 60 * 60 * 8) {
          m.step([ais[0].think(m.f[0], m.f[1], m), ais[1].think(m.f[1], m.f[0], m)]);
          stats.frames++;
          for (const e of m.events) {
            const ek = e.t === 'hit' ? `hit:${e.kind}` : e.t === 'special' ? `sp${m.f[e.who].spec2 ? 2 : 1}:${m.f[e.who].activeSpecial}` : e.t;
            stats.evc[ek] = (stats.evc[ek] ?? 0) + 1;
            if (e.t === 'special') stats.specials[e.who]++;
            if (e.t === 'hit') { stats.hits[e.attacker]++; if (e.kind === 'stomp') stats.stomps++; }
            if (e.t === 'block') stats.blocks++;
            if (e.t === 'ko') { stats.ko++; if (e.special) stats.specialKo++; }
            if (e.t === 'slowed') stats.slowed++;
            if (e.t === 'poison') stats.poison++;
            if (e.t === 'roundOver') { stats.rounds++; stats.roundSecs.push({ w: e.winner, s: (ROUND_TIME * 60 - m.timer) / 60 }); }
            if (e.t === 'matchOver') stats.winner = e.winner;
            if (e.t === 'announce' && e.text === 'AIKA LOPPUI!') stats.timeups++;
          }
          m.events = [];
          for (const f of m.f) if (!Number.isFinite(f.x + f.y + f.hp)) stats.nan = true;
          if (m.phase === 'fight') {
            if (Math.abs(m.f[0].x - lastX[0]) + Math.abs(m.f[1].x - lastX[1]) < 1e-4) still++; else still = 0;
            stats.stuck = Math.max(stats.stuck, still);
          }
          lastX = [m.f[0].x, m.f[1].x];
        }
        return stats;
      },
      views: () => this.views,
      THREE,
    };
  }
}
