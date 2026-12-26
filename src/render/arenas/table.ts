import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { Quality } from '../../core/quality';
import { canvasTex, glowSprite, rng, setShadows, std } from '../common';
import { disposeGroup, makeSnow, shadowLight, type Arena } from './shared';

function drawStar8(g: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  // kahdeksankanta – perinteinen pohjoismainen tähtikuvio
  g.beginPath();
  for (let i = 0; i < 16; i++) {
    const rr = i % 2 === 0 ? r : r * 0.42;
    const a = (i / 16) * Math.PI * 2;
    g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  g.closePath();
  g.fill();
}

function clothTex(): THREE.CanvasTexture {
  return canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#9e1420';
    g.fillRect(0, 0, w, h);
    // kudos
    g.globalAlpha = 0.08;
    for (let y = 0; y < h; y += 3) {
      g.fillStyle = y % 6 === 0 ? '#000' : '#fff';
      g.fillRect(0, y, w, 1);
    }
    g.globalAlpha = 1;
    g.fillStyle = '#f6efe2';
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
      const ox = (y % 2) * 64;
      drawStar8(g, x * 128 + 64 + ox - 32, y * 128 + 64, 26);
    }
    g.fillStyle = 'rgba(246,239,226,0.5)';
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      g.beginPath();
      g.arc(x * 64 + 32, y * 64 + 32 + 32 * (x % 2), 3, 0, Math.PI * 2);
      g.fill();
    }
  }, [5, 2]);
}

function drapeTex(): THREE.CanvasTexture {
  return canvasTex(512, 256, (g, w, h) => {
    g.fillStyle = '#9e1420';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#f6efe2';
    g.fillRect(0, 30, w, 10);
    g.fillRect(0, h - 40, w, 10);
    for (let x = 0; x < 8; x++) drawStar8(g, x * 64 + 32, h / 2, 30);
    g.fillStyle = '#f6efe2';
    for (let x = 0; x < 32; x++) {
      g.beginPath();
      g.moveTo(x * 16, h - 18);
      g.lineTo(x * 16 + 8, h - 6);
      g.lineTo(x * 16 + 16, h - 18);
      g.fill();
    }
  }, [6, 1]);
}

function wallTex(): THREE.CanvasTexture {
  return canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#e9d9b8';
    g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 32) {
      g.fillStyle = 'rgba(160,110,60,0.18)';
      g.fillRect(x, 0, 10, h);
    }
    g.fillStyle = 'rgba(150,40,40,0.35)';
    for (let y = 16; y < h; y += 64) for (let x = 21; x < w; x += 64) {
      g.beginPath();
      g.arc(x, y, 5, 0, Math.PI * 2);
      g.arc(x + 32, y + 32, 5, 0, Math.PI * 2);
      g.fill();
    }
  }, [10, 6]);
}

/** maalattu talvinen kylä ikkunan takana */
function windowViewTex(): THREE.CanvasTexture {
  const r = rng(12);
  return canvasTex(512, 448, (g, w, h) => {
    const sky = g.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#0a1440');
    sky.addColorStop(0.6, '#24407a');
    sky.addColorStop(1, '#5a76a8');
    g.fillStyle = sky;
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 120; i++) {
      g.fillStyle = `rgba(255,255,255,${0.3 + r() * 0.7})`;
      g.fillRect(r() * w, r() * h * 0.55, 1.5, 1.5);
    }
    const moon = g.createRadialGradient(390, 90, 0, 390, 90, 70);
    moon.addColorStop(0, 'rgba(255,250,220,1)');
    moon.addColorStop(0.35, 'rgba(255,250,220,0.9)');
    moon.addColorStop(0.4, 'rgba(255,250,220,0.25)');
    moon.addColorStop(1, 'rgba(255,250,220,0)');
    g.fillStyle = moon;
    g.fillRect(300, 0, 200, 200);
    // kuusimetsä
    g.fillStyle = '#0e1d33';
    for (let i = 0; i < 40; i++) {
      const x = r() * w, base = h * 0.72, th = 40 + r() * 60;
      g.beginPath();
      g.moveTo(x - 14, base);
      g.lineTo(x, base - th);
      g.lineTo(x + 14, base);
      g.fill();
    }
    // lumiset kummut
    g.fillStyle = '#dfe9f7';
    g.beginPath();
    g.moveTo(0, h * 0.75);
    for (let x = 0; x <= w; x += 16) g.lineTo(x, h * 0.74 + Math.sin(x * 0.02) * 10);
    g.lineTo(w, h);
    g.lineTo(0, h);
    g.fill();
    // talot ikkunoineen
    for (const [x, s] of [[90, 1], [220, 0.8], [330, 1.1]] as const) {
      g.fillStyle = '#7a1d18';
      g.fillRect(x, h * 0.74 - 40 * s, 60 * s, 40 * s);
      g.fillStyle = '#eef3fb';
      g.beginPath();
      g.moveTo(x - 6, h * 0.74 - 40 * s);
      g.lineTo(x + 30 * s, h * 0.74 - 66 * s);
      g.lineTo(x + 60 * s + 6, h * 0.74 - 40 * s);
      g.fill();
      g.fillStyle = '#ffd36a';
      g.fillRect(x + 10 * s, h * 0.74 - 30 * s, 12 * s, 12 * s);
      g.fillRect(x + 36 * s, h * 0.74 - 30 * s, 12 * s, 12 * s);
    }
  });
}

function icingTex(): THREE.CanvasTexture {
  return canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#9a5424';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = '#fff8ee';
    g.lineWidth = 4;
    g.beginPath();
    for (let x = 0; x <= w; x += 16) {
      g.moveTo(x, 6);
      g.quadraticCurveTo(x + 8, 20, x + 16, 6);
    }
    g.stroke();
    g.fillStyle = '#fff8ee';
    for (let i = 0; i < 6; i++) {
      g.beginPath();
      g.arc(20 + i * 18, h - 14, 3, 0, Math.PI * 2);
      g.fill();
    }
  });
}

function hamTex(): THREE.CanvasTexture {
  return canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#b8562c';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(80,25,8,0.6)';
    g.lineWidth = 3;
    for (let i = -h; i < w + h; i += 28) {
      g.beginPath();
      g.moveTo(i, 0);
      g.lineTo(i + h, h);
      g.moveTo(i + h, 0);
      g.lineTo(i, h);
      g.stroke();
    }
    g.fillStyle = '#3a1608';
    for (let y = 14; y < h; y += 28) for (let x = 0; x < w; x += 28) {
      g.beginPath();
      g.arc(x + (y % 56 === 14 ? 14 : 0), y, 3, 0, Math.PI * 2);
      g.fill();
    }
  });
}

/** Himmeli: olkiset oktaedrit */
function himmeli(): THREE.Group {
  const g = new THREE.Group();
  const straw = std(0xe0b85a, { roughness: 0.45, metalness: 0.2, emissive: 0x3a2508, emissiveIntensity: 0.4 });
  const oct = (size: number, at: THREE.Vector3) => {
    const v = [
      new THREE.Vector3(0, size, 0), new THREE.Vector3(0, -size, 0),
      new THREE.Vector3(size * 0.7, 0, 0), new THREE.Vector3(-size * 0.7, 0, 0),
      new THREE.Vector3(0, 0, size * 0.7), new THREE.Vector3(0, 0, -size * 0.7),
    ];
    const edges = [[0, 2], [0, 3], [0, 4], [0, 5], [1, 2], [1, 3], [1, 4], [1, 5], [2, 4], [4, 3], [3, 5], [5, 2]];
    for (const [a, b] of edges) {
      const p = v[a], q = v[b];
      const len = p.distanceTo(q);
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, len, 5), straw);
      m.position.copy(p).add(q).multiplyScalar(0.5).add(at);
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), q.clone().sub(p).normalize());
      g.add(m);
    }
  };
  oct(1.3, new THREE.Vector3());
  oct(0.45, new THREE.Vector3(0, -1.3 - 0.45, 0));
  for (const [x, z] of [[0.91, 0], [-0.91, 0], [0, 0.91], [0, -0.91]] as const) oct(0.35, new THREE.Vector3(x, -0.35, z));
  const string = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 6, 4), std(0xcccccc));
  string.position.y = 4.3;
  g.add(string);
  return g;
}

function candle(height: number, color: number): { g: THREE.Group; flame: THREE.Object3D; tip: THREE.Vector3 } {
  const g = new THREE.Group();
  const brass = std(0xc9a040, { metalness: 0.85, roughness: 0.3 });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.7, 0.18, 24), brass);
  base.position.y = 0.09;
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.2, 0.8, 16), brass);
  stem.position.y = 0.55;
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.18, 0.2, 20), brass);
  cup.position.y = 1.0;
  const wax = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, height, 20), std(color, { roughness: 0.55 }));
  wax.position.y = 1.1 + height / 2;
  const wick = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.1, 4), std(0x111111));
  wick.position.y = 1.1 + height + 0.05;
  const flame = new THREE.Group();
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), new THREE.MeshBasicMaterial({ color: 0xfff2c0 }));
  core.scale.set(1, 2.4, 1);
  flame.add(core, glowSprite(0xffa040, 1.1, 0.8), glowSprite(0xffe0a0, 0.45, 0.9));
  flame.position.y = 1.1 + height + 0.22;
  g.add(base, stem, cup, wax, wick, flame);
  return { g, flame, tip: new THREE.Vector3(0, 1.1 + height + 0.3, 0) };
}

function tree(): { g: THREE.Group; lights: THREE.MeshBasicMaterial[] } {
  const g = new THREE.Group();
  const green = std(0x1d4a2a, { roughness: 0.85 });
  for (let i = 0; i < 4; i++) {
    const r = 3.2 - i * 0.7;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(r, 3.2, 10), green);
    cone.position.y = 2 + i * 2;
    g.add(cone);
  }
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.45, 1.6, 8), std(0x4a2c18));
  trunk.position.y = 0.6;
  g.add(trunk);
  const lights = [0xff4040, 0xffd040, 0x40a0ff, 0x60ff80].map((c) => new THREE.MeshBasicMaterial({ color: c }));
  const r = rng(77);
  for (let i = 0; i < 60; i++) {
    const y = 1 + r() * 8;
    const rad = (3.2 - ((y - 1) / 8) * 2.8) * 0.92;
    const a = r() * Math.PI * 2;
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 4), lights[i % 4]);
    b.position.set(Math.cos(a) * rad, y, Math.sin(a) * rad);
    g.add(b);
  }
  const ornament = [0xc8202a, 0xe0c050, 0xf0f0f0].map((c) => std(c, { metalness: 0.6, roughness: 0.25 }));
  for (let i = 0; i < 18; i++) {
    const y = 1.2 + r() * 7;
    const rad = (3.2 - ((y - 1) / 8) * 2.8) * 0.95;
    const a = r() * Math.PI * 2;
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), ornament[i % 3]);
    b.position.set(Math.cos(a) * rad, y, Math.sin(a) * rad);
    g.add(b);
  }
  const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), new THREE.MeshBasicMaterial({ color: 0xffe070 }));
  star.position.y = 9.9;
  g.add(star, glowSprite(0xffd060, 2.4, 0.7));
  g.children[g.children.length - 1].position.y = 9.9;
  return { g, lights };
}

function cookie(shape: 'star' | 'heart', size: number): THREE.Mesh {
  const s = new THREE.Shape();
  if (shape === 'star') {
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? size : size * 0.5;
      const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
      if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
  } else {
    s.moveTo(0, -size);
    s.bezierCurveTo(size * 1.4, -size * 0.1, size * 0.7, size * 1.0, 0, size * 0.4);
    s.bezierCurveTo(-size * 0.7, size * 1.0, -size * 1.4, -size * 0.1, 0, -size);
  }
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.08, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2 });
  const m = new THREE.Mesh(geo, std(0xa0582a, { roughness: 0.8 }));
  m.rotation.x = -Math.PI / 2;
  return m;
}

export function createTable(q: Quality, scene: THREE.Scene): Arena {
  const group = new THREE.Group();
  scene.background = new THREE.Color(0x1e120b);
  scene.fog = new THREE.Fog(0x1e120b, 30, 70);

  // pöytäliina
  const cloth = new THREE.Mesh(new THREE.PlaneGeometry(40, 13), std(0xffffff, { map: clothTex(), roughness: 0.9 }));
  cloth.rotation.x = -Math.PI / 2;
  cloth.position.set(0, 0, -1.5);
  cloth.receiveShadow = true;
  group.add(cloth);
  const drapeGeo = new THREE.PlaneGeometry(40, 3.2, 120, 1);
  const dp = drapeGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < dp.count; i++) dp.setZ(i, Math.sin(dp.getX(i) * 2.2) * 0.12 * (0.5 - dp.getY(i) / 3.2));
  drapeGeo.computeVertexNormals();
  const drape = new THREE.Mesh(drapeGeo, std(0xffffff, { map: drapeTex(), roughness: 0.9 }));
  drape.position.set(0, -1.6, 5);
  group.add(drape);

  // seinä ja ikkuna
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(80, 40), std(0xffffff, { map: wallTex(), roughness: 0.95 }));
  wall.position.set(0, 10, -16);
  group.add(wall);
  const win = new THREE.Group();
  const view = new THREE.Mesh(new THREE.PlaneGeometry(8, 7), new THREE.MeshBasicMaterial({ map: windowViewTex() }));
  win.add(view);
  const frameMat = std(0xf4f1ea, { roughness: 0.5 });
  for (const [w, h, x, y] of [[8.6, 0.35, 0, 3.6], [8.6, 0.5, 0, -3.6], [0.35, 7.6, -4.2, 0], [0.35, 7.6, 4.2, 0], [0.18, 7, 0, 0], [8, 0.18, 0, 0.6]] as const) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.25), frameMat);
    b.position.set(x, y, 0.1);
    win.add(b);
  }
  // kynttiläkaari ikkunalla
  const arc = new THREE.Group();
  const arcMat = std(0x8a5a2a, { roughness: 0.6 });
  const arcBase = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.3, 0.4), arcMat);
  arc.add(arcBase);
  for (let i = 0; i < 7; i++) {
    const a = (i / 6) * Math.PI;
    const x = -Math.cos(a) * 1.5;
    const y = Math.sin(a) * 1.1 + 0.3;
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffd070 }));
    bulb.position.set(x, y, 0.05);
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, y, 6), arcMat);
    stick.position.set(x, y / 2, 0);
    arc.add(stick, bulb);
    const glow = glowSprite(0xffb040, 0.6, 0.6);
    glow.position.copy(bulb.position);
    arc.add(glow);
  }
  arc.position.set(0, -3.2, 0.4);
  win.add(arc);
  win.position.set(-3, 6.5, -15.85);
  group.add(win);
  const snow = makeSnow(Math.floor(q.snow / 4), new THREE.Box3(new THREE.Vector3(-6.8, 3.2, -15.8), new THREE.Vector3(0.8, 9.8, -15.7)), 0.09);
  group.add(snow.points);
  // verhot
  const curtainGeo = new THREE.PlaneGeometry(2.4, 9.5, 24, 1);
  const cp = curtainGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < cp.count; i++) cp.setZ(i, Math.sin(cp.getX(i) * 7) * 0.15);
  curtainGeo.computeVertexNormals();
  const curtainMat = std(0xb01822, { roughness: 0.85, side: THREE.DoubleSide });
  for (const x of [-8.2, 2.2]) {
    const c = new THREE.Mesh(curtainGeo, curtainMat);
    c.position.set(x, 6.3, -15.5);
    group.add(c);
  }

  // joulukuusi
  const tr = tree();
  tr.g.position.set(12, -2, -12);
  tr.g.scale.setScalar(1.25);
  group.add(tr.g);

  // pöydän tavarat
  const props = new THREE.Group();
  const candles = [candle(2.2, 0xf4efe6), candle(3.0, 0xb01822), candle(2.6, 0xf4efe6)];
  const candlePos: [number, number][] = [[-7.5, -3.4], [-6.3, -4.6], [7.8, -4.2]];
  candles.forEach((c, i) => {
    c.g.position.set(candlePos[i][0], 0, candlePos[i][1]);
    props.add(c.g);
  });
  const candleLights: THREE.PointLight[] = [];
  for (const i of [0, 2]) {
    const l = new THREE.PointLight(0xff9a40, 7, 14, 1.6);
    l.position.copy(candles[i].tip).add(candles[i].g.position);
    group.add(l);
    candleLights.push(l);
  }

  // piparkakkutalo
  const house = new THREE.Group();
  const gb = std(0xffffff, { map: icingTex(), roughness: 0.8 });
  const hb = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.6, 2), gb);
  hb.position.y = 0.8;
  const roofShape = new THREE.Shape();
  roofShape.moveTo(-1.45, 0);
  roofShape.lineTo(0, 1.25);
  roofShape.lineTo(1.45, 0);
  roofShape.lineTo(-1.45, 0);
  const roof = new THREE.Mesh(new THREE.ExtrudeGeometry(roofShape, { depth: 2.3, bevelEnabled: false }), std(0x8a4a1e, { roughness: 0.85 }));
  roof.position.set(0, 1.6, -1.15);
  const icing = new THREE.Mesh(new THREE.ExtrudeGeometry(roofShape, { depth: 2.35, bevelEnabled: false }), std(0xfff8ee, { roughness: 0.6 }));
  icing.scale.set(1.02, 0.25, 1);
  icing.position.set(0, 2.55, -1.17);
  const hwin = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 0.45), new THREE.MeshBasicMaterial({ color: 0xffc860 }));
  hwin.position.set(-0.6, 0.95, 1.01);
  const hwin2 = hwin.clone();
  hwin2.position.x = 0.6;
  const door = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.8), std(0x5a2a10));
  door.position.set(0, 0.4, 1.01);
  house.add(hb, roof, icing, hwin, hwin2, door);
  for (let i = 0; i < 8; i++) {
    const gd = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), std([0xff3050, 0x40c060, 0xffd040][i % 3], { roughness: 0.3 }));
    gd.position.set(-1 + (i % 4) * 0.66, 2.7 - Math.abs(-1 + (i % 4) * 0.66) * 0.75, i < 4 ? 1.0 : -0.4);
    house.add(gd);
  }
  house.position.set(3.6, 0, -4.8);
  house.rotation.y = -0.25;
  props.add(house);

  // kinkku vadilla
  const platter = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.0, 0.12, 40), std(0xf4f4f0, { roughness: 0.2 }));
  platter.scale.z = 0.7;
  platter.position.set(-2.4, 0.06, -5.2);
  const ham = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), std(0xffffff, { map: hamTex(), roughness: 0.4 }));
  ham.scale.set(1.6, 0.95, 1.05);
  ham.position.set(-2.4, 0.75, -5.2);
  const parsley = new THREE.Group();
  for (let i = 0; i < 5; i++) {
    const p = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), std(0x3a8a2a));
    p.position.set(Math.cos(i * 1.3) * 0.2, 0, Math.sin(i * 1.3) * 0.2);
    parsley.add(p);
  }
  parsley.position.set(-0.6, 0.18, -4.3);
  props.add(platter, ham, parsley);

  // rosolli ja glögi
  const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.9, 24, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), new THREE.MeshPhysicalMaterial({ color: 0xd8eef4, roughness: 0.05, transparent: true, opacity: 0.45, side: THREE.DoubleSide }));
  bowl.position.set(-10.5, 0.9, -3.6);
  const rosolli = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.5, 0.5, 24), std(0x8a1a4a, { roughness: 0.5 }));
  rosolli.position.set(-10.5, 0.45, -3.6);
  props.add(rosolli, bowl);
  for (const [x, z] of [[9.6, -2.8], [10.6, -3.4]] as const) {
    const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.26, 0.7, 16), std(0xb01822, { roughness: 0.3 }));
    mug.position.set(x, 0.35, z);
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.05, 6, 12), mug.material);
    handle.position.set(x + 0.32, 0.38, z);
    props.add(mug, handle);
  }
  // lautaset
  for (const [x, z] of [[-10, -6.4], [10.2, -6.2]] as const) {
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.0, 0.1, 32), std(0xffffff, { roughness: 0.2 }));
    plate.position.set(x, 0.05, z);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.04, 6, 32), std(0x2a4f9e));
    rim.rotation.x = Math.PI / 2;
    rim.position.set(x, 0.11, z);
    props.add(plate, rim);
  }
  // piparit
  const r = rng(5);
  for (let i = 0; i < 9; i++) {
    const c = cookie(i % 2 ? 'star' : 'heart', 0.35 + r() * 0.15);
    const side = i % 2 ? 1 : -1;
    c.position.set(side * (9 + r() * 4), 0.02, -1.5 + r() * 3.5);
    c.rotation.z = r() * 6;
    props.add(c);
  }
  // pieni lahjapaketti
  const gift = new THREE.Mesh(new RoundedBoxGeometry(1.1, 0.9, 1.1, 2, 0.05), std(0x2a6a3a, { roughness: 0.6 }));
  gift.position.set(-12.5, 0.45, -1.2);
  const ribbon = new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.92, 0.18), std(0xe0c050, { metalness: 0.5, roughness: 0.3 }));
  ribbon.position.copy(gift.position);
  const ribbon2 = ribbon.clone();
  ribbon2.rotation.y = Math.PI / 2;
  props.add(gift, ribbon, ribbon2);
  group.add(props);
  setShadows(props, true, true);

  // himmeli
  const him = himmeli();
  him.position.set(0, 8.2, -5);
  group.add(him);

  // valot
  group.add(new THREE.HemisphereLight(0xffe2bf, 0x3a1c10, 0.75));
  const key = shadowLight(0xffd9b0, 2.0, [4, 12, 9], q);
  group.add(key, key.target);
  const rim = new THREE.DirectionalLight(0x8090ff, 0.35);
  rim.position.set(-6, 6, -10);
  group.add(rim);

  const flames = candles.map((c) => c.flame);
  return {
    id: 'poyta',
    group,
    dust: 0xf6efe2,
    camLimit: 4.5,
    bloom: 0.6,
    update(dt, time) {
      snow.update(dt, time, 0.15);
      him.rotation.y = time * 0.15;
      flames.forEach((f, i) => {
        const fl = 1 + Math.sin(time * 13 + i * 2) * 0.08 + Math.sin(time * 31 + i) * 0.05;
        f.scale.set(1, fl, 1);
      });
      candleLights.forEach((l, i) => (l.intensity = 6.5 + Math.sin(time * 11 + i * 3) * 0.8 + Math.sin(time * 27 + i) * 0.5));
      const phase = Math.floor(time * 1.5);
      tr.lights.forEach((m, i) => m.color.setScalar(1).setHex([0xff4040, 0xffd040, 0x40a0ff, 0x60ff80][(i + phase) % 4]));
    },
    dispose() {
      disposeGroup(group);
    },
  };
}
