import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import type { Quality } from '../core/quality';

export type CamMode = 'fight' | 'orbit' | 'select' | 'intro' | 'ko' | 'victory';

/** Renderöijä, kamera ja jälkikäsittely */
export class Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(38, 16 / 9, 0.1, 400);
  private composer: EffectComposer | null = null;
  private bloom: UnrealBloomPass | null = null;
  readonly quality: Quality;

  // kamera-ajo
  mode: CamMode = 'orbit';
  modeTime = 0;
  focus = new THREE.Vector3(0, 1, 0);
  private camPos = new THREE.Vector3(0, 3, 12);
  private camLook = new THREE.Vector3(0, 1, 0);
  private shake = 0;
  /** taistelijoiden sijainnit kameraa varten */
  fx = [-3, 3];
  fy = [0, 0];
  koX = 0;
  winnerX = 0;
  /** areenan kameraraja */
  camLimit = 4.5;
  selectX = 0;
  selectDist = 5.6;

  constructor(canvas: HTMLCanvasElement, quality: Quality) {
    this.quality = quality;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: quality.antialias && !quality.bloom, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, quality.pixelRatioMax));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = quality.shadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    if (quality.bloom) {
      const size = this.renderer.getDrawingBufferSize(new THREE.Vector2());
      const target = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4 });
      this.composer = new EffectComposer(this.renderer, target);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x, size.y), 0.55, 0.5, 0.82);
      this.composer.addPass(this.bloom);
      this.composer.addPass(new OutputPass());
    }
    window.addEventListener('resize', () => this.resize());
    this.resize();
  }

  resize(): void {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // kapea näyttö -> laajempi kuvakulma
    this.camera.fov = w / h < 1.3 ? 52 : 38;
    this.camera.updateProjectionMatrix();
    this.composer?.setSize(w, h);
  }

  setBloom(strength: number): void {
    if (this.bloom) this.bloom.strength = strength;
  }

  addShake(a: number): void {
    this.shake = Math.min(0.6, this.shake + a);
  }

  setMode(m: CamMode): void {
    if (this.mode !== m) this.modeTime = 0;
    this.mode = m;
  }

  updateCamera(dt: number, time: number): void {
    this.modeTime += dt;
    const pos = new THREE.Vector3();
    const look = new THREE.Vector3();
    let rate = 4;
    const narrow = this.camera.aspect < 1.3 ? 1.5 : 1;
    switch (this.mode) {
      case 'fight':
      case 'intro': {
        const mid = (this.fx[0] + this.fx[1]) / 2;
        const sep = Math.abs(this.fx[0] - this.fx[1]);
        const hy = Math.max(this.fy[0], this.fy[1]);
        const dist = Math.max(8.2, Math.min(13.5, 6.8 + sep * 0.62 + hy * 0.4)) * narrow;
        const cx = Math.max(-this.camLimit, Math.min(this.camLimit, mid));
        pos.set(cx, 1.75 + hy * 0.25 + dist * 0.05, dist);
        look.set(cx, 1.3 + hy * 0.3, 0);
        if (this.mode === 'intro') {
          const k = Math.max(0, 1 - this.modeTime / 2.2);
          const e = k * k * (3 - 2 * k);
          pos.x += Math.sin(e * 1.2) * 7;
          pos.z -= e * 3;
          pos.y += e * 1.5;
          rate = 6;
        }
        break;
      }
      case 'ko': {
        const k = Math.min(1, this.modeTime / 1.6);
        pos.set(this.koX + Math.sin(k * 1.2) * 4, 1.8, 6.5 - k);
        look.set(this.koX, 0.8, 0);
        rate = 3;
        break;
      }
      case 'victory': {
        pos.set(this.winnerX + Math.sin(time * 0.4) * 1.5, 1.9, 5.8);
        look.set(this.winnerX, 1.1, 0);
        rate = 2.5;
        break;
      }
      case 'select': {
        pos.set(this.selectX, 1.4 + this.selectDist * 0.07, this.selectDist * narrow);
        look.set(this.selectX, 0.95 + (this.selectDist - 5.6) * 0.04, 0);
        rate = 5;
        break;
      }
      case 'orbit':
      default: {
        const a = time * 0.08;
        pos.set(Math.sin(a) * 5, 3.4, 12 + Math.cos(a) * 1.5);
        look.set(0, 1.4, -1);
        rate = 1.5;
        break;
      }
    }
    const k = 1 - Math.exp(-rate * dt);
    this.camPos.lerp(pos, k);
    this.camLook.lerp(look, k);
    this.camera.position.copy(this.camPos);
    if (this.shake > 0.001) {
      this.camera.position.x += (Math.random() - 0.5) * this.shake;
      this.camera.position.y += (Math.random() - 0.5) * this.shake;
      this.shake *= Math.exp(-dt * 9);
    }
    this.camera.lookAt(this.camLook);
  }

  /** hyppää heti kohteeseen (ruudun vaihdossa) */
  snapCamera(): void {
    this.modeTime = 99;
    this.updateCamera(10, 0);
    this.modeTime = 0;
  }

  render(): void {
    if (this.composer) this.composer.render();
    else this.renderer.render(this.scene, this.camera);
  }
}
