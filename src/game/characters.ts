export type CharId = 'lanttu' | 'peruna' | 'porkkana' | 'bataatti' | 'makaroni' | 'lihaperuna' | 'kaali' | 'punajuuri' | 'silakka' | 'jansson' | 'maksa';
export type SpecialKind =
  | 'quake' | 'rush' | 'rockets' | 'fireball' | 'tornado' | 'raisins' | 'mash' | 'cloud'
  | 'dash' | 'leap' | 'slam' | 'counter' | 'ketchup' | 'uppercut' | 'stew' | 'jam' | 'swap'
  | 'stain' | 'hook' | 'school' | 'salt' | 'shakedown' | 'taunt';
export type DishKind = 'enamel' | 'glass' | 'ceramic' | 'terracotta' | 'foil' | 'iron';
export type Garnish = 'crumbs' | 'butter' | 'carrot' | 'pecan' | 'macaroni' | 'raisins' | 'mash' | 'cabbage' | 'beet' | 'fish' | 'jansson';

export interface CharDef {
  id: CharId;
  name: string;
  epithet: string;
  tag: string;
  desc: string;
  food: { base: number; light: number; dark: number; crust: number };
  dish: { kind: DishKind; color: number; rim: number };
  mitt: { color: number; pattern: number };
  /** näyttöarvot 1–10 */
  power: number;
  speed: number;
  jump: number;
  /** Mehevyyden palautumisnopeus 1–10 */
  juice: number;
  /** torjunta 1–10: vähentää omaa Mehevyyden menetystä torjuessa ja kuluttaa hyökkääjää */
  guard: number;
  hp: number;
  special: { kind: SpecialKind; name: string; desc: string };
  /** erikoislyönti: erikoisnappi yksin, maksaa kolmanneksen Joulumielestä (pääisku on ↓ + erikois, täysi mittari) */
  special2: { kind: SpecialKind; name: string; desc: string };
  garnish: Garnish;
  /** miten hahmo avataan */
  unlock?: 'challenger' | 'boss' | 'secret';
  /** salaisen haastajan ehto lukitussa kortissa */
  hint?: string;
  intro: string[];
  win: string[];
}

export const CHARACTERS: Record<CharId, CharDef> = {
  lanttu: {
    id: 'lanttu',
    name: 'Lanttulaatikko',
    epithet: 'Joulupöydän kunkku',
    tag: 'Vahva',
    desc: 'Perinteinen joulupöydän kunkku. Iskee kovaa ja armotta – hitaudestaan huolimatta tämä oranssi mötkö on pelätty vastustaja.',
    food: { base: 0xd9861a, light: 0xeeac4c, dark: 0xa64a0c, crust: 0x8a3a10 },
    dish: { kind: 'enamel', color: 0xf3f1ea, rim: 0x2a4f9e },
    mitt: { color: 0xc8202a, pattern: 0xffffff },
    power: 10, speed: 5, jump: 4, juice: 5, guard: 6, hp: 124,
    special: { kind: 'quake', name: 'Lanttumaanjäristys', desc: 'Loikka ja jysähdys, joka lähettää shokkiaallon pitkin pöytää.' },
    special2: { kind: 'slam', name: 'Lanttumoukari', desc: 'Hidas mutta murskaava yläisku. Torjuttunakin se kuivattaa puolustajan.' },
    garnish: 'crumbs',
    intro: ['Lanttu ei kumarra ketään.', 'Minä olin täällä ensin.'],
    win: ['Siinä sinulle siirappia.', 'Kunkku pysyy kunkkuna.', 'Takaisin uuniin, raukka.'],
  },
  peruna: {
    id: 'peruna',
    name: 'Perunalaatikko',
    epithet: 'Imelletty sotilas',
    tag: 'Kestävä',
    desc: 'Joulupöydän sitkeä sotilas. Imeltynyt ja kärsivällinen – kestää iskuja kuin mikä ja jaksaa taistella pitkään.',
    food: { base: 0xe9b968, light: 0xf8dca4, dark: 0xb9802f, crust: 0x9a5a1c },
    dish: { kind: 'glass', color: 0xcfe6ee, rim: 0x9cc3d0 },
    mitt: { color: 0x2e7d32, pattern: 0xf2e5b5 },
    power: 6, speed: 5, jump: 6, juice: 6, guard: 9, hp: 128,
    special: { kind: 'rush', name: 'Imelletty rynnäkkö', desc: 'Panssaroitu syöksy, jota ei pysäytä mikään. Osuessaan sinkoaa vastustajan kauas taaksepäin.' },
    special2: { kind: 'counter', name: 'Imelletty kuori', desc: 'Kuori kovettuu hetkeksi: osuma kimpoaa ja hyökkääjä saa vastaiskun.' },
    garnish: 'butter',
    intro: ['Kuusi tuntia uunissa. Olen valmis.', 'Makeutta ja sisua.'],
    win: ['Hitaasti hyvä tulee.', 'Imelletty, ei lannistettu.', 'Kestävyys voittaa aina.'],
  },
  porkkana: {
    id: 'porkkana',
    name: 'Porkkanalaatikko',
    epithet: 'Salamannopea makea',
    tag: 'Nopea',
    desc: 'Salamannopea makea taistelija. Väistelee ja iskee ennen kuin vastustaja ehtii reagoida. Nopeus on valttia!',
    food: { base: 0xf2762a, light: 0xffa060, dark: 0xc4501a, crust: 0x8a3410 },
    dish: { kind: 'ceramic', color: 0xfff6e8, rim: 0xe2531c },
    mitt: { color: 0xffc107, pattern: 0x6d4c41 },
    power: 6, speed: 9, jump: 8, juice: 6, guard: 5, hp: 112,
    special: { kind: 'dash', name: 'Salamaryntäys', desc: 'Neljä salamannopeaa ohitusta vastustajan läpi. Torjunta ei auta, kun isku tulee takaa.' },
    special2: { kind: 'swap', name: 'Vipinävaihto', desc: 'Salamannopea lyönti, joka tekee raskasta lyöntiä enemmän vahinkoa ja vaihtaa laatikoiden paikat – myös torjuttuna.' },
    garnish: 'carrot',
    intro: ['Yritä pysyä perässä!', 'Riisiä, porkkanaa ja raivoa.'],
    win: ['Liian hidas!', 'Vitamiinit tekivät tehtävänsä.', 'Seuraava, kiitos!'],
  },
  bataatti: {
    id: 'bataatti',
    name: 'Bataattilaatikko',
    epithet: 'Kaukomaan haastaja',
    tag: 'Eksoottinen',
    desc: 'Eksoottinen haastaja kaukaisilta mailta. Pekaanipähkinöitä ja tulisuutta – voima ja nopeus vaarallisena yhdistelmänä.',
    food: { base: 0xf58a2a, light: 0xffb870, dark: 0xc8601a, crust: 0x6e3a14 },
    dish: { kind: 'terracotta', color: 0xb5562e, rim: 0x8e3d1d },
    mitt: { color: 0x7b1fa2, pattern: 0xffd54f },
    power: 7, speed: 7, jump: 10, juice: 3, guard: 3, hp: 104,
    special: { kind: 'leap', name: 'Tähtiloikka', desc: 'Ilmassa tehtävä tähtisyöksy alas: kovempi kuin päällehyppy ja tainnuttaa hetkeksi.' },
    special2: { kind: 'fireball', name: 'Tulinen bataatti', desc: 'Hehkuva bataattipallo, joka kaataa kenet tahansa.' },
    garnish: 'pecan',
    unlock: 'secret',
    hint: 'Kukista Maksalaatikko cupissa',
    intro: ['Kaadoit Rusinaruhtinaan? Cupin finaali on minun pöydässäni.', 'Tulin tänne asti vain tätä varten.', 'Uusi maku, uusi kunkku.'],
    win: ['Perinteet kumoon!', 'Maistuiko eksotiikka?', 'Pekaanit eivät valehtele.'],
  },
  makaroni: {
    id: 'makaroni',
    name: 'Makaronilaatikko',
    epithet: 'Kutsumaton arkiruoka',
    tag: 'Arkinen',
    desc: 'Arkiruoka, jota kukaan ei kutsunut jouluun. Folionvuoassa, katkerana ja täynnä jauhelihaa – ja aikoo jäädä.',
    food: { base: 0xf2c75c, light: 0xffe08a, dark: 0xc08f2c, crust: 0xb06a1a },
    dish: { kind: 'foil', color: 0xc9ccd1, rim: 0xe5e8ec },
    mitt: { color: 0x37474f, pattern: 0xff7043 },
    power: 8, speed: 8, jump: 2, juice: 9, guard: 2, hp: 116,
    special: { kind: 'tornado', name: 'Makaronimyrsky', desc: 'Pyörivä makaronipyörre, joka iskee monta kertaa.' },
    special2: { kind: 'ketchup', name: 'Ketsuppisuihku', desc: 'Nopea ketsuppiroiske, joka vie vastustajalta Joulumieltä.' },
    garnish: 'macaroni',
    unlock: 'secret',
    hint: 'Voita 3 ottelua putkeen häviämättä erää',
    intro: ['Joka tiistai minä. Nyt myös jouluna.', 'Ketsuppia, kiitos.'],
    win: ['Arki voittaa aina.', 'Huomenna taas minua.', 'Kukaan ei syö sinua kuitenkaan.'],
  },
  lihaperuna: {
    id: 'lihaperuna',
    name: 'Liha-perunasoselaatikko',
    epithet: 'Kotiruoan raskassarjalainen',
    tag: 'Raskas',
    desc: 'Jauhelihaa pohjalla, paksu perunasosekuori päällä. Liikkuu kuin sunnuntai-iltapäivä, mutta osuessaan liimaa vastustajan paikalleen.',
    food: { base: 0xecd9a6, light: 0xfbf0cf, dark: 0x7a4428, crust: 0xc8903e },
    dish: { kind: 'ceramic', color: 0x2f5d8a, rim: 0xf2efe6 },
    mitt: { color: 0x5d4037, pattern: 0xffcc80 },
    power: 8, speed: 3, jump: 3, juice: 4, guard: 7, hp: 144,
    special: { kind: 'mash', name: 'Soseläjäys', desc: 'Kaareva kauhallinen kuumaa sosetta, joka liimaa vastustajan hitaaksi.' },
    special2: { kind: 'uppercut', name: 'Kauhannosto', desc: 'Ylöspäin heilautettu kauha, joka pudottaa hyppääjät ja päällehyppijät.' },
    garnish: 'mash',
    unlock: 'secret',
    hint: 'Tyrmää vastustaja erikoisiskulla',
    intro: ['Toit erikoisiskun ruokapöytään? Minä toin kauhan.', 'Kunnon kotiruokaa. Ei mitään hienostelua.'],
    win: ['Lautanen tyhjäksi.', 'Sose ei päästä irti.', 'Äidin reseptillä.'],
  },
  kaali: {
    id: 'kaali',
    name: 'Kaalilaatikko',
    epithet: 'Pistävä perinnevanhus',
    tag: 'Sitkeä',
    desc: 'Haudutettu tuntikausia, ja sen kyllä haistaa. Kaalinkatkuinen pilvi kalvaa vastustajan kestävyyttä ja Mehevyyttä.',
    food: { base: 0xb38b40, light: 0xd9bf72, dark: 0x6b5a24, crust: 0x5a3814 },
    dish: { kind: 'enamel', color: 0xf2e8cc, rim: 0x2e7d32 },
    mitt: { color: 0x6b8e23, pattern: 0xffffff },
    power: 4, speed: 5, jump: 5, juice: 10, guard: 8, hp: 112,
    special: { kind: 'cloud', name: 'Kaalipilvi', desc: 'Leijuva katkupilvi, jonka sisällä kestävyys ja Mehevyys valuvat.' },
    special2: { kind: 'stew', name: 'Hauduttelu', desc: 'Hetken hauduttelu palauttaa kestävyyttä. Isku keskeyttää.' },
    garnish: 'cabbage',
    unlock: 'secret',
    hint: 'Voita erä alle 10 %:n vahingoilla',
    intro: ['Tuskin sain naarmua sinulta. Nyt on minun vuoroni.', 'Haistatko sen? Se olen minä.'],
    win: ['Tuuleta huone.', 'Hapan, mutta voittaja.', 'Puolukkaa kyytipojaksi.'],
  },
  punajuuri: {
    id: 'punajuuri',
    name: 'Punajuurilaatikko',
    epithet: 'Värjäävä raivo',
    tag: 'Hyökkäävä',
    desc: 'Purppurainen ja pistävän makea. Lyö kovaa ja värjää kaiken, mihin koskee – värjätty vastustaja kärsii jokaisesta iskusta enemmän.',
    food: { base: 0x9e1a4a, light: 0xc8406e, dark: 0x5e0c2a, crust: 0x4a0a20 },
    dish: { kind: 'ceramic', color: 0xfaf3f6, rim: 0x7b1f4f },
    mitt: { color: 0x6a1b9a, pattern: 0xf8bbd0 },
    power: 9, speed: 4, jump: 6, juice: 9, guard: 3, hp: 118,
    special: { kind: 'stain', name: 'Punaliemi', desc: 'Lattiaa pitkin vyöryvä punajuuriliemi. Värjätty vastustaja ottaa 30 % enemmän vahinkoa viiden sekunnin ajan.' },
    special2: { kind: 'hook', name: 'Juurikoukku', desc: 'Pitkä juurenpiiska, joka nykäisee vastustajan suoraan eteesi.' },
    garnish: 'beet',
    unlock: 'secret',
    hint: 'Tee 6 osuman sarja',
    intro: ['Kuusi osumaa putkeen? Minä värjään sinut kokonaan.', 'Tästä jää jäljet.'],
    win: ['Punainen sopii sinulle.', 'Ei lähde pesussakaan.', 'Juuret pitävät.'],
  },
  silakka: {
    id: 'silakka',
    name: 'Silakkalaatikko',
    epithet: 'Saariston sitkeä',
    tag: 'Liukas',
    desc: 'Kalanpyrstöt sojottavat kuoresta. Ketterä ja vaikea lyödä läpi, mutta kevyt kädestään. Suolainen meri-ilma kuivattaa vastustajan.',
    food: { base: 0xe8cf8a, light: 0xf6e6b4, dark: 0xa88440, crust: 0xc8902e },
    dish: { kind: 'enamel', color: 0x2a5d8a, rim: 0xf4f4f4 },
    mitt: { color: 0x1565c0, pattern: 0xffffff },
    power: 5, speed: 8, jump: 9, juice: 3, guard: 8, hp: 116,
    special: { kind: 'school', name: 'Silakkaparvi', desc: 'Kokonainen parvi silakoita ui eri korkeuksilla vastustajaa päin – yli ei ehdi hypätä.' },
    special2: { kind: 'salt', name: 'Suolasuihku', desc: 'Lähelle osuva suolapilvi, joka kuivattaa vastustajan Mehevyyden – torjuttunakin puoliksi.' },
    garnish: 'fish',
    unlock: 'secret',
    hint: 'Torju 10 iskua yhdessä ottelussa',
    intro: ['Kymmenen torjuntaa. Tunnen saariston sitkeyden sinussa.', 'Suolaista kyytiä tiedossa.'],
    win: ['Meri antaa, meri ottaa.', 'Liian suolaista sinulle?', 'Pyrstö pystyssä.'],
  },
  jansson: {
    id: 'jansson',
    name: 'Janssonin laatikko',
    epithet: 'Janssonin kiusaus',
    tag: 'Kiusaaja',
    desc: 'Ruotsista muuttanut kermainen välituntien kauhu. Tönii, nimittelee finnjäveliksi ja heittää pipon lumihankeen – ja virnistää koko ajan.',
    food: { base: 0xf0d48a, light: 0xfbecc0, dark: 0xb08a40, crust: 0xd49a38 },
    dish: { kind: 'ceramic', color: 0xfecb00, rim: 0x005293 },
    mitt: { color: 0x005293, pattern: 0xfecb00 },
    power: 7, speed: 6, jump: 3, juice: 6, guard: 4, hp: 142,
    special: { kind: 'shakedown', name: 'Kovistelu', desc: 'Nappaa lähellä olevan vastustajan kauluksesta, nostaa ilmaan ja ravistelee – torjunta ei auta. Vie vastustajan Joulumielen ja puolet Mehevyydestä itselleen ja tönäisee lopuksi kauas.' },
    special2: { kind: 'taunt', name: 'Härnäys', desc: 'Ilkeä ruotsinkielinen huuto lentää vastustajaa kohti. Kiusattu ei palaudu Mehevyyttä eikä torju kunnolla neljään sekuntiin – sanat sattuvat torjuttunakin. Yli voi hypätä.' },
    garnish: 'jansson',
    unlock: 'secret',
    hint: 'Häviä ottelun ensimmäinen erä, mutta voita ottelu',
    intro: ['Jaså, du reste dig igen? Snart gör du inte det.', 'Vad glor du på, lilla potatis?', 'Det här är mitt julbord. Stick!'],
    win: ['Ha-haa! Vi ses i morgon igen, tönt.', 'Gå och gråt hos mamma, potatisbit.', 'Tack för maten!', 'Hej då, din lilla kålrot!'],
  },
  maksa: {
    id: 'maksa',
    name: 'Maksalaatikko',
    epithet: 'Rusinaruhtinas',
    tag: 'Klassikko',
    desc: 'Vanha ja pelätty valtias, rusinoiden ja puolukkahillon ruhtinas. Jakaa kansan kahtia ja lyö kuin rautapata.',
    food: { base: 0x6b3a2a, light: 0x8f5440, dark: 0x40211a, crust: 0x2b140e },
    dish: { kind: 'iron', color: 0x2c2c30, rim: 0x47474d },
    mitt: { color: 0x8b0000, pattern: 0xffd700 },
    power: 8, speed: 7, jump: 7, juice: 7, guard: 7, hp: 130,
    special: { kind: 'raisins', name: 'Rusinasade', desc: 'Taivaalta sataa kovia, kiukkuisia rusinoita.' },
    special2: { kind: 'jam', name: 'Puolukka-ansa', desc: 'Lattialle jätetty hillolätäkkö, joka liimaa ja satuttaa siihen astuvaa.' },
    garnish: 'raisins',
    unlock: 'boss',
    intro: ['Puolet teistä vihaavat minua. Toinen puoli pelkää.', 'Rusinat valmiina.'],
    win: ['Puolukkahilloa haavoihin.', 'Rusinaruhtinas ei häviä.', 'Polvistukaa, laatikot.'],
  },
};

export const ROSTER: CharId[] = ['lanttu', 'peruna', 'porkkana', 'bataatti', 'makaroni', 'lihaperuna', 'kaali', 'punajuuri', 'silakka', 'jansson', 'maksa'];
/** iskut, joiden tyrmäys lasketaan erikoisiskuksi */
export const SPECIAL_HIT_KINDS = new Set(['shockwave', 'rush', 'carrot', 'fireball', 'tornado', 'raisin', 'mash', 'cloud', 'dash', 'leap', 'slam', 'counter', 'ketchup', 'uppercut', 'jam', 'swap', 'beet', 'root', 'fish', 'salt', 'shakedown', 'taunt']);
export const BASE_ROSTER: CharId[] = ['lanttu', 'peruna', 'porkkana'];

/** Pelilogiikan johdetut arvot näyttöarvoista */
export function derived(def: CharDef) {
  return {
    walkSpeed: 2.6 + def.speed * 0.4,
    jumpVel: 9.6 + def.jump * 0.55,
    dmgMul: 0.62 + def.power * 0.075,
    weight: 0.7 + def.power * 0.05,
    /** Mehevyyttä sekunnissa palautuessa ja tauko ennen palautumista (ruutua) */
    juiceRegen: 28 + def.juice * 2.2,
    juiceDelay: Math.round(38 - def.juice * 1.2),
    /** torjujan Mehevyyden menetyksen kerroin (5 -> 1,0) */
    guardCost: 1.35 - def.guard * 0.07,
    /** hyökkääjän Mehevyyden menetys torjutusta lähi-iskusta, kerroin vahingosta */
    guardDrain: def.guard * 0.09,
  };
}
