import { audio, INSTRUMENTS } from './engine';
import { SONGS, type Song } from './songs';

/** Lookahead-sekvensseri: ajastaa nuotit Web Audion kelloon ~0,2 s eteenpäin. */
class Playback {
  readonly song: Song;
  readonly bus: GainNode;
  startTime: number;
  scheduledBeat = 0;
  intensity = 0;
  stopped = false;
  private sorted: Song['events'];

  constructor(song: Song, startAt: number) {
    this.song = song;
    const ctx = audio.ctx!;
    this.bus = ctx.createGain();
    this.bus.gain.value = 0.0001;
    this.bus.gain.setTargetAtTime(1, startAt, 0.08);
    this.bus.connect(audio.musicBus);
    this.startTime = startAt;
    this.sorted = [...song.events].sort((a, b) => a.beat - b.beat);
  }

  get spb(): number {
    return 60 / this.song.bpm;
  }

  schedule(until: number): void {
    if (this.stopped) return;
    const ctx = audio.ctx!;
    const target = (until - this.startTime) / this.spb;
    if (target <= this.scheduledBeat) return;
    const L = this.song.loopBeats;
    let from = this.scheduledBeat;
    while (from < target) {
      const loopIdx = Math.floor(from / L);
      if (!this.song.loop && loopIdx > 0) {
        this.stopped = true;
        break;
      }
      const loopStart = loopIdx * L;
      const to = Math.min(target, loopStart + L);
      for (const e of this.sorted) {
        const gb = loopStart + e.beat;
        if (gb < from) continue;
        if (gb >= to) break;
        if (e.layer !== undefined && this.intensity < e.layer) continue;
        const t = this.startTime + gb * this.spb;
        if (t < ctx.currentTime - 0.02) continue;
        INSTRUMENTS[e.inst]?.(audio, this.bus, Math.max(t, ctx.currentTime), e.midi, e.dur * this.spb, e.vel);
      }
      from = to;
    }
    this.scheduledBeat = target;
  }

  fadeOut(sec: number): void {
    this.stopped = true;
    const ctx = audio.ctx!;
    this.bus.gain.cancelScheduledValues(ctx.currentTime);
    this.bus.gain.setTargetAtTime(0.0001, ctx.currentTime, sec / 4);
    setTimeout(() => this.bus.disconnect(), sec * 1000 + 600);
  }
}

class MusicPlayer {
  private current: Playback | null = null;
  private wanted: string | null = null;
  private timer: number | null = null;

  constructor() {
    audio.onReady(() => {
      if (this.wanted) this.start(this.wanted);
    });
  }

  get currentId(): string | null {
    return this.wanted;
  }

  play(id: string, force = false): void {
    if (this.wanted === id && !force && this.current && !this.current.stopped) return;
    this.wanted = id;
    if (audio.ctx) this.start(id);
  }

  private start(id: string): void {
    const song = SONGS[id];
    if (!song || !audio.ctx) return;
    this.current?.fadeOut(0.5);
    this.current = new Playback(song, audio.ctx.currentTime + 0.08);
    this.tick();
    if (this.timer === null) this.timer = window.setInterval(() => this.tick(), 25);
  }

  /** soittaa lyhyen kappaleen ja palaa sitten taustamusiikkiin (tai hiljaisuuteen) */
  sting(id: string, then: string | null = null): void {
    const song = SONGS[id];
    this.play(id, true);
    if (song && then) {
      const ms = (song.loopBeats * 60) / song.bpm * 1000;
      const token = id;
      setTimeout(() => {
        if (this.wanted === token) this.play(then);
      }, ms);
    }
  }

  stop(): void {
    this.wanted = null;
    this.current?.fadeOut(0.6);
    this.current = null;
  }

  setIntensity(v: number): void {
    if (this.current) this.current.intensity = v;
  }

  private tick(): void {
    if (!audio.ctx || !this.current) return;
    this.current.schedule(audio.ctx.currentTime + 0.22);
  }
}

export const music = new MusicPlayer();
