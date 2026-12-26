import * as THREE from 'three';
import type { Projectile } from '../game/match';
import { glowSprite, softDotTex, starSpriteTex, std, textTex } from './common';

interface Crumb { alive: boolean; p: THREE.Vector3; v: THREE.Vector3; rot: THREE.Vector3; life: number; max: number; size: number }
interface Puff { sprite: THREE.Sprite; alive: boolean; v: THREE.Vector3; life: number; max: number; grow: number; fade: number }

const WORDS_LIGHT = ['PLÄTS!', 'LÄTS!', 'MÄIS!', 'PLÖTS!', 'LITS!'];
const WORDS_HEAVY = ['MÄISK!', 'KRUNTS!', 'TÖMPS!', 'JYSÄYS!', 'PLÄJÄYS!'];
const WORDS_BLOCK = ['KLONK!', 'KILK!', 'TÖK!'];
/** Janssonin kiusaus puhuu ruotsia */
const SV_LIGHT = ['PANG!', 'SMACK!', 'PLASK!', 'SMÄLL!'];
const SV_HEAVY = ['KRASCH!', 'DUNS!', 'BOM!', 'SKRÄLL!'];
const SV_BLOCK = ['NEJ DU!', 'NIX!', 'ICKE!'];

/** Hiukkaset: murut, höyry, kipinät, tekstipläjäykset ja ammusten mallit */
export class FX {
  readonly group = new THREE.Group();
  private crumbs: Crumb[] = [];
  private crumbMesh: THREE.InstancedMesh;
  private puffs: Puff[] = [];
  private texts: { s: THREE.Sprite; life: number; v: number }[] = [];
  private projViews = new Map<number, THREE.Object3D>();
  private shockRings: { m: THREE.Mesh; life: number }[] = [];
  private dummy = new THREE.Object3D();
  private color = new THREE.Color();
  readonly fxLight: THREE.PointLight;

  constructor(maxCrumbs: number) {
    this.crumbMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), std(0xffffff, { roughness: 0.8 }), maxCrumbs);
    this.crumbMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.crumbMesh.frustumCulled = false;
    this.crumbMesh.castShadow = false;
    for (let i = 0; i < maxCrumbs; i++) {
      this.crumbs.push({ alive: false, p: new THREE.Vector3(), v: new THREE.Vector3(), rot: new THREE.Vector3(), life: 0, max: 1, size: 0.05 });
      this.crumbMesh.setColorAt(i, this.color.setHex(0xffffff));
    }
    this.crumbMesh.count = maxCrumbs;
    this.group.add(this.crumbMesh);
    for (let i = 0; i < 60; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: softDotTex(), transparent: true, depthWrite: false, opacity: 0 }));
      s.visible = false;
      this.group.add(s);
      this.puffs.push({ sprite: s, alive: false, v: new THREE.Vector3(), life: 0, max: 1, grow: 1, fade: 1 });
    }
    this.fxLight = new THREE.PointLight(0xff8833, 0, 8, 1.6);
    this.group.add(this.fxLight);
  }

  /** murut lentävät osumasta laatikkoruoan värisinä */
  crumbBurst(x: number, y: number, dir: number, colors: number[], n: number, speed = 1): void {
    let made = 0;
    for (let i = 0; i < this.crumbs.length && made < n; i++) {
      const c = this.crumbs[i];
      if (c.alive) continue;
      c.alive = true;
      c.p.set(x, y, 0.3 + (Math.random() - 0.5) * 0.6);
      c.v.set(dir * (1.5 + Math.random() * 4) * speed, (2 + Math.random() * 5) * speed, (Math.random() - 0.3) * 3);
      c.rot.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      c.max = c.life = 0.9 + Math.random() * 0.8;
      c.size = 0.04 + Math.random() * 0.08;
      this.crumbMesh.setColorAt(i, this.color.setHex(colors[Math.floor(Math.random() * colors.length)]));
      made++;
    }
    if (this.crumbMesh.instanceColor) this.crumbMesh.instanceColor.needsUpdate = true;
  }

  puff(x: number, y: number, z: number, color: number, size: number, vy: number, life: number, additive = false, vx = 0): void {
    const p = this.puffs.find((q) => !q.alive);
    if (!p) return;
    p.alive = true;
    p.sprite.visible = true;
    p.sprite.position.set(x, y, z);
    const m = p.sprite.material as THREE.SpriteMaterial;
    m.color.setHex(color);
    m.blending = additive ? THREE.AdditiveBlending : THREE.NormalBlending;
    m.map = additive ? starSpriteTex() : softDotTex();
    m.rotation = Math.random() * Math.PI;
    p.sprite.scale.setScalar(size);
    p.v.set(vx + (Math.random() - 0.5) * 0.4, vy, (Math.random() - 0.5) * 0.3);
    p.max = p.life = life;
    p.grow = additive ? -size * 0.8 : size * 1.2;
    p.fade = additive ? 1 : 0.6;
  }

  dust(x: number, n = 5, color = 0xddd6cc): void {
    for (let i = 0; i < n; i++) this.puff(x + (Math.random() - 0.5) * 1.2, 0.15, 0.3 + Math.random() * 0.4, color, 0.4 + Math.random() * 0.3, 0.5 + Math.random() * 0.5, 0.6, false, (Math.random() - 0.5) * 2);
  }

  sparks(x: number, y: number, color: number, n: number): void {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      this.puff(x, y, 0.6, color, 0.35 + Math.random() * 0.3, Math.sin(a) * 3, 0.3, true, Math.cos(a) * 3);
    }
  }

  steam(x: number, y: number): void {
    this.puff(x + (Math.random() - 0.5) * 0.8, y, (Math.random() - 0.5) * 0.5, 0xffffff, 0.3, 0.7, 1.6);
  }

  popText(x: number, y: number, kind: 'light' | 'heavy' | 'block' | 'custom', custom?: string, color = '#ffe14d', swedish = false): void {
    const list = swedish
      ? (kind === 'heavy' ? SV_HEAVY : kind === 'block' ? SV_BLOCK : SV_LIGHT)
      : (kind === 'heavy' ? WORDS_HEAVY : kind === 'block' ? WORDS_BLOCK : WORDS_LIGHT);
    const word = custom ?? list[Math.floor(Math.random() * list.length)];
    const fill = kind === 'block' ? '#cfe8ff' : kind === 'heavy' ? '#ff5a3c' : color;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: textTex(word, fill, '#2a0f05'), transparent: true, depthWrite: false, depthTest: false }));
    const sc = kind === 'heavy' ? 0.95 : kind === 'custom' ? 1.0 : 0.7;
    s.scale.set(sc * 2, sc, 1);
    s.position.set(x + (Math.random() - 0.5) * 0.6, y + 0.7, 1);
    s.material.rotation = (Math.random() - 0.5) * 0.4;
    s.renderOrder = 10;
    this.group.add(s);
    this.texts.push({ s, life: 0.8, v: 1.2 });
  }

  shockwave(x: number): void {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.55, 32), new THREE.MeshBasicMaterial({ color: 0xffe0a0, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }));
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, 0.05, 0);
    this.group.add(m);
    this.shockRings.push({ m, life: 0.6 });
  }

  private makeProj(p: Projectile): THREE.Object3D {
    const g = new THREE.Group();
    switch (p.kind) {
      case 'carrot': {
        const body = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.6, 8), std(0xff7a1a, { roughness: 0.5 }));
        body.rotation.z = -Math.PI / 2;
        const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.2, 5), std(0x3a9a2a));
        leaf.rotation.z = Math.PI / 2;
        leaf.position.x = -0.38;
        g.add(body, leaf);
        break;
      }
      case 'fireball': {
        const core = new THREE.Mesh(new THREE.SphereGeometry(0.38, 16, 12), std(0xff8a1a, { emissive: 0xff5a00, emissiveIntensity: 2.2, roughness: 0.4 }));
        g.add(core, glowSprite(0xff7a20, 2.2, 0.9), glowSprite(0xffe08a, 1.0, 0.9));
        break;
      }
      case 'raisin': {
        const r = new THREE.Mesh(new THREE.DodecahedronGeometry(0.17, 0), std(0x2a1016, { roughness: 0.95 }));
        r.scale.set(1, 0.75, 0.85);
        g.add(r);
        break;
      }
      case 'taunt': {
        const bubble = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 10), std(0xffffff, { roughness: 0.7 }));
        bubble.scale.set(1.35, 0.85, 0.35);
        const tail = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.3, 4), std(0xffffff, { roughness: 0.7 }));
        tail.position.set(-0.4, -0.28, 0);
        tail.rotation.z = -2.3;
        const word = new THREE.Sprite(new THREE.SpriteMaterial({ map: textTex('TÖNT!', '#005293', '#fecb00'), transparent: true, depthWrite: false }));
        word.scale.set(0.95, 0.475, 1);
        word.position.z = 0.2;
        g.add(bubble, tail, word);
        break;
      }
      case 'beet': {
        const m = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), std(0x9e1a4a, { roughness: 0.15 }));
        m.scale.set(1.5, 0.6, 1);
        g.add(m);
        break;
      }
      case 'root': {
        const m = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.11, 0.9, 8), std(0x7a1e3e, { roughness: 0.6 }));
        m.rotation.z = Math.PI / 2;
        const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.25, 5), std(0x3f8f2a));
        leaf.rotation.z = Math.PI / 2;
        leaf.position.x = -0.55;
        g.add(m, leaf);
        break;
      }
      case 'fish': {
        const silver = std(0xc0ccd4, { metalness: 0.6, roughness: 0.3 });
        const body = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 8), silver);
        body.scale.set(1.8, 0.6, 0.5);
        const tail = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.22, 3), silver);
        tail.rotation.z = Math.PI / 2;
        tail.position.x = -0.42;
        tail.scale.set(1, 1, 0.3);
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 4), std(0x111111));
        eye.position.set(0.24, 0.04, 0.09);
        g.add(body, tail, eye);
        break;
      }
      case 'ketchup': {
        const blob = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 8), std(0xc8141e, { roughness: 0.2 }));
        blob.scale.set(1.6, 0.8, 0.8);
        const drop = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), std(0xd8202a, { roughness: 0.2 }));
        drop.position.set(-0.35, -0.05, 0.05);
        g.add(blob, drop);
        break;
      }
      case 'jam': {
        const puddle = new THREE.Mesh(new THREE.CircleGeometry(0.75, 24), std(0x9a0c22, { roughness: 0.12, metalness: 0.1 }));
        puddle.rotation.x = -Math.PI / 2;
        puddle.scale.set(1, 0.6, 1);
        g.add(puddle);
        const berry = std(0xc8102a, { roughness: 0.25 });
        const bg = new THREE.SphereGeometry(0.06, 8, 6);
        for (let i = 0; i < 10; i++) {
          const b = new THREE.Mesh(bg, berry);
          const a = (i / 10) * Math.PI * 2, d = 0.15 + (i % 3) * 0.17;
          b.position.set(Math.cos(a) * d, 0.03, Math.sin(a) * d * 0.6);
          g.add(b);
        }
        break;
      }
      case 'mash': {
        const blob = new THREE.Mesh(new THREE.IcosahedronGeometry(0.34, 1), std(0xf7ecc8, { roughness: 0.8 }));
        blob.scale.set(1.2, 0.9, 1);
        const meat = new THREE.Mesh(new THREE.IcosahedronGeometry(0.18, 0), std(0x7a4428, { roughness: 0.9 }));
        meat.position.set(0.12, -0.12, 0.1);
        g.add(blob, meat);
        break;
      }
      case 'cloud': {
        for (let i = 0; i < 9; i++) {
          const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: softDotTex(), color: i % 3 === 0 ? 0xb8c860 : 0x8fa83a, transparent: true, opacity: 0.42, depthWrite: false }));
          const a = (i / 9) * Math.PI * 2;
          s.position.set(Math.cos(a) * 0.65, Math.sin(a) * 0.35, (i % 2) * 0.2 - 0.1);
          s.scale.setScalar(1.1 + (i % 3) * 0.25);
          s.userData.a = a;
          g.add(s);
        }
        break;
      }
      case 'shockwave': {
        const m = new THREE.Mesh(new THREE.ConeGeometry(0.4, 0.7, 6, 1, true), new THREE.MeshBasicMaterial({ color: 0xffd38a, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide }));
        m.position.y = 0.2;
        g.add(m);
        break;
      }
    }
    this.group.add(g);
    return g;
  }

  syncProjectiles(list: Projectile[], dt: number, time: number): void {
    const seen = new Set<number>();
    let fire: Projectile | null = null;
    for (const p of list) {
      seen.add(p.id);
      let v = this.projViews.get(p.id);
      if (!v) {
        v = this.makeProj(p);
        this.projViews.set(p.id, v);
      }
      v.position.set(p.x, p.y, 0.1);
      if (p.kind === 'carrot') {
        v.rotation.z = Math.atan2(p.vy, p.vx) + (p.vx < 0 ? 0 : 0);
        v.scale.x = 1;
        if (p.vx < 0) v.rotation.z = Math.atan2(p.vy, p.vx);
        v.rotation.x += dt * 12;
      } else if (p.kind === 'raisin') {
        v.rotation.x += dt * 8;
        v.rotation.z += dt * 5;
      } else if (p.kind === 'fireball') {
        fire = p;
        v.rotation.y = time * 6;
        if (Math.random() < 0.6) this.puff(p.x - Math.sign(p.vx) * 0.3, p.y + (Math.random() - 0.5) * 0.3, 0.1, 0xff6a10, 0.5, 0.6, 0.4, true);
      } else if (p.kind === 'taunt') {
        v.scale.x = Math.sign(p.vx) || 1;
        v.children[2].scale.x = 0.95 * (Math.sign(p.vx) || 1);
        v.position.y = p.y + Math.sin(time * 9 + p.id) * 0.06;
        v.rotation.z = Math.sin(time * 7) * 0.08;
      } else if (p.kind === 'beet') {
        v.scale.set(1 + Math.sin(time * 25) * 0.1, 1 + Math.random() * 0.25, 1);
        if (Math.random() < 0.5) this.puff(p.x, 0.25, 0.1, 0x9e1a4a, 0.35, 0.8, 0.4);
      } else if (p.kind === 'root') {
        v.scale.x = Math.sign(p.vx) || 1;
      } else if (p.kind === 'fish') {
        v.scale.x = Math.sign(p.vx) || 1;
        v.rotation.y = Math.sin(time * 30 + p.id) * 0.4;
      } else if (p.kind === 'ketchup') {
        v.rotation.z = Math.atan2(p.vy, p.vx);
        if (Math.random() < 0.4) this.puff(p.x - Math.sign(p.vx) * 0.3, p.y, 0.1, 0xc8141e, 0.18, -0.5, 0.35);
      } else if (p.kind === 'jam') {
        v.position.set(p.x, 0.03, 0.3);
        const fade = Math.min(1, (p.life - p.age) / 40);
        v.scale.setScalar(fade * (1 + Math.sin(time * 3) * 0.03));
      } else if (p.kind === 'mash') {
        v.rotation.z += dt * 4;
        if (Math.random() < 0.3) this.puff(p.x, p.y, 0.1, 0xffffff, 0.25, 0.6, 0.5);
      } else if (p.kind === 'cloud') {
        const fadeIn = Math.min(1, p.age / 20), fadeOut = Math.min(1, (p.life - p.age) / 40);
        v.children.forEach((c, i) => {
          const s = c as THREE.Sprite;
          const a = (s.userData.a as number) + time * 0.6;
          s.position.set(Math.cos(a) * 0.7, Math.sin(a * 1.3) * 0.35, s.position.z);
          (s.material as THREE.SpriteMaterial).opacity = 0.42 * fadeIn * fadeOut;
          s.material.rotation = time * 0.3 + i;
        });
        if (Math.random() < 0.25) this.puff(p.x + (Math.random() - 0.5) * 1.6, p.y + 0.3, 0.2, 0x9fb850, 0.5, 0.5, 1.0);
      } else if (p.kind === 'shockwave') {
        v.scale.set(1 + Math.sin(time * 30) * 0.15, 1 + Math.random() * 0.4, 1);
        if (Math.random() < 0.5) this.dust(p.x, 1, 0xe8dcc8);
      }
    }
    for (const [id, v] of this.projViews) {
      if (!seen.has(id)) {
        this.group.remove(v);
        v.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
        this.projViews.delete(id);
      }
    }
    if (fire) {
      this.fxLight.position.set(fire.x, fire.y, 0.8);
      this.fxLight.intensity = 12 + Math.random() * 4;
    } else this.fxLight.intensity = Math.max(0, this.fxLight.intensity - dt * 60);
  }

  clear(): void {
    for (const c of this.crumbs) c.alive = false;
    for (const p of this.puffs) {
      p.alive = false;
      p.sprite.visible = false;
    }
    for (const t of this.texts) this.group.remove(t.s);
    this.texts = [];
    this.syncProjectiles([], 0, 0);
  }

  update(dt: number, floorY = 0): void {
    for (let i = 0; i < this.crumbs.length; i++) {
      const c = this.crumbs[i];
      if (c.alive) {
        c.life -= dt;
        c.v.y -= 16 * dt;
        c.p.addScaledVector(c.v, dt);
        if (c.p.y < floorY + c.size / 2) {
          c.p.y = floorY + c.size / 2;
          c.v.y *= -0.3;
          c.v.x *= 0.6;
          c.v.z *= 0.6;
        } else c.rot.addScalar(dt * 8);
        if (c.life <= 0) c.alive = false;
      }
      const s = c.alive ? c.size * Math.min(1, c.life * 3) : 0;
      this.dummy.position.copy(c.p);
      this.dummy.rotation.set(c.rot.x, c.rot.y, c.rot.z);
      this.dummy.scale.set(s, s * 0.8, s);
      this.dummy.updateMatrix();
      this.crumbMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.crumbMesh.instanceMatrix.needsUpdate = true;

    for (const p of this.puffs) {
      if (!p.alive) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.alive = false;
        p.sprite.visible = false;
        continue;
      }
      p.sprite.position.addScaledVector(p.v, dt);
      const s = Math.max(0.01, p.sprite.scale.x + p.grow * dt);
      p.sprite.scale.setScalar(s);
      (p.sprite.material as THREE.SpriteMaterial).opacity = (p.life / p.max) * p.fade;
    }

    for (let i = this.texts.length - 1; i >= 0; i--) {
      const t = this.texts[i];
      t.life -= dt;
      t.s.position.y += t.v * dt;
      t.v *= 0.9;
      const k = Math.min(1, (0.8 - t.life) * 10);
      t.s.material.opacity = Math.min(1, t.life * 3);
      t.s.scale.multiplyScalar(k < 1 ? 1.04 : 1);
      if (t.life <= 0) {
        this.group.remove(t.s);
        t.s.material.dispose();
        this.texts.splice(i, 1);
      }
    }

    for (let i = this.shockRings.length - 1; i >= 0; i--) {
      const r = this.shockRings[i];
      r.life -= dt;
      const k = 1 - r.life / 0.6;
      r.m.scale.setScalar(1 + k * 8);
      (r.m.material as THREE.MeshBasicMaterial).opacity = 0.8 * (1 - k);
      if (r.life <= 0) {
        this.group.remove(r.m);
        r.m.geometry.dispose();
        this.shockRings.splice(i, 1);
      }
    }
  }
}
