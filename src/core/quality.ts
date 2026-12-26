import { params } from './params';
import { save } from './storage';

export type Tier = 'low' | 'med' | 'high';

export interface Quality {
  tier: Tier;
  reason: string;
  pixelRatioMax: number;
  shadows: boolean;
  shadowMapSize: number;
  bloom: boolean;
  antialias: boolean;
  particles: number;
  snow: number;
}

const KNOBS: Record<Tier, Omit<Quality, 'tier' | 'reason'>> = {
  low: { pixelRatioMax: 1, shadows: false, shadowMapSize: 512, bloom: false, antialias: false, particles: 220, snow: 300 },
  med: { pixelRatioMax: 1.5, shadows: true, shadowMapSize: 1024, bloom: false, antialias: true, particles: 400, snow: 700 },
  high: { pixelRatioMax: 2, shadows: true, shadowMapSize: 2048, bloom: true, antialias: true, particles: 600, snow: 1400 },
};

function detectSoftwareGL(): string {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') ?? c.getContext('webgl');
    if (!gl) return 'no-webgl';
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const r = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '';
    return /swiftshader|llvmpipe|software|basic render/i.test(r) ? r : '';
  } catch {
    return '';
  }
}

export function detectQuality(): Quality {
  const pick = (tier: Tier, reason: string): Quality => ({ tier, reason, ...KNOBS[tier] });
  const q = params.q || save.quality;
  if (q === 'low' || q === 'med' || q === 'high') return pick(q, `valinta ${q}`);
  const sw = detectSoftwareGL();
  if (sw) return pick('low', `ohjelmistorenderöinti: ${sw}`);
  const nav = navigator as Navigator & { deviceMemory?: number };
  if (/Mobi|Android|iPhone|iPad/i.test(navigator.userAgent)) return pick('med', 'mobiililaite');
  if ((navigator.hardwareConcurrency ?? 8) <= 4 || (nav.deviceMemory ?? 8) <= 4) return pick('med', 'kevyt laite');
  return pick('high', 'oletus');
}
