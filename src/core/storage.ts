const KEY = 'lp2.save';

export interface SaveData {
  unlocked: string[];
  musicVol: number;
  sfxVol: number;
  quality: '' | 'low' | 'med' | 'high';
  wins: number;
}

const DEFAULTS: SaveData = { unlocked: [], musicVol: 0.7, sfxVol: 0.8, quality: '', wins: 0 };

function load(): SaveData {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...DEFAULTS, ...JSON.parse(raw) };
    // Vanhan version tallennus: bataatti avattu
    if (localStorage.getItem('bataattiUnlocked') === 'true') return { ...DEFAULTS, unlocked: ['bataatti'] };
  } catch {
    /* ei tallennusta */
  }
  return { ...DEFAULTS };
}

export const save: SaveData = load();

export function persist(): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(save));
  } catch {
    /* yksityinen selaus tms. */
  }
}

export function unlock(id: string): boolean {
  if (save.unlocked.includes(id)) return false;
  save.unlocked.push(id);
  persist();
  return true;
}
