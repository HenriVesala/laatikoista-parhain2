import type * as THREE from 'three';
import type { Quality } from '../../core/quality';
import { createOven } from './oven';
import type { Arena, ArenaId } from './shared';
import { createTable } from './table';
import { createYard } from './yard';

export { ARENAS, type Arena, type ArenaId } from './shared';

export function createArena(id: ArenaId, q: Quality, scene: THREE.Scene): Arena {
  switch (id) {
    case 'uuni':
      return createOven(q, scene);
    case 'piha':
      return createYard(q, scene);
    case 'poyta':
    default:
      return createTable(q, scene);
  }
}
