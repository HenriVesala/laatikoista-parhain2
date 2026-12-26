import * as THREE from 'three';
import type { Quality } from '../../core/quality';
import { canvasTex, glowSprite, rng, softDotTex, std } from '../common';
import { disposeGroup, shadowLight, type Arena } from './shared';

function enamelTex(): THREE.CanvasTexture {
  const r = rng(9);
  return canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#6a7898';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 1800; i++) {
      g.fillStyle = r() < 0.6 ? 'rgba(200,210,235,0.22)' : 'rgba(10,10,20,0.35)';
      g.fillRect(r() * w, r() * h, 1, 1);
    }
  }, [6, 3]);
}

function parchmentTex(): THREE.CanvasTexture {
  const r = rng(4);
  return canvasTex(512, 256, (g, w, h) => {
    g.fillStyle = '#efe4c8';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 30; i++) {
      g.strokeStyle = `rgba(150,120,70,${0.1 + r() * 0.15})`;
      g.lineWidth = 1 + r();
      g.beginPath();
      const x = r() * w, y = r() * h;
      g.moveTo(x, y);
      g.lineTo(x + (r() - 0.5) * 300, y + (r() - 0.5) * 120);
      g.stroke();
    }
    for (let i = 0; i < 14; i++) {
      const x = r() * w, y = r() * h, s = 10 + r() * 40;
      const grd = g.createRadialGradient(x, y, 0, x, y, s);
      grd.addColorStop(0, 'rgba(160,90,30,0.35)');
      grd.addColorStop(1, 'rgba(160,90,30,0)');
      g.fillStyle = grd;
      g.fillRect(x - s, y - s, s * 2, s * 2);
    }
  });
}

function fanCoverTex(): THREE.CanvasTexture {
  return canvasTex(256, 256, (g, w) => {
    g.clearRect(0, 0, w, w);
    g.fillStyle = '#9aa0ac';
    g.beginPath();
    g.arc(w / 2, w / 2, w / 2 - 2, 0, Math.PI * 2);
    g.fill();
    g.globalCompositeOperation = 'destination-out';
    for (let ring = 0; ring < 4; ring++) {
      const rad = 34 + ring * 22;
      const n = 10 + ring * 6;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        g.save();
        g.translate(w / 2 + Math.cos(a) * rad, w / 2 + Math.sin(a) * rad);
        g.rotate(a);
        g.fillRect(-7, -2.5, 14, 5);
        g.restore();
      }
    }
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = '#c4c9d2';
    g.beginPath();
    g.arc(w / 2, w / 2, 18, 0, Math.PI * 2);
    g.fill();
  });
}

export function createOven(q: Quality, scene: THREE.Scene): Arena {
  const group = new THREE.Group();
  scene.background = new THREE.Color(0x0e0604);
  scene.fog = new THREE.Fog(0x1a0a04, 26, 60);

  const W = 13, H = 9.5, BACK = -6.5, FRONT = 8;
  const enamel = std(0xffffff, { map: enamelTex(), roughness: 0.35, metalness: 0.1 });
  const back = new THREE.Mesh(new THREE.PlaneGeometry(W * 2, H + 2), enamel);
  back.position.set(0, H / 2 - 1, BACK);
  const left = new THREE.Mesh(new THREE.PlaneGeometry(FRONT - BACK, H + 2), enamel);
  left.rotation.y = Math.PI / 2;
  left.position.set(-W, H / 2 - 1, (FRONT + BACK) / 2);
  const right = left.clone();
  right.rotation.y = -Math.PI / 2;
  right.position.x = W;
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W * 2, FRONT - BACK), enamel);
  ceil.rotation.x = Math.PI / 2;
  ceil.position.set(0, H, (FRONT + BACK) / 2);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W * 2, FRONT - BACK), enamel);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, -1.2, (FRONT + BACK) / 2);
  for (const m of [back, left, right, ceil, floor]) m.receiveShadow = true;
  group.add(back, left, right, ceil, floor);

  // kiskot sivuseinissä
  const railMat = std(0x2a3148, { roughness: 0.3, metalness: 0.2 });
  for (const side of [-1, 1]) for (let i = 0; i < 4; i++) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.15, FRONT - BACK), railMat);
    rail.position.set(side * (W - 0.15), 1 + i * 2.1, (FRONT + BACK) / 2);
    group.add(rail);
  }

  // uunipelti ja leivinpaperi
  const sheet = new THREE.Mesh(new THREE.BoxGeometry(W * 2 - 0.6, 0.1, 10), std(0x3a3d44, { metalness: 0.75, roughness: 0.4 }));
  sheet.position.set(0, -0.05, 0.5);
  sheet.receiveShadow = true;
  const lip = new THREE.Mesh(new THREE.BoxGeometry(W * 2 - 0.6, 0.35, 0.15), sheet.material);
  lip.position.set(0, 0.08, 5.5);
  const lipB = lip.clone();
  lipB.position.z = -4.5;
  const paper = new THREE.Mesh(new THREE.PlaneGeometry(22, 8.4, 40, 10), std(0xffffff, { map: parchmentTex(), roughness: 0.95 }));
  const pp = paper.geometry.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pp.count; i++) pp.setZ(i, Math.max(0, Math.sin(pp.getX(i) * 1.3) * Math.sin(pp.getY(i) * 2.1) * 0.03));
  paper.geometry.computeVertexNormals();
  paper.rotation.x = -Math.PI / 2;
  paper.position.set(0, 0.006, 0.4);
  paper.receiveShadow = true;
  group.add(sheet, lip, lipB, paper);
  // ritilä pellin alla
  const rackMat = std(0xb8bcc4, { metalness: 0.9, roughness: 0.25 });
  for (let i = -12; i <= 12; i += 0.8) {
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 10.5, 5), rackMat);
    rod.rotation.x = Math.PI / 2;
    rod.position.set(i, -0.16, 0.5);
    group.add(rod);
  }

  // vastus katossa
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 8; i++) {
    const x = -10 + i * 2.5;
    pts.push(new THREE.Vector3(x, H - 0.5, i % 2 === 0 ? -5 : 4));
    pts.push(new THREE.Vector3(x + 1.25, H - 0.5, i % 2 === 0 ? 4 : -5));
  }
  const curve = new THREE.CatmullRomCurve3(pts.slice(0, -1), false, 'catmullrom', 0.1);
  const elementMat = std(0x401008, { emissive: 0xff3a0a, emissiveIntensity: 2, roughness: 0.5 });
  const element = new THREE.Mesh(new THREE.TubeGeometry(curve, 260, 0.13, 8, false), elementMat);
  group.add(element);
  // takaseinän pyöreä vastus
  const ringEl = new THREE.Mesh(new THREE.TorusGeometry(2.3, 0.09, 8, 64), elementMat);
  ringEl.position.set(0, 3.9, BACK + 0.25);
  group.add(ringEl);

  // kiertoilmapuhallin
  const fan = new THREE.Group();
  const bladeMat = std(0x15171c, { metalness: 0.5, roughness: 0.5 });
  for (let i = 0; i < 6; i++) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.28, 0.05), bladeMat);
    b.position.x = 0.45;
    const holder = new THREE.Group();
    holder.rotation.z = (i / 6) * Math.PI * 2;
    b.rotation.x = 0.4;
    holder.add(b);
    fan.add(holder);
  }
  fan.position.set(0, 3.9, BACK + 0.15);
  group.add(fan);
  const cover = new THREE.Mesh(new THREE.CircleGeometry(1.75, 48), std(0xffffff, { map: fanCoverTex(), transparent: true, alphaTest: 0.5, metalness: 0.7, roughness: 0.35 }));
  cover.position.set(0, 3.9, BACK + 0.4);
  group.add(cover);

  // uunin lamppu
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.35, 16, 12), new THREE.MeshBasicMaterial({ color: 0xfff0c8 }));
  bulb.position.set(-W + 0.4, H - 1.4, BACK + 1.5);
  const bulbGlow = glowSprite(0xffd890, 3, 0.7);
  bulbGlow.position.copy(bulb.position);
  const bulbLight = new THREE.PointLight(0xffd8a0, 10, 22, 1.4);
  bulbLight.position.copy(bulb.position).add(new THREE.Vector3(1, -0.5, 1));
  group.add(bulb, bulbGlow, bulbLight);

  const heatLight = new THREE.PointLight(0xff5a1a, 8, 16, 1.4);
  heatLight.position.set(0, H - 1.6, 0);
  group.add(heatLight);

  group.add(new THREE.HemisphereLight(0xffb27a, 0x5a2a14, 0.9));
  const backFill = new THREE.PointLight(0xffa060, 6, 14, 1.2);
  backFill.position.set(0, 2.5, BACK + 3);
  group.add(backFill);
  const key = shadowLight(0xffcfa0, 1.6, [3, 12, 10], q);
  group.add(key, key.target);

  // kekäleet / kuumuuskipinät
  const N = Math.floor(q.particles / 3);
  const egeo = new THREE.BufferGeometry();
  const epos = new Float32Array(N * 3);
  const evel = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    epos[i * 3] = (Math.random() - 0.5) * W * 2;
    epos[i * 3 + 1] = Math.random() * H;
    epos[i * 3 + 2] = BACK + Math.random() * (FRONT - BACK - 2);
    evel[i] = 0.3 + Math.random() * 0.8;
  }
  egeo.setAttribute('position', new THREE.BufferAttribute(epos, 3));
  const embers = new THREE.Points(egeo, new THREE.PointsMaterial({ color: 0xffa040, size: 0.1, map: softDotTex(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  embers.frustumCulled = false;
  group.add(embers);

  return {
    id: 'uuni',
    group,
    dust: 0xefe4c8,
    camLimit: 4.8,
    bloom: 0.8,
    update(dt, time) {
      fan.rotation.z -= dt * 9;
      const pulse = 1.8 + Math.sin(time * 1.3) * 0.5 + Math.sin(time * 3.7) * 0.15;
      elementMat.emissiveIntensity = pulse;
      heatLight.intensity = 6 + pulse * 2;
      const a = egeo.attributes.position as THREE.BufferAttribute;
      const arr = a.array as Float32Array;
      for (let i = 0; i < N; i++) {
        arr[i * 3 + 1] += evel[i] * dt;
        arr[i * 3] += Math.sin(time * 2 + i) * 0.2 * dt;
        if (arr[i * 3 + 1] > H) arr[i * 3 + 1] = 0;
      }
      a.needsUpdate = true;
    },
    dispose() {
      disposeGroup(group);
    },
  };
}
