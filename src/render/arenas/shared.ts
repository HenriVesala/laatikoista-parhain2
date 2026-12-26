import * as THREE from 'three';
import type { Quality } from '../../core/quality';
import { softDotTex } from '../common';

export type ArenaId = 'poyta' | 'uuni' | 'piha';

export interface Arena {
  id: ArenaId;
  group: THREE.Group;
  /** pölyn / murujen väri lattiasta */
  dust: number;
  camLimit: number;
  bloom: number;
  update(dt: number, time: number): void;
  dispose(): void;
}

export interface ArenaInfo {
  id: ArenaId;
  name: string;
  desc: string;
  music: string;
}

export const ARENAS: Record<ArenaId, ArenaInfo> = {
  poyta: { id: 'poyta', name: 'Joulupöytä', desc: 'Kynttilät, himmeli ja kinkku katsomossa.', music: 'battle' },
  uuni: { id: 'uuni', name: 'Uunin uumenissa', desc: '200 astetta ja vastukset hehkuvat.', music: 'humppa' },
  piha: { id: 'piha', name: 'Lumipiha', desc: 'Revontulet, lumilyhdyt ja punainen tupa.', music: 'battle' },
};

/** Lumisade pisteinä laatikon sisällä */
export function makeSnow(count: number, box: THREE.Box3, size = 0.12, color = 0xffffff): { points: THREE.Points; update: (dt: number, time: number, wind?: number) => void } {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(count * 3);
  const speed = new Float32Array(count);
  const sz = box.getSize(new THREE.Vector3());
  for (let i = 0; i < count; i++) {
    pos[i * 3] = box.min.x + Math.random() * sz.x;
    pos[i * 3 + 1] = box.min.y + Math.random() * sz.y;
    pos[i * 3 + 2] = box.min.z + Math.random() * sz.z;
    speed[i] = 0.5 + Math.random() * 0.9;
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({ color, size, map: softDotTex(), transparent: true, depthWrite: false, opacity: 0.9, sizeAttenuation: true });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  const update = (dt: number, time: number, wind = 0.3) => {
    const a = geo.attributes.position as THREE.BufferAttribute;
    const arr = a.array as Float32Array;
    for (let i = 0; i < count; i++) {
      const j = i * 3;
      arr[j + 1] -= speed[i] * dt;
      arr[j] += (Math.sin(time * 0.7 + i) * 0.25 + wind) * dt;
      if (arr[j + 1] < box.min.y) {
        arr[j + 1] = box.max.y;
        arr[j] = box.min.x + Math.random() * sz.x;
      }
      if (arr[j] > box.max.x) arr[j] = box.min.x;
      if (arr[j] < box.min.x) arr[j] = box.max.x;
    }
    a.needsUpdate = true;
  };
  return { points, update };
}

export function disposeGroup(g: THREE.Object3D): void {
  g.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.geometry) m.geometry.dispose();
    const mat = m.material as THREE.Material | THREE.Material[] | undefined;
    if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
    else mat?.dispose();
  });
}

export function shadowLight(color: number, intensity: number, pos: [number, number, number], q: Quality, extent = 11): THREE.DirectionalLight {
  const l = new THREE.DirectionalLight(color, intensity);
  l.position.set(...pos);
  l.target.position.set(0, 0, 0);
  if (q.shadows) {
    l.castShadow = true;
    l.shadow.mapSize.set(q.shadowMapSize, q.shadowMapSize);
    const c = l.shadow.camera;
    c.left = -extent;
    c.right = extent;
    c.top = extent * 0.7;
    c.bottom = -extent * 0.7;
    c.near = 1;
    c.far = 60;
    l.shadow.bias = -0.0006;
    l.shadow.normalBias = 0.02;
  }
  return l;
}
