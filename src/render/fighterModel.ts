import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { CharDef } from '../game/characters';
import type { Fighter } from '../game/fighter';
import { params } from '../core/params';
import { trophyOf } from '../core/storage';
import { canvasTex, crustTex, foodSideTex, hex, rng, shade, starSpriteTex, std } from './common';

const UP = new THREE.Vector3(0, 1, 0);
const XAXIS = new THREE.Vector3(1, 0, 0);
const PIVOT_Y = 0.72;

// mittasuhteet (jalkapohjista)
const LEG_H = 0.2;
const DISH_Y0 = LEG_H, DISH_H = 0.4;
const FOOD_Y0 = LEG_H + 0.04, FOOD_H = 1.12;
const FOOD_TOP = FOOD_Y0 + FOOD_H;
const FOOD_W = 1.42, FOOD_D = 1.02;
const FACE_Z = FOOD_D / 2 + 0.006;

const shoulderF = new THREE.Vector3(0.68, 0.84, 0.12);
const shoulderR = new THREE.Vector3(-0.68, 0.84, 0.12);
const guardF = new THREE.Vector3(1.0, 0.98, 0.32);
const guardR = new THREE.Vector3(-0.98, 0.86, 0.3);

function dishMaterial(def: CharDef): THREE.Material {
  const d = def.dish;
  switch (d.kind) {
    case 'glass':
      return new THREE.MeshPhysicalMaterial({ color: d.color, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.38, clearcoat: 1, clearcoatRoughness: 0.05, depthWrite: false });
    case 'foil': {
      const r = rng(31);
      const bump = canvasTex(128, 128, (g, w, h) => {
        g.fillStyle = '#808080';
        g.fillRect(0, 0, w, h);
        for (let i = 0; i < 70; i++) {
          g.strokeStyle = r() < 0.5 ? '#bbb' : '#444';
          g.lineWidth = 1 + r() * 2;
          g.beginPath();
          g.moveTo(r() * w, r() * h);
          g.lineTo(r() * w, r() * h);
          g.stroke();
        }
      }, undefined, false);
      return std(d.color, { metalness: 0.9, roughness: 0.32, bumpMap: bump, bumpScale: 2.5 });
    }
    case 'iron':
      return std(d.color, { metalness: 0.65, roughness: 0.55 });
    case 'terracotta':
      return std(d.color, { roughness: 0.92 });
    case 'enamel':
    case 'ceramic':
    default:
      return std(d.color, { roughness: 0.22 });
  }
}

/** Laatikkohahmon 3D-malli ja proseduraaliset animaatiot */
export class FighterView {
  readonly root = new THREE.Group();
  readonly blob: THREE.Mesh;
  private pivot = new THREE.Group();
  private inner = new THREE.Group();
  private legF = new THREE.Group();
  private legR = new THREE.Group();
  private armF: THREE.Mesh;
  private armR: THREE.Mesh;
  private mittF = new THREE.Group();
  private mittR = new THREE.Group();
  private eyes: THREE.Group[] = [];
  private pupils: THREE.Mesh[] = [];
  private koMarks: THREE.Group[] = [];
  private brows: THREE.Mesh[] = [];
  private mouths: Record<string, THREE.Object3D> = {};
  private bruises: THREE.Object3D[] = [];
  private stars = new THREE.Group();
  private flashMats: THREE.MeshStandardMaterial[] = [];
  private flash = 0;
  private flashColor = new THREE.Color(0xffffff);
  private blink = 0;
  private blinkTimer = 2;
  private squash = 0;
  private wasGrounded = true;
  private walkPhase = 0;
  private spin = 0;
  private lean = 0;
  private lyingT = 0;
  readonly def: CharDef;
  /** näkymän sijainti (interpoloitu) */
  readonly pos = new THREE.Vector3();

  constructor(def: CharDef, shadow = false) {
    this.def = def;
    const tint = (c: number) => (shadow ? shade(c, 0.45) : c);
    const food = { base: tint(def.food.base), light: tint(def.food.light), dark: tint(def.food.dark), crust: tint(def.food.crust) };

    this.root.add(this.pivot);
    this.pivot.position.y = PIVOT_Y;
    this.pivot.add(this.inner);
    this.inner.position.y = -PIVOT_Y;

    const seed = def.id.length * 977 + def.food.base;
    const foodMat = std(0xffffff, { map: foodSideTex(food.base, food.light, food.dark, seed), roughness: 0.75 });
    const ct = crustTex(food.base, food.crust, seed + 3);
    const crustMat = std(0xffffff, { map: ct.map, bumpMap: ct.bump, bumpScale: 3, roughness: 0.85 });
    this.flashMats.push(foodMat, crustMat);

    // ruoka
    const foodMesh = new THREE.Mesh(new RoundedBoxGeometry(FOOD_W, FOOD_H, FOOD_D, 3, 0.13), foodMat);
    foodMesh.position.y = FOOD_Y0 + FOOD_H / 2;
    this.inner.add(foodMesh);
    const crust = new THREE.Mesh(new RoundedBoxGeometry(FOOD_W + 0.03, 0.12, FOOD_D + 0.03, 2, 0.05), crustMat);
    crust.position.y = FOOD_TOP - 0.03;
    this.inner.add(crust);

    // vuoka
    const dmat = dishMaterial(def);
    const dish = new THREE.Mesh(new RoundedBoxGeometry(FOOD_W + 0.18, DISH_H, FOOD_D + 0.16, 3, 0.09), dmat);
    dish.position.y = DISH_Y0 + DISH_H / 2;
    dish.renderOrder = 2;
    this.inner.add(dish);
    if (def.dish.kind === 'enamel' || def.dish.kind === 'ceramic') {
      const rim = new THREE.Mesh(new RoundedBoxGeometry(FOOD_W + 0.2, 0.06, FOOD_D + 0.18, 2, 0.03), std(def.dish.rim, { roughness: 0.3 }));
      rim.position.y = DISH_Y0 + DISH_H - 0.02;
      this.inner.add(rim);
    }
    // kahvat
    const handleMat = def.dish.kind === 'glass' ? std(def.dish.rim, { roughness: 0.1, transparent: true, opacity: 0.6 }) : (dmat as THREE.MeshStandardMaterial);
    for (const s of [-1, 1]) {
      const h = new THREE.Mesh(new RoundedBoxGeometry(0.16, 0.08, 0.5, 2, 0.03), handleMat);
      h.position.set(s * (FOOD_W / 2 + 0.15), DISH_Y0 + DISH_H - 0.06, 0);
      this.inner.add(h);
    }

    this.addGarnish(def, food);
    this.addFace(shadow);

    // jalat
    const legMat = std(0x3b2a20, { roughness: 0.6 });
    const shoeMat = std(tint(def.mitt.color), { roughness: 0.5 });
    for (const [leg, x] of [[this.legF, 0.36], [this.legR, -0.36]] as const) {
      leg.position.set(x, LEG_H + 0.02, 0.05);
      const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, LEG_H, 8), legMat);
      shin.position.y = -LEG_H / 2;
      const shoe = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 8), shoeMat);
      shoe.scale.set(1.5, 0.6, 1);
      shoe.position.set(0.06, -LEG_H, 0);
      leg.add(shin, shoe);
      this.inner.add(leg);
    }

    // kädet: "nuudelikädet" ja patakintaat
    const armMat = std(0x3b2a20, { roughness: 0.6 });
    const armGeo = new THREE.CylinderGeometry(0.05, 0.05, 1, 8);
    armGeo.translate(0, 0.5, 0);
    this.armF = new THREE.Mesh(armGeo, armMat);
    this.armR = new THREE.Mesh(armGeo, armMat);
    this.inner.add(this.armF, this.armR);
    const mittMat = std(tint(def.mitt.color), { roughness: 0.85 });
    const cuffMat = std(tint(def.mitt.pattern), { roughness: 0.9 });
    this.flashMats.push(mittMat);
    for (const m of [this.mittF, this.mittR]) {
      const palm = new THREE.Mesh(new RoundedBoxGeometry(0.3, 0.3, 0.24, 2, 0.1), mittMat);
      palm.position.x = 0.13;
      const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.1, 4, 8), mittMat);
      thumb.position.set(0.1, 0.12, 0.1);
      thumb.rotation.z = -0.6;
      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.13, 0.1, 12), cuffMat);
      cuff.rotation.z = Math.PI / 2;
      cuff.position.x = -0.04;
      // kintaan ruutukuvio
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.31, 0.25), cuffMat);
      stripe.position.x = 0.15;
      m.add(palm, thumb, cuff, stripe);
      this.inner.add(m);
    }

    // huimaustähdet
    const starMat = new THREE.SpriteMaterial({ map: starSpriteTex(), color: 0xffe066, transparent: true, depthWrite: false });
    for (let i = 0; i < 3; i++) {
      const s = new THREE.Sprite(starMat);
      s.scale.setScalar(0.28);
      this.stars.add(s);
    }
    this.stars.position.y = FOOD_TOP + 0.45;
    this.stars.visible = false;
    this.inner.add(this.stars);

    // cup-palkinnot: kruunu (Laatikoista parhain -cup) tai tonttulakki (Joululaatikko-cup)
    if (!shadow) {
      const trophy = params.trophy === 'hat' || params.trophy === 'crown' ? params.trophy : trophyOf(def.id);
      if (trophy === 'crown') this.addCrown(true);
      else if (trophy === 'hat') this.addHat();
    }

    this.root.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) o.castShadow = true;
    });

    this.blob = new THREE.Mesh(
      new THREE.CircleGeometry(0.85, 24),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.32, depthWrite: false }),
    );
    this.blob.rotation.x = -Math.PI / 2;
    this.blob.renderOrder = 1;
  }

  private addGarnish(def: CharDef, food: { base: number; light: number; dark: number; crust: number }): void {
    const top = FOOD_TOP + 0.03;
    const r = rng(def.food.base);
    const g = new THREE.Group();
    const scatter = (n: number, make: () => THREE.Mesh) => {
      for (let i = 0; i < n; i++) {
        const m = make();
        m.position.set((r() - 0.5) * (FOOD_W - 0.3), top, (r() - 0.5) * (FOOD_D - 0.3));
        m.rotation.y = r() * Math.PI * 2;
        g.add(m);
      }
    };
    switch (def.garnish) {
      case 'crumbs': {
        const mat = std(shade(food.crust, 0.8), { roughness: 0.9 });
        const geo = new THREE.BoxGeometry(0.07, 0.04, 0.06);
        scatter(26, () => new THREE.Mesh(geo, mat));
        break;
      }
      case 'butter': {
        const b = new THREE.Mesh(new RoundedBoxGeometry(0.3, 0.12, 0.26, 2, 0.04), std(0xfff07a, { roughness: 0.3 }));
        b.position.set(0.1, top + 0.03, 0.05);
        b.rotation.y = 0.4;
        const melt = new THREE.Mesh(new THREE.CircleGeometry(0.32, 20), std(0xffe45c, { roughness: 0.15, transparent: true, opacity: 0.8 }));
        melt.rotation.x = -Math.PI / 2;
        melt.position.set(0.1, top - 0.015, 0.05);
        g.add(melt, b);
        break;
      }
      case 'carrot': {
        const mat = std(0xff7a1a, { roughness: 0.5 });
        const geo = new THREE.CylinderGeometry(0.09, 0.09, 0.03, 12);
        scatter(7, () => new THREE.Mesh(geo, mat));
        const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.25, 5), std(0x3a9a2a));
        leaf.position.set(-0.2, top + 0.1, 0);
        leaf.rotation.z = 0.5;
        g.add(leaf);
        break;
      }
      case 'pecan': {
        const mat = std(0x6b3a1a, { roughness: 0.6 });
        const geo = new THREE.SphereGeometry(0.09, 10, 6);
        scatter(9, () => {
          const m = new THREE.Mesh(geo, mat);
          m.scale.set(1.5, 0.45, 0.8);
          return m;
        });
        break;
      }
      case 'macaroni': {
        const mat = std(0xffd35a, { roughness: 0.45 });
        const geo = new THREE.TorusGeometry(0.07, 0.03, 6, 10, Math.PI);
        scatter(22, () => {
          const m = new THREE.Mesh(geo, mat);
          m.rotation.x = -Math.PI / 2 + (r() - 0.5);
          return m;
        });
        const cheese = std(0xc06a1a, { roughness: 0.7 });
        const cg = new THREE.CircleGeometry(0.12, 10);
        scatter(6, () => {
          const m = new THREE.Mesh(cg, cheese);
          m.rotation.x = -Math.PI / 2;
          m.position.y = top - 0.02;
          return m;
        });
        break;
      }
      case 'raisins': {
        const mat = std(0x1e0d10, { roughness: 0.95 });
        const geo = new THREE.SphereGeometry(0.06, 8, 6);
        scatter(14, () => {
          const m = new THREE.Mesh(geo, mat);
          m.scale.set(1, 0.6, 0.8);
          return m;
        });
        const jam = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 10), std(0xb3102a, { roughness: 0.15 }));
        jam.scale.set(1.3, 0.35, 1);
        jam.position.set(0.25, top, 0.1);
        g.add(jam);
        break;
      }
      case 'beet': {
        // punajuurikuutioita ja smetanatilkka tillillä
        const beet = std(0x7a0e38, { roughness: 0.4 });
        const cube = new THREE.BoxGeometry(0.09, 0.07, 0.09);
        scatter(18, () => new THREE.Mesh(cube, beet));
        const cream = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 10), std(0xfbf7ee, { roughness: 0.6 }));
        cream.scale.set(1.2, 0.45, 1);
        cream.position.set(0.15, top + 0.02, 0.05);
        const dill = std(0x3f8f2a, { roughness: 0.7 });
        for (let i = 0; i < 5; i++) {
          const d = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.16, 4), dill);
          d.position.set(0.15 + (r() - 0.5) * 0.2, top + 0.1, 0.05 + (r() - 0.5) * 0.15);
          d.rotation.set((r() - 0.5) * 1.2, 0, (r() - 0.5) * 1.2);
          g.add(d);
        }
        g.add(cream);
        break;
      }
      case 'jansson': {
        // ristiin meneviä perunatikkuja, kilohailifileitä ja pieni Ruotsin lippu hammastikussa
        const potato = std(0xf4dc9a, { roughness: 0.55 });
        const stick = new THREE.BoxGeometry(0.42, 0.045, 0.045);
        scatter(26, () => {
          const m = new THREE.Mesh(stick, potato);
          m.position.y = top + 0.03;
          m.rotation.x = (r() - 0.5) * 0.3;
          return m;
        });
        const sprat = std(0x8a6a58, { metalness: 0.3, roughness: 0.4 });
        const fil = new THREE.BoxGeometry(0.3, 0.03, 0.07);
        scatter(6, () => {
          const m = new THREE.Mesh(fil, sprat);
          m.position.y = top + 0.06;
          return m;
        });
        const flag = new THREE.Group();
        const pick = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.5, 6), std(0xe8d2a0));
        pick.position.y = 0.25;
        const tex = canvasTex(60, 38, (c, w, h) => {
          c.fillStyle = '#005293';
          c.fillRect(0, 0, w, h);
          c.fillStyle = '#fecb00';
          c.fillRect(16, 0, 9, h);
          c.fillRect(0, 14, w, 10);
        });
        const cloth = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.165), new THREE.MeshStandardMaterial({ map: tex, side: THREE.DoubleSide, roughness: 0.8 }));
        cloth.position.set(0.13, 0.42, 0);
        flag.add(pick, cloth);
        flag.position.set(-0.45, top, 0.1);
        flag.rotation.z = 0.12;
        g.add(flag);
        break;
      }
      case 'fish': {
        // kuoresta sojottavia hopeisia silakanpyrstöjä
        const silver = std(0xb8c4cc, { metalness: 0.6, roughness: 0.3 });
        const fin = new THREE.ConeGeometry(0.09, 0.22, 3);
        for (let i = 0; i < 5; i++) {
          const tail = new THREE.Group();
          const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.16, 6), silver);
          const f1 = new THREE.Mesh(fin, silver);
          f1.position.y = 0.14;
          f1.rotation.z = Math.PI;
          f1.scale.set(1.4, 0.7, 0.3);
          tail.add(stem, f1);
          tail.position.set((i - 2) * (FOOD_W - 0.4) / 4, top + 0.06, (r() - 0.5) * (FOOD_D - 0.4));
          tail.rotation.set((r() - 0.5) * 0.5, r() * 3, (r() - 0.5) * 0.6);
          g.add(tail);
        }
        const dill = std(0x3f8f2a, { roughness: 0.7 });
        const dg = new THREE.BoxGeometry(0.03, 0.012, 0.05);
        scatter(16, () => {
          const m = new THREE.Mesh(dg, dill);
          m.position.y = top + 0.01;
          return m;
        });
        break;
      }
      case 'mash': {
        // pursotettuja perunasosehuippuja, kärjet ruskistuneet
        const cream = std(0xf7ecc8, { roughness: 0.85 });
        const brown = std(0xc8863a, { roughness: 0.8 });
        const peak = new THREE.ConeGeometry(0.11, 0.2, 8);
        const tip = new THREE.SphereGeometry(0.045, 8, 6);
        for (let ix = 0; ix < 5; ix++) {
          for (let iz = 0; iz < 3; iz++) {
            const m = new THREE.Mesh(peak, cream);
            const x = (ix - 2) * (FOOD_W - 0.35) / 4 + (r() - 0.5) * 0.05;
            const z = (iz - 1) * (FOOD_D - 0.35) / 2 + (r() - 0.5) * 0.05;
            m.position.set(x, top + 0.08, z);
            m.rotation.y = r() * 3;
            const t = new THREE.Mesh(tip, brown);
            t.position.set(x, top + 0.17, z);
            g.add(m, t);
          }
        }
        const parsley = std(0x2f7d2a, { roughness: 0.7 });
        const pg = new THREE.BoxGeometry(0.035, 0.015, 0.035);
        scatter(14, () => {
          const m = new THREE.Mesh(pg, parsley);
          m.position.y = top + 0.1 + r() * 0.06;
          return m;
        });
        break;
      }
      case 'cabbage': {
        // haudutettuja kaalinlehtiä ja puolukoita
        const leafMat = std(0x8fae4a, { roughness: 0.55, side: THREE.DoubleSide });
        const leafGeo = new THREE.SphereGeometry(0.16, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.35);
        scatter(9, () => {
          const m = new THREE.Mesh(leafGeo, leafMat);
          m.scale.set(1.2, 0.5, 0.8);
          m.position.y = top - 0.04;
          return m;
        });
        const berry = std(0xc2102a, { roughness: 0.25 });
        const bg = new THREE.SphereGeometry(0.045, 8, 6);
        for (let i = 0; i < 12; i++) {
          const m = new THREE.Mesh(bg, berry);
          const a = r() * Math.PI * 2, d = r() * 0.16;
          m.position.set(-0.3 + Math.cos(a) * d, top + 0.03, 0.12 + Math.sin(a) * d);
          g.add(m);
        }
        break;
      }
    }
    // garnishin y-korjaus: kaikki pinnalla
    g.children.forEach((c) => {
      if (c.position.y === top) c.position.y = top + 0.01;
    });
    this.inner.add(g);
  }

  private addFace(shadow: boolean): void {
    const face = new THREE.Group();
    face.position.z = FACE_Z;
    this.inner.add(face);
    const white = std(0xffffff, { roughness: 0.25 });
    const black = std(0x101010, { roughness: 0.2 });
    const eyeY = 1.1;
    for (const s of [-1, 1]) {
      const eye = new THREE.Group();
      eye.position.set(s * 0.27, eyeY, 0);
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.15, 16, 12), white);
      ball.scale.set(1, 1.15, 0.45);
      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 8), shadow ? std(0xff2020, { emissive: 0xff0000, emissiveIntensity: 2 }) : black);
      pupil.scale.set(1, 1.1, 0.5);
      pupil.position.set(0.04, -0.01, 0.06);
      const shine = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 4), white);
      shine.position.set(0.025, 0.03, 0.04);
      pupil.add(shine);
      eye.add(ball, pupil);
      const ko = new THREE.Group();
      for (const a of [-1, 1]) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.05, 0.03), black);
        bar.rotation.z = a * 0.785;
        ko.add(bar);
      }
      ko.position.z = 0.07;
      ko.visible = false;
      eye.add(ko);
      face.add(eye);
      this.eyes.push(eye);
      this.pupils.push(pupil);
      this.koMarks.push(ko);
      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.055, 0.04), std(shade(this.def.food.crust, 0.6)));
      brow.position.set(s * 0.27, eyeY + 0.24, 0.02);
      face.add(brow);
      this.brows.push(brow);
      // posket
      const cheek = new THREE.Mesh(new THREE.CircleGeometry(0.09, 16), new THREE.MeshBasicMaterial({ color: 0xff6f8f, transparent: true, opacity: 0.35, depthWrite: false }));
      cheek.position.set(s * 0.47, 0.86, 0.004);
      face.add(cheek);
      // mustelmat silmien ympärillä (kuten edellisessä versiossa)
      const bruise = new THREE.Mesh(new THREE.CircleGeometry(0.22, 20), new THREE.MeshBasicMaterial({ color: 0x4a1f5c, transparent: true, opacity: 0.75, depthWrite: false }));
      bruise.position.set(s * 0.27, eyeY - 0.02, -0.001);
      bruise.scale.set(1, 1.1, 1);
      bruise.visible = false;
      face.add(bruise);
      this.bruises[s === 1 ? 0 : 1] = bruise;
    }
    // laastari
    const plaster = new THREE.Group();
    const pm = std(0xf2c9a0, { roughness: 0.8 });
    for (const a of [-1, 1]) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.08, 0.01), pm);
      b.rotation.z = a * 0.7;
      plaster.add(b);
    }
    plaster.position.set(-0.5, 0.75, 0.01);
    plaster.visible = false;
    face.add(plaster);
    this.bruises[2] = plaster;

    const mouthY = 0.78;
    const dark = std(0x3a0d0d, { roughness: 0.4 });
    const smile = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.032, 8, 18, Math.PI), black);
    smile.rotation.z = Math.PI;
    smile.position.set(0, mouthY + 0.08, 0.01);
    const big = new THREE.Group();
    const bigShape = new THREE.Mesh(new THREE.CircleGeometry(0.17, 20, Math.PI, Math.PI), dark);
    bigShape.position.set(0, mouthY + 0.05, 0.01);
    const tongue = new THREE.Mesh(new THREE.CircleGeometry(0.07, 12), std(0xe0506a));
    tongue.position.set(0, mouthY - 0.05, 0.012);
    big.add(bigShape, tongue);
    const frown = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.03, 8, 18, Math.PI), black);
    frown.position.set(0, mouthY - 0.07, 0.01);
    const open = new THREE.Mesh(new THREE.SphereGeometry(0.1, 14, 10), dark);
    open.scale.set(1, 1.2, 0.3);
    open.position.set(0, mouthY, 0.01);
    const grit = new THREE.Group();
    const gw = new THREE.Mesh(new RoundedBoxGeometry(0.34, 0.11, 0.02, 2, 0.02), white);
    const gl = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.012, 0.025), black);
    grit.add(gw, gl);
    for (const x of [-0.08, 0, 0.08]) {
      const t = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.11, 0.025), black);
      t.position.x = x;
      grit.add(t);
    }
    grit.position.set(0, mouthY, 0.01);
    const wavy = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.025, 6, 12), black);
    wavy.scale.set(1.6, 0.8, 1);
    wavy.position.set(0, mouthY, 0.01);
    this.mouths = { smile, big, frown, open, grit, wavy };
    for (const m of Object.values(this.mouths)) {
      m.visible = false;
      face.add(m);
    }
  }

  /** voittajan kruunu */
  /** Pieni tonttulakki vinossa laatikon päällä. */
  addHat(): void {
    const hat = new THREE.Group();
    const red = std(0xc8102e, { roughness: 0.75 });
    const white = std(0xfaf7f2, { roughness: 0.95 });
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.46, 18), red);
    cone.position.y = 0.25;
    cone.rotation.z = -0.35;
    cone.position.x = 0.06;
    const brim = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.065, 8, 22), white);
    brim.rotation.x = Math.PI / 2;
    brim.position.y = 0.04;
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 8), white);
    pom.position.set(0.15, 0.47, 0);
    hat.add(cone, brim, pom);
    hat.position.set(0.32, FOOD_TOP + 0.08, 0.05);
    hat.rotation.z = -0.15;
    this.inner.add(hat);
  }

  addCrown(small = false): void {
    const gold = std(0xffc63a, { metalness: 0.9, roughness: 0.25, emissive: 0x4a3000, emissiveIntensity: 0.5 });
    const crown = new THREE.Group();
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.38, 0.22, 24, 1, true), gold);
    band.material.side = THREE.DoubleSide;
    crown.add(band);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.26, 6), gold);
      spike.position.set(Math.cos(a) * 0.4, 0.22, Math.sin(a) * 0.4);
      const gem = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), std(i % 2 ? 0xd0102a : 0x1a60d0, { roughness: 0.1 }));
      gem.position.set(Math.cos(a) * 0.41, 0.0, Math.sin(a) * 0.41);
      crown.add(spike, gem);
    }
    if (small) {
      crown.scale.setScalar(0.55);
      crown.position.set(0.3, FOOD_TOP + 0.15, 0.05);
    } else crown.position.set(0, FOOD_TOP + 0.16, 0);
    crown.rotation.z = -0.12;
    this.inner.add(crown);
  }

  setFlash(color: number, amount = 1): void {
    this.flash = amount;
    this.flashColor.setHex(color);
  }

  private placeArm(arm: THREE.Mesh, mitt: THREE.Group, shoulder: THREE.Vector3, hand: THREE.Vector3): void {
    const dir = hand.clone().sub(shoulder);
    const len = Math.max(0.01, dir.length());
    dir.divideScalar(len);
    arm.position.copy(shoulder);
    arm.quaternion.setFromUnitVectors(UP, dir);
    arm.scale.set(1, len, 1);
    mitt.position.copy(hand);
    mitt.quaternion.setFromUnitVectors(XAXIS, dir);
  }

  /** päivittää asennon taistelijan tilasta */
  update(f: Fighter, dt: number, time: number, alpha = 1): void {
    const st = f.state;
    const t = f.stateTime;
    this.pos.lerp(new THREE.Vector3(f.x, f.y, 0), alpha);
    this.root.position.copy(this.pos);
    this.root.scale.x = f.facing;
    const targetRotY = st === 'victory' || st === 'intro' ? 0.12 : 0.3;
    this.root.rotation.y = f.facing * targetRotY;
    this.blob.position.set(this.pos.x, 0.012, 0.05);
    const blobS = Math.max(0.35, 1 - this.pos.y * 0.18);
    this.blob.scale.setScalar(blobS);
    (this.blob.material as THREE.MeshBasicMaterial).opacity = 0.32 * blobS;

    // laskeutumisen litistys
    if (f.grounded && !this.wasGrounded) this.squash = 1;
    this.wasGrounded = f.grounded;
    this.squash = Math.max(0, this.squash - dt * 5);

    let sx = 1, sy = 1, rotZ = 0, bob = 0, spinY = 0;
    const breathe = Math.sin(time * 2.4 + f.side) * 0.025;
    let legSwing = 0;
    const fH = guardF.clone();
    const rH = guardR.clone();
    let lying = 0;

    switch (st) {
      case 'idle':
      case 'intro':
        sy += breathe;
        sx -= breathe * 0.5;
        fH.y += Math.sin(time * 2.4) * 0.04;
        rH.y += Math.sin(time * 2.4 + 1) * 0.04;
        if (st === 'intro') {
          bob = Math.abs(Math.sin(time * 5 + f.side)) * 0.15;
          fH.set(0.9, 1.55 + Math.sin(time * 10) * 0.08, 0.2);
        }
        break;
      case 'walk': {
        this.walkPhase += dt * Math.abs(f.vx) * 2.4;
        legSwing = Math.sin(this.walkPhase * 2) * 0.55;
        bob = Math.abs(Math.sin(this.walkPhase * 2)) * 0.07;
        rotZ = Math.sin(this.walkPhase * 2) * 0.05;
        fH.x += Math.sin(this.walkPhase * 2) * 0.06;
        rH.x -= Math.sin(this.walkPhase * 2) * 0.06;
        break;
      }
      case 'air':
        sy = f.vy > 0 ? 1.1 : 0.98;
        sx = f.vy > 0 ? 0.92 : 1.02;
        legSwing = 0.6;
        fH.set(0.9, 1.3, 0.3);
        rH.set(-0.9, 1.25, 0.3);
        break;
      case 'block':
      case 'blockstun':
        sy = 0.92;
        fH.set(0.95, 1.08, 0.62);
        rH.set(0.82, 0.78, 0.72);
        rotZ = st === 'blockstun' ? 0.08 : 0.03;
        break;
      case 'attack': {
        const ext = f.punchExtend;
        const heavy = f.attack?.id === 'heavy';
        const reach = heavy ? 1.15 : 0.82;
        const target = new THREE.Vector3(1.0 + Math.max(0, ext) * reach, heavy ? 1.0 : 0.98, 0.3);
        if (heavy) {
          fH.copy(target);
          rH.copy(target).add(new THREE.Vector3(-0.1, -0.18, 0.12));
          if (ext < 0) {
            fH.set(0.4, 1.25 - ext * 0.6, 0.1);
            rH.set(0.3, 1.1 - ext * 0.6, 0.5);
          }
          rotZ = -0.18 * Math.max(0, ext) + 0.12 * Math.min(0, ext) * -1;
        } else if (f.punchArm === 0) {
          fH.copy(target);
          rotZ = -0.07 * Math.max(0, ext);
        } else {
          // takakäsi kaartaa vartalon edestä
          const e = Math.max(0, ext);
          const p0 = guardR, p1 = new THREE.Vector3(0.3, 0.98, 0.95), p2 = target;
          const u = e;
          rH.set(
            (1 - u) * (1 - u) * p0.x + 2 * (1 - u) * u * p1.x + u * u * p2.x,
            (1 - u) * (1 - u) * p0.y + 2 * (1 - u) * u * p1.y + u * u * p2.y,
            (1 - u) * (1 - u) * p0.z + 2 * (1 - u) * u * p1.z + u * u * p2.z,
          );
          rotZ = -0.09 * e;
        }
        if (f.attack && !f.grounded) legSwing = 0.5;
        break;
      }
      case 'stomp':
        sy = 0.9;
        sx = 1.1;
        legSwing = -0.9;
        fH.set(0.7, 1.6, 0.3);
        rH.set(-0.7, 1.6, 0.3);
        rotZ = Math.sin(time * 30) * 0.05;
        break;
      case 'recover':
        sy = 0.85;
        sx = 1.12;
        break;
      case 'hitstun':
        rotZ = 0.3 * Math.max(0, 1 - t / 14);
        fH.set(0.7, 1.2, 0.4);
        rH.set(-0.9, 1.25, 0.2);
        sx = 1 + 0.12 * Math.max(0, 1 - t / 8);
        sy = 1 - 0.12 * Math.max(0, 1 - t / 8);
        break;
      case 'dizzy':
        rotZ = Math.sin(time * 4) * 0.15;
        fH.set(0.9, 0.7, 0.4);
        rH.set(-0.9, 0.7, 0.4);
        break;
      case 'knockdown':
      case 'ko':
        lying = 1;
        fH.set(0.6, 1.7, 0.3);
        rH.set(-0.6, 1.7, 0.3);
        legSwing = 0.4;
        break;
      case 'getup':
        lying = Math.max(0, 1 - t / 14);
        break;
      case 'victory': {
        const hop = Math.abs(Math.sin(time * 6 + f.side));
        bob = hop * 0.35;
        sy = 1 + (hop - 0.5) * 0.08;
        fH.set(0.75, 1.9 + Math.sin(time * 12) * 0.08, 0.25);
        rH.set(-0.75, 1.9 + Math.cos(time * 12) * 0.08, 0.25);
        break;
      }
      case 'special': {
        const kind = f.activeSpecial;
        if (kind === 'dash') {
          // kumarassa, kintaat taakse
          rotZ = t < 8 ? 0.2 : -0.45;
          fH.set(-0.9, 1.0, 0.3);
          rH.set(-1.0, 0.85, 0.45);
          legSwing = Math.sin(time * 55) * 0.9;
        } else if (kind === 'leap') {
          // tähtenä pyörien alas
          sy = 1.05;
          fH.set(0.7, 2.0, 0.3);
          rH.set(-0.7, 2.0, 0.3);
          spinY = !f.grounded ? t * 0.4 : 0;
        } else if (kind === 'slam') {
          if (t < 15) {
            sy = 1 + Math.min(1, t / 14) * 0.08;
            fH.set(0.2, 2.2, -0.2);
            rH.set(0.0, 2.15, -0.1);
            rotZ = 0.18;
          } else {
            fH.set(1.4, 0.55, 0.35);
            rH.set(1.3, 0.5, 0.6);
            rotZ = -0.3;
            sy = 0.92;
          }
        } else if (kind === 'swap') {
          const k = Math.min(1, t / 5);
          fH.set(0.9 + k * 0.9, 1.05, 0.3);
          rH.set(-0.5, 1.0, 0.3);
          rotZ = -0.2 * k;
          spinY = t > 5 ? Math.min(1, (t - 5) / 8) * Math.PI * 2 : 0;
        } else if (kind === 'counter') {
          // kintaat ristissä kuoren suojana
          sy = 0.94;
          fH.set(0.75, 1.15, 0.75);
          rH.set(0.55, 1.0, 0.85);
          bob = Math.sin(time * 18) * 0.01;
        } else if (kind === 'uppercut') {
          if (t < 6) {
            sy = 0.85;
            fH.set(0.9, 0.5, 0.4);
          } else {
            sy = 1.06;
            fH.set(0.75, 2.4, 0.3);
            rotZ = 0.2;
          }
          rH.set(-0.6, 1.0, 0.3);
        } else if (kind === 'shakedown') {
          // kurkottaa, nappaa kauluksesta ja ravistelee
          const k = t > 48 ? Math.max(0, 1 - (t - 48) / 10) : Math.min(1, t / 8);
          const shake = f.holding ? Math.sin(t * 1.7) * 0.28 : 0;
          fH.set(0.8 + k * 0.8, 1.3 + shake, 0.3);
          rH.set(0.7 + k * 0.7, 1.2 - shake, 0.6);
          rotZ = -0.15 * k + shake * 0.3;
        } else if (kind === 'taunt') {
          // kintaat lanteilla, nojaa taakse ja huutaa
          fH.set(0.55, 0.7, 0.7);
          rH.set(-0.55, 0.7, 0.7);
          rotZ = t < 14 ? 0.18 : -0.12;
          bob = Math.sin(t * 0.9) * 0.03;
        } else if (kind === 'stew') {
          bob = Math.sin(t * 0.25) * 0.04;
          fH.set(0.45, 1.0, 0.7);
          rH.set(-0.45, 1.0, 0.7);
        } else if (kind === 'jam') {
          const k = Math.min(1, t / 12);
          fH.set(1.0 + k * 0.3, 1.1 - k * 0.6, 0.4);
          rH.set(0.6, 1.0, 0.5);
          rotZ = -0.15 * k;
        } else if (kind === 'tornado') {
          this.spin += dt * 26;
          spinY = this.spin;
          fH.set(1.2, 1.0, 0.3);
          rH.set(-1.2, 1.0, 0.3);
        } else if (kind === 'rush') {
          rotZ = t < 12 ? 0.15 : -0.35;
          fH.set(1.1, 0.95, 0.35);
          rH.set(1.0, 0.75, 0.6);
          legSwing = Math.sin(time * 40) * 0.7;
        } else if (kind === 'quake') {
          sy = t < 6 ? 0.8 : 1.1;
          fH.set(0.6, 1.8, 0.3);
          rH.set(-0.6, 1.8, 0.3);
          spinY = t > 6 ? (t - 6) * 0.35 : 0;
        } else if (kind === 'cloud') {
          // katkun lehyttely
          const w = Math.sin(t * 0.6);
          fH.set(0.9 + w * 0.3, 1.2 + w * 0.2, 0.4);
          rH.set(-0.6, 1.5, 0.3);
          rotZ = -0.08 * w;
        } else if (kind === 'mash') {
          // kauha selän takaa yli
          const k = Math.min(1, t / 18);
          fH.set(1.0 - Math.cos(k * Math.PI) * 0.1, 1.2 + Math.sin(k * Math.PI) * 0.8, 0.3);
          rH.set(0.6, 1.0 + Math.sin(k * Math.PI) * 0.6, 0.5);
          rotZ = t < 18 ? 0.15 : -0.2;
        } else if (kind === 'raisins') {
          fH.set(0.5, 1.95, 0.25);
          rH.set(-0.5, 1.95, 0.25);
          bob = Math.sin(t * 0.4) * 0.05;
        } else {
          const thrust = Math.min(1, t / 12);
          fH.set(1.0 + thrust * 0.7, 1.0, 0.3);
          rH.set(0.9 + thrust * 0.6, 0.85, 0.5);
          rotZ = -0.12 * thrust;
        }
        break;
      }
    }

    // kaatuminen selälleen
    this.lyingT += ((lying ? 1 : 0) - this.lyingT) * Math.min(1, dt * (lying ? 14 : 9));
    if (st === 'getup') this.lyingT = lying;
    const lieAngle = this.lyingT * (Math.PI / 2);

    this.lean += (rotZ - this.lean) * Math.min(1, dt * 18);
    const sq = this.squash;
    this.pivot.scale.set(sx * (1 + sq * 0.16), sy * (1 - sq * 0.2), 1 + sq * 0.1);
    this.pivot.rotation.set(0, spinY, this.lean + lieAngle);
    this.pivot.position.y = PIVOT_Y + bob - sq * 0.08 + this.lyingT * 0.02;

    this.legF.rotation.z = legSwing;
    this.legR.rotation.z = -legSwing;

    this.placeArm(this.armF, this.mittF, shoulderF, fH);
    this.placeArm(this.armR, this.mittR, shoulderR, rH);

    // kasvot
    this.blinkTimer -= dt;
    if (this.blinkTimer <= 0) {
      this.blink = 0.14;
      this.blinkTimer = 2 + Math.random() * 3;
    }
    this.blink = Math.max(0, this.blink - dt);
    const ko = st === 'ko' || f.expression === 'ko';
    const eyeSy = this.blink > 0 && !ko ? 0.12 : f.expression === 'tired' ? 0.6 : f.expression === 'happy' ? 0.75 : 1;
    for (let i = 0; i < 2; i++) {
      this.eyes[i].scale.y = eyeSy;
      this.pupils[i].visible = !ko;
      this.koMarks[i].visible = ko;
      const dizzyRoll = st === 'dizzy' ? 0.04 : 0;
      this.pupils[i].position.x = 0.045 + Math.cos(time * 8 + i) * dizzyRoll;
      this.pupils[i].position.y = -0.01 + Math.sin(time * 8 + i) * dizzyRoll;
    }
    const e = f.expression;
    const browAngle = e === 'angry' || e === 'focus' ? 0.38 : e === 'hurt' ? -0.35 : e === 'tired' ? -0.2 : e === 'happy' ? -0.1 : 0;
    const browLift = e === 'happy' ? 0.05 : e === 'hurt' ? 0.04 : e === 'angry' ? -0.03 : 0;
    this.brows[0].rotation.z = -browAngle;
    this.brows[1].rotation.z = browAngle;
    this.brows[0].position.y = this.brows[1].position.y = 1.34 + browLift;
    const mouth = ko ? 'wavy' : e === 'happy' ? 'big' : e === 'hurt' ? 'open' : e === 'angry' || e === 'focus' ? 'grit' : e === 'tired' ? 'frown' : f.hp < f.maxHp * 0.3 ? 'frown' : 'smile';
    for (const [k, m] of Object.entries(this.mouths)) m.visible = k === mouth;
    // kiusaajan ilme: puoliksi luomien alta tuijotus, toinen kulma koholla ja vino virne
    if (this.def.id === 'jansson' && !ko && e !== 'hurt' && e !== 'tired') {
      for (let i = 0; i < 2; i++) if (this.blink <= 0) this.eyes[i].scale.y = Math.min(this.eyes[i].scale.y, 0.68);
      this.brows[0].rotation.z = -0.45;
      this.brows[1].rotation.z = -0.12;
      this.brows[0].position.y = 1.3;
      this.brows[1].position.y = 1.4;
      this.mouths.smile.rotation.z = Math.PI + 0.3;
      this.mouths.smile.position.x = 0.07;
    }

    // mustelmat
    this.bruises[0].visible = f.bruise > 0.28;
    this.bruises[1].visible = f.bruise > 0.55;
    this.bruises[2].visible = f.bruise > 0.75;

    // huimaus
    this.stars.visible = st === 'dizzy';
    if (this.stars.visible) {
      this.stars.children.forEach((s, i) => {
        const a = time * 5 + (i / 3) * Math.PI * 2;
        s.position.set(Math.cos(a) * 0.5, Math.sin(a * 2) * 0.05, Math.sin(a) * 0.5);
      });
    }

    // osumavälähdys
    this.flash = Math.max(0, this.flash - dt * 9);
    const inv = f.invuln > 0 && Math.floor(time * 20) % 2 === 0 ? 0.25 : 0;
    const special = st === 'special' ? 0.35 + Math.sin(time * 30) * 0.15 : 0;
    const fl = Math.max(this.flash, inv, special);
    for (const m of this.flashMats) {
      m.emissive.copy(st === 'special' && this.flash <= 0 ? new THREE.Color(0xffcc55) : this.flashColor);
      m.emissiveIntensity = fl * 0.45;
    }
  }

  dispose(): void {
    this.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.geometry.dispose();
      }
    });
    this.blob.geometry.dispose();
  }
}

/** värin heksamuoto CSS:lle */
export function cssColor(c: number): string {
  return hex(c);
}
