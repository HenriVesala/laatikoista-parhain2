/** URL-parametrit testausta ja kuvakaappauksia varten: ?scene=fight&p1=lanttu&p2=maksa&arena=uuni&q=low&mute=1 */
const sp = new URLSearchParams(location.search);

export const params = {
  scene: sp.get('scene') ?? '',
  p1: sp.get('p1') ?? '',
  p2: sp.get('p2') ?? '',
  arena: sp.get('arena') ?? '',
  q: sp.get('q') ?? '',
  mute: sp.get('mute') === '1',
  /** molemmat tekoälyä (demo-ottelu) */
  cpu2: sp.get('cpu2') === '1',
  /** kehyksiä simuloidaan heti latauksessa (kuvakaappauksia varten) */
  advance: Number(sp.get('advance') ?? '0') || 0,
  unlockAll: sp.get('unlock') === 'all',
  debug: sp.get('debug') ?? '',
  /** pakota palkinto kaikille: hat | crown (kuvakaappauksia varten) */
  trophy: sp.get('trophy') ?? '',
};
