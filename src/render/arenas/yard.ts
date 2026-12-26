import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Quality } from '../../core/quality';
import { canvasTex, glowSprite, rng, setShadows, std } from '../common';
import { disposeGroup, makeSnow, shadowLight, type Arena } from './shared';

const AURORA_VS = /* glsl */ `
  varying vec2 vUv;
  uniform float uTime;
  void main() {
    vUv = uv;
    vec3 p = position;
    p.z += sin(p.x * 0.05 + uTime * 0.2) * 8.0;
    p.y += sin(p.x * 0.08 + uTime * 0.3) * 1.5 * uv.y;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;

const AURORA_FS = /* glsl */ `
  varying vec2 vUv;
  uniform float uTime;
  uniform vec3 uColA;
  uniform vec3 uColB;
  uniform float uSeed;
  float hash(float n) { return fract(sin(n) * 43758.5453); }
  float noise(float x) { float i = floor(x); float f = fract(x); return mix(hash(i), hash(i + 1.0), f * f * (3.0 - 2.0 * f)); }
  void main() {
    float x = vUv.x * 30.0 + uSeed;
    float bands = noise(x + uTime * 0.35) * 0.6 + noise(x * 2.7 - uTime * 0.5) * 0.4;
    float rays = pow(noise(vUv.x * 160.0 + uTime * 0.8 + uSeed), 3.0);
    float bottom = smoothstep(0.0, 0.12, vUv.y);
    float top = 1.0 - smoothstep(0.25, 1.0, vUv.y);
    float edge = smoothstep(0.0, 0.08, vUv.x) * (1.0 - smoothstep(0.92, 1.0, vUv.x));
    float a = bottom * top * edge * (0.35 + bands * 0.65) * (0.6 + rays * 0.8);
    vec3 col = mix(uColA, uColB, smoothstep(0.15, 0.9, vUv.y));
    gl_FragColor = vec4(col * a * 1.4, a);
  }
`;

function skyTex(): THREE.CanvasTexture {
  return canvasTex(16, 256, (g, w, h) => {
    const grd = g.createLinearGradient(0, 0, 0, h);
    grd.addColorStop(0, '#02040e');
    grd.addColorStop(0.45, '#081436');
    grd.addColorStop(0.62, '#1a2f62');
    grd.addColorStop(1, '#0b1530');
    g.fillStyle = grd;
    g.fillRect(0, 0, w, h);
  });
}

function planksTex(): THREE.CanvasTexture {
  const r = rng(2);
  return canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#8e1b14';
    g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 32) {
      g.fillStyle = 'rgba(0,0,0,0.3)';
      g.fillRect(0, y, w, 3);
      g.fillStyle = `rgba(255,255,255,${0.03 + r() * 0.04})`;
      g.fillRect(0, y + 4, w, 26);
    }
  }, [2, 1]);
}

function lantern(): { g: THREE.Group; glowAt: THREE.Vector3 } {
  // lumilyhty: lumipalloista koottu pyramidi
  const g = new THREE.Group();
  const snow = std(0xeef4ff, { roughness: 0.9 });
  const ball = new THREE.SphereGeometry(0.22, 10, 8);
  const rows = [6, 5, 4, 3, 2, 1];
  rows.forEach((n, row) => {
    const rad = n * 0.16;
    for (let i = 0; i < n * 2 - (n === 1 ? 1 : 0); i++) {
      const a = (i / (n * 2)) * Math.PI * 2;
      const b = new THREE.Mesh(ball, snow);
      b.position.set(Math.cos(a) * rad, 0.2 + row * 0.33, Math.sin(a) * rad);
      g.add(b);
    }
  });
  const glow = glowSprite(0xffa040, 1.6, 0.55);
  glow.position.y = 0.6;
  const core = glowSprite(0xffe0a0, 0.6, 0.8);
  core.position.y = 0.6;
  g.add(glow, core);
  return { g, glowAt: new THREE.Vector3(0, 0.7, 0) };
}

export function createYard(q: Quality, scene: THREE.Scene): Arena {
  const group = new THREE.Group();
  scene.background = new THREE.Color(0x050a1c);
  scene.fog = new THREE.Fog(0x0b1530, 35, 140);

  // taivas
  const sky = new THREE.Mesh(new THREE.SphereGeometry(180, 24, 16), new THREE.MeshBasicMaterial({ map: skyTex(), side: THREE.BackSide, fog: false, depthWrite: false }));
  group.add(sky);
  const starGeo = new THREE.BufferGeometry();
  const sp: number[] = [];
  const r = rng(99);
  for (let i = 0; i < 900; i++) {
    const th = r() * Math.PI * 2, ph = r() * Math.PI * 0.42;
    sp.push(Math.cos(th) * Math.sin(ph) * 170, Math.cos(ph) * 170, Math.sin(th) * Math.sin(ph) * 170);
  }
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  group.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.9, sizeAttenuation: true, fog: false, transparent: true, opacity: 0.85 })));
  const moon = new THREE.Mesh(new THREE.SphereGeometry(5, 24, 16), new THREE.MeshBasicMaterial({ color: 0xfff6dc, fog: false }));
  moon.position.set(-55, 60, -140);
  const moonGlow = glowSprite(0xbfd0ff, 40, 0.5);
  moonGlow.position.copy(moon.position);
  (moonGlow.material as THREE.SpriteMaterial).fog = false;
  group.add(moon, moonGlow);

  // revontulet
  const auroraMats: THREE.ShaderMaterial[] = [];
  const auroras: [number, number, number, number, number][] = [
    [0, 30, -100, 0x29ff8a, 0x8a3cff],
    [32, 36, -115, 0x30e0a0, 0x3060ff],
    [-38, 33, -108, 0x50ff70, 0xff3c9a],
  ];
  auroras.forEach(([x, y, z, a, b], i) => {
    const mat = new THREE.ShaderMaterial({
      vertexShader: AURORA_VS,
      fragmentShader: AURORA_FS,
      uniforms: { uTime: { value: 0 }, uColA: { value: new THREE.Color(a) }, uColB: { value: new THREE.Color(b) }, uSeed: { value: i * 17.3 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      fog: false,
    });
    auroraMats.push(mat);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(150, 34, 120, 1), mat);
    m.position.set(x, y, z);
    m.rotation.y = (i - 1) * 0.18;
    group.add(m);
  });

  // lumimaa
  const groundGeo = new THREE.PlaneGeometry(160, 90, 120, 70);
  const gp = groundGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < gp.count; i++) {
    const x = gp.getX(i), y = gp.getY(i);
    const z = -y - 20;
    const flat = Math.min(1, Math.max(0, (Math.abs(z) - 2.5) / 6));
    const h = (Math.sin(x * 0.21) * Math.cos(y * 0.17) * 0.6 + Math.sin(x * 0.05 + y * 0.09) * 1.4 + (z < -10 ? (-z - 10) * 0.08 : 0)) * flat;
    gp.setZ(i, h);
  }
  groundGeo.computeVertexNormals();
  const ground = new THREE.Mesh(groundGeo, std(0xe8f0ff, { roughness: 0.85 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.z = -20;
  ground.receiveShadow = true;
  group.add(ground);
  // tallattu polku
  const path = new THREE.Mesh(new THREE.PlaneGeometry(40, 3.6), std(0xd2dcef, { roughness: 0.95 }));
  path.rotation.x = -Math.PI / 2;
  path.position.set(0, 0.01, 0.2);
  path.receiveShadow = true;
  group.add(path);

  // metsä instansseina
  const cones = [0, 1, 2].map((i) => {
    const c = new THREE.ConeGeometry(2.2 - i * 0.55, 2.6, 8);
    c.translate(0, 1.6 + i * 1.5, 0);
    return c;
  });
  const foliageGeo = mergeGeometries(cones)!;
  const capGeo = mergeGeometries([0, 1, 2].map((i) => {
    const c = new THREE.ConeGeometry(1.5 - i * 0.4, 1.0, 8);
    c.translate(0, 2.55 + i * 1.5, 0);
    return c;
  }))!;
  const treeSpots: THREE.Matrix4[] = [];
  const tr = rng(41);
  for (let i = 0; i < 90; i++) {
    const x = (tr() - 0.5) * 120;
    const z = -24 - tr() * 45;
    if (Math.abs(x + 9) < 6 && z > -20) continue;
    const s = 0.9 + tr() * 1.1;
    const y = z < -10 ? (-z - 10) * 0.08 * 0.9 : 0;
    treeSpots.push(new THREE.Matrix4().compose(new THREE.Vector3(x, y - 0.3, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), tr() * 6), new THREE.Vector3(s, s * (0.9 + tr() * 0.4), s)));
  }
  for (const side of [-1, 1]) for (let i = 0; i < 4; i++) {
    const s = 1.6 + tr();
    treeSpots.push(new THREE.Matrix4().compose(new THREE.Vector3(side * (17 + i * 3.5 + tr() * 2), 0, -9 - i * 3), new THREE.Quaternion(), new THREE.Vector3(s, s, s)));
  }
  const foliage = new THREE.InstancedMesh(foliageGeo, std(0x123a26, { roughness: 0.9 }), treeSpots.length);
  const caps = new THREE.InstancedMesh(capGeo, std(0xf0f6ff, { roughness: 0.8 }), treeSpots.length);
  treeSpots.forEach((m, i) => {
    foliage.setMatrixAt(i, m);
    caps.setMatrixAt(i, m);
  });
  foliage.castShadow = true;
  group.add(foliage, caps);

  // punainen tupa
  const cabin = new THREE.Group();
  const walls = new THREE.Mesh(new THREE.BoxGeometry(7, 3.4, 5), std(0xffffff, { map: planksTex(), roughness: 0.85 }));
  walls.position.y = 1.7;
  cabin.add(walls);
  const white = std(0xf4f1ea, { roughness: 0.6 });
  for (const x of [-3.5, 3.5]) for (const z of [-2.5, 2.5]) {
    const corner = new THREE.Mesh(new THREE.BoxGeometry(0.3, 3.4, 0.3), white);
    corner.position.set(x, 1.7, z);
    cabin.add(corner);
  }
  const roofShape = new THREE.Shape();
  roofShape.moveTo(-4, 0);
  roofShape.lineTo(0, 2.2);
  roofShape.lineTo(4, 0);
  roofShape.lineTo(-4, 0);
  const roof = new THREE.Mesh(new THREE.ExtrudeGeometry(roofShape, { depth: 5.8, bevelEnabled: false }), std(0x2a2a30, { roughness: 0.8 }));
  roof.position.set(0, 3.4, -2.9);
  const snowRoof = new THREE.Mesh(new THREE.ExtrudeGeometry(roofShape, { depth: 6.0, bevelEnabled: true, bevelSize: 0.15, bevelThickness: 0.1, bevelSegments: 2 }), std(0xf4f8ff, { roughness: 0.75 }));
  snowRoof.scale.set(1.02, 0.45, 1);
  snowRoof.position.set(0, 4.65, -3.0);
  cabin.add(roof, snowRoof);
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.6, 0.7), std(0x6a3a2a));
  chimney.position.set(1.8, 5.2, -0.6);
  cabin.add(chimney);
  const winMat = new THREE.MeshBasicMaterial({ color: 0xffc860 });
  for (const x of [-1.9, 1.9]) {
    const w = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.1), winMat);
    w.position.set(x, 1.9, 2.52);
    const fr = new THREE.Mesh(new THREE.BoxGeometry(1.45, 1.35, 0.08), white);
    fr.position.set(x, 1.9, 2.49);
    const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.1, 0.1), white);
    mullion.position.set(x, 1.9, 2.55);
    const g = glowSprite(0xffb040, 3, 0.4);
    g.position.set(x, 1.9, 2.8);
    cabin.add(fr, w, mullion, g);
  }
  const door = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 2.2), std(0x3a5a3a));
  door.position.set(0, 1.1, 2.52);
  cabin.add(door);
  cabin.position.set(-11, 0, -17);
  cabin.rotation.y = 0.25;
  group.add(cabin);
  setShadows(cabin, true, true);
  const cabinLight = new THREE.PointLight(0xffaa50, 9, 14, 1.5);
  cabinLight.position.set(-10.3, 2.2, -13.6);
  group.add(cabinLight);
  const chimneyTop = new THREE.Vector3(1.8, 6.1, -0.6).applyMatrix4(cabin.matrixWorld.compose(cabin.position, cabin.quaternion, cabin.scale));

  // lumilyhdyt
  const lanternLights: THREE.PointLight[] = [];
  const lpos: [number, number][] = [[-6.5, -6], [6.8, -6.5], [12, -4.5], [-12.5, -4.8]];
  lpos.forEach(([x, z], i) => {
    const l = lantern();
    l.g.position.set(x, 0, z);
    group.add(l.g);
    if (i < 2) {
      const pl = new THREE.PointLight(0xff9a40, 5, 9, 1.6);
      pl.position.set(x, 0.8, z + 0.4);
      group.add(pl);
      lanternLights.push(pl);
    }
  });

  // lumiukko (kunnianosoitus ensimmäiselle versiolle)
  const sm = new THREE.Group();
  const snowM = std(0xf4f8ff, { roughness: 0.85 });
  [[0.9, 0.85], [0.65, 2.2], [0.45, 3.2]].forEach(([rad, y]) => {
    const b = new THREE.Mesh(new THREE.SphereGeometry(rad, 20, 14), snowM);
    b.position.y = y;
    sm.add(b);
  });
  const coal = std(0x111111);
  for (const x of [-0.15, 0.15]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 4), coal);
    e.position.set(x, 3.3, 0.4);
    sm.add(e);
  }
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.45, 8), std(0xff7a1a));
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, 3.2, 0.62);
  sm.add(nose);
  const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.32, 0.5, 16), std(0x1a1a1a));
  hat.position.y = 3.75;
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.06, 16), hat.material);
  brim.position.y = 3.52;
  sm.add(hat, brim);
  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.12, 8, 20), std(0xc8202a));
  scarf.rotation.x = Math.PI / 2;
  scarf.position.y = 2.75;
  sm.add(scarf);
  for (const s of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.4, 5), std(0x4a2c18));
    arm.position.set(s * 0.95, 2.4, 0);
    arm.rotation.z = s * -1.0;
    sm.add(arm);
  }
  sm.position.set(11.5, 0, -7);
  sm.rotation.y = -0.4;
  group.add(sm);
  setShadows(sm, true, true);

  // aita
  const fenceGeo = mergeGeometries(Array.from({ length: 40 }, (_, i) => {
    const p = new THREE.BoxGeometry(0.2, 1.2, 0.08);
    p.translate(-20 + i * 1, 0.6, 0);
    return p;
  }).concat([(() => { const b = new THREE.BoxGeometry(40, 0.12, 0.06); b.translate(-0.5, 0.85, 0.06); return b; })()]))!;
  const fence = new THREE.Mesh(fenceGeo, std(0x6a4a30, { roughness: 0.9 }));
  fence.position.set(0, 0, -15);
  const fenceSnow = new THREE.Mesh(new THREE.BoxGeometry(40, 0.12, 0.25), snowM);
  fenceSnow.position.set(-0.5, 1.25, -15);
  group.add(fence, fenceSnow);

  // valot
  group.add(new THREE.HemisphereLight(0xb0c4ff, 0x2a3048, 0.75));
  const fill = new THREE.DirectionalLight(0xffc890, 0.9);
  fill.position.set(4, 3, 10);
  group.add(fill);
  const moonLight = shadowLight(0xc8d8ff, 1.3, [-8, 14, 8], q);
  group.add(moonLight, moonLight.target);

  const snow = makeSnow(q.snow, new THREE.Box3(new THREE.Vector3(-22, 0, -14), new THREE.Vector3(22, 14, 7)), 0.13);
  group.add(snow.points);

  // savua piipusta
  const smoke: { s: THREE.Sprite; life: number }[] = [];
  let smokeT = 0;

  return {
    id: 'piha',
    group,
    dust: 0xf0f6ff,
    camLimit: 5,
    bloom: 0.7,
    update(dt, time) {
      for (const m of auroraMats) m.uniforms.uTime.value = time;
      snow.update(dt, time, 0.4);
      lanternLights.forEach((l, i) => (l.intensity = 4.5 + Math.sin(time * 9 + i * 2) * 0.6 + Math.sin(time * 23 + i) * 0.3));
      smokeT -= dt;
      if (smokeT <= 0 && smoke.length < 14) {
        smokeT = 0.45;
        const s = glowSprite(0x8a94aa, 1, 0.35);
        (s.material as THREE.SpriteMaterial).blending = THREE.NormalBlending;
        s.position.copy(chimneyTop);
        group.add(s);
        smoke.push({ s, life: 5 });
      }
      for (let i = smoke.length - 1; i >= 0; i--) {
        const p = smoke[i];
        p.life -= dt;
        p.s.position.y += dt * 0.9;
        p.s.position.x += dt * 0.5;
        p.s.scale.setScalar(1 + (5 - p.life) * 0.6);
        (p.s.material as THREE.SpriteMaterial).opacity = Math.max(0, p.life / 5) * 0.35;
        if (p.life <= 0) {
          group.remove(p.s);
          p.s.material.dispose();
          smoke.splice(i, 1);
        }
      }
    },
    dispose() {
      disposeGroup(group);
    },
  };
}
