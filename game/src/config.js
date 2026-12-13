// Barisan Senja — data: terrain, unit classes, and the three campaign stages.
// Everything here is original: names, numbers, and maps were written for this game.

export const COLS = 12;
export const ROWS = 9;
export const TILE = 72;
export const BOARD_X = 18;
export const BOARD_Y = 54;

// Terrain keyed by the single letters used in the stage maps below.
// cost: movement points to enter (99 = impassable). def/avoid protect the
// unit standing there. heal: HP restored at the start of the owner's phase.
export const TERRAIN = {
  '.': { name: 'Padang',        cost: 1,  def: 0, avoid: 0,  heal: 0, color: '#7fae56', dark: '#6b9a47' },
  'r': { name: 'Jalan',         cost: 1,  def: 0, avoid: 0,  heal: 0, color: '#c9b078', dark: '#b49a5e' },
  'f': { name: 'Hutan',         cost: 2,  def: 2, avoid: 20, heal: 0, color: '#4e7d3a', dark: '#3d6630' },
  'h': { name: 'Bukit',         cost: 2,  def: 1, avoid: 15, heal: 0, color: '#a98f5f', dark: '#8f7748' },
  'w': { name: 'Sungai',        cost: 99, def: 0, avoid: 0,  heal: 0, color: '#3e7ea6', dark: '#2f6488' },
  'b': { name: 'Jembatan',      cost: 1,  def: 0, avoid: 0,  heal: 0, color: '#9a6b43', dark: '#7d5533' },
  'v': { name: 'Desa',          cost: 1,  def: 2, avoid: 10, heal: 6, color: '#8fb45e', dark: '#77994c' },
  'F': { name: 'Benteng',       cost: 1,  def: 3, avoid: 15, heal: 8, color: '#9b9484', dark: '#7e7767' },
  'W': { name: 'Tembok',        cost: 99, def: 0, avoid: 0,  heal: 0, color: '#6e675c', dark: '#575146' },
};

// Six unit classes with a counter triangle at the core:
//   Pedang (sword) beats Tombak (spear), Tombak beats Kuda (cavalry),
//   Kuda beats Pedang. Pemanah and Meriam strike from range but fold in
//   melee; Tabib cannot attack at all and keeps the line alive instead.
export const CLASSES = {
  pedang: {
    name: 'Prajurit Pedang', short: 'Pedang', icon: 'sword',
    hp: 30, atk: 11, def: 6, spd: 7, skl: 8, mov: 5, minRange: 1, maxRange: 1,
    beats: 'tombak', desc: 'Seimbang. Unggul melawan penombak.',
  },
  tombak: {
    name: 'Penombak', short: 'Tombak', icon: 'spear',
    hp: 32, atk: 10, def: 8, spd: 5, skl: 7, mov: 5, minRange: 1, maxRange: 1,
    beats: 'kuda', desc: 'Tembok besi. Tombaknya menghentikan kuda.',
  },
  kuda: {
    name: 'Penunggang Kuda', short: 'Kuda', icon: 'horse',
    hp: 28, atk: 12, def: 5, spd: 10, skl: 7, mov: 7, minRange: 1, maxRange: 1,
    beats: 'pedang', desc: 'Sangat cepat. Menghantam prajurit pedang.',
  },
  pemanah: {
    name: 'Pemanah', short: 'Pemanah', icon: 'bow',
    hp: 24, atk: 10, def: 4, spd: 8, skl: 10, mov: 5, minRange: 2, maxRange: 3,
    beats: null, desc: 'Menembak dari jarak 2–3. Lemah bila didekati.',
  },
  meriam: {
    name: 'Meriam Bambu', short: 'Meriam', icon: 'cannon',
    hp: 22, atk: 14, def: 3, spd: 3, skl: 6, mov: 4, minRange: 2, maxRange: 4,
    beats: null, splash: true, desc: 'Jarak 2–4, ledakan mengenai tetangga target.',
  },
  tabib: {
    name: 'Tabib', short: 'Tabib', icon: 'staff',
    hp: 24, atk: 0, def: 4, spd: 7, skl: 8, mov: 5, minRange: 1, maxRange: 2,
    beats: null, healer: true, healPower: 14, desc: 'Menyembuhkan kawan dari jarak 1–2.',
  },
};

// Roster entry: [classKey, col, row, displayName]. Names are invented for
// this archipelago campaign; the player leads the Senja (dusk-teal) banner
// against the Bara (ember-red) banner.
export const STAGES = [
  {
    id: 0,
    name: 'Babak 1 — Tepi Sungai Lintang',
    objective: 'Kalahkan semua pasukan Bara, atau rebut Benteng di timur.',
    briefing: 'Pasukan Bara menyeberangi Sungai Lintang. Tahan jembatan, ' +
      'pakai hutan sebagai pelindung, dan jangan biarkan pemanahmu didekati.',
    map: [
      '..ff..w..fF.',
      '.f....w.f...',
      '...hh.w..v..',
      '..f...b.....',
      '.v.rrrb.rrf.',
      '....f.w..h..',
      '.hh...w.f...',
      '..f..vw....f',
      '.....w..ff..',
    ],
    player: [
      ['pedang', 1, 4, 'Rara'], ['tombak', 2, 3, 'Bimo'],
      ['kuda', 1, 6, 'Sinta'], ['pemanah', 0, 3, 'Tio'],
      ['tabib', 0, 5, 'Nia'], ['pedang', 2, 5, 'Galih'],
    ],
    enemy: [
      ['pedang', 9, 4, 'Bara-1'], ['tombak', 10, 3, 'Bara-2'],
      ['kuda', 10, 6, 'Bara-3'], ['pemanah', 11, 3, 'Bara-4'],
      ['pedang', 8, 5, 'Bara-5'], ['tabib', 11, 5, 'Bara-6'],
    ],
  },
  {
    id: 1,
    name: 'Babak 2 — Desa di Antara Bukit',
    objective: 'Rebut Benteng, atau kalahkan semua pasukan Bara.',
    briefing: 'Dua desa di tengah peta menyembuhkan siapa pun yang ' +
      'mendudukinya. Rebut desa lebih dulu, lalu dorong ke benteng.',
    map: [
      '.ff.h..h.ff.',
      '..f..vv..f..',
      '.h..f..f..h.',
      '...rr..rr...',
      'f.r..WW..r.F',
      '...rr..rr...',
      '.h..f..f..h.',
      '..f..vv..f..',
      '.ff.h..h.ff.',
    ],
    player: [
      ['pedang', 1, 4, 'Rara'], ['tombak', 2, 3, 'Bimo'],
      ['kuda', 1, 6, 'Sinta'], ['pemanah', 0, 3, 'Tio'],
      ['meriam', 0, 5, 'Jaka'], ['tabib', 1, 5, 'Nia'],
      ['tombak', 2, 5, 'Wulan'],
    ],
    enemy: [
      ['pedang', 9, 4, 'Bara-1'], ['tombak', 9, 3, 'Bara-2'],
      ['kuda', 10, 6, 'Bara-3'], ['pemanah', 11, 3, 'Bara-4'],
      ['meriam', 11, 5, 'Bara-5'], ['tabib', 10, 5, 'Bara-6'],
      ['pedang', 8, 5, 'Bara-7'], ['kuda', 10, 2, 'Bara-8'],
    ],
  },
  {
    id: 2,
    name: 'Babak 3 — Benteng Teluk Senja',
    objective: 'Rebut Benteng Teluk Senja di seberang sungai.',
    briefing: 'Pertahanan terakhir Bara: meriam di bukit, kuda di jalan, ' +
      'dan benteng yang menyembuhkan penjaganya. Serang bersama-sama.',
    map: [
      '..f.w..hh.F.',
      '.h..w.f..W..',
      '....b..f....',
      '.ff.w.rr.vf.',
      '.v.rbrr..h..',
      '....w...f...',
      '.hh.w.f..v..',
      '..f.b....h..',
      '....w.ff....',
    ],
    player: [
      ['pedang', 1, 4, 'Rara'], ['tombak', 2, 3, 'Bimo'],
      ['kuda', 1, 6, 'Sinta'], ['pemanah', 0, 3, 'Tio'],
      ['meriam', 0, 5, 'Jaka'], ['tabib', 1, 5, 'Nia'],
      ['kuda', 2, 6, 'Damar'], ['tombak', 2, 5, 'Wulan'],
    ],
    enemy: [
      ['tombak', 10, 1, 'Penjaga'], ['pedang', 9, 4, 'Bara-1'],
      ['kuda', 8, 4, 'Bara-2'], ['pemanah', 9, 2, 'Bara-3'],
      ['meriam', 8, 1, 'Bara-4'], ['tabib', 10, 3, 'Bara-5'],
      ['pedang', 7, 5, 'Bara-6'], ['kuda', 9, 6, 'Bara-7'],
      ['tombak', 8, 6, 'Bara-8'],
    ],
  },
];

export const TEAM = {
  player: { name: 'Barisan Senja', color: '#0e7c86', light: '#35b6c4', dark: '#0a5560' },
  enemy:  { name: 'Pasukan Bara', color: '#c0392b', light: '#e5735c', dark: '#8e2a1e' },
};

export const DIFFICULTY = {
  normal: { name: 'Normal', enemyHp: 0, enemyAtk: 0 },
  sulit:  { name: 'Sulit',  enemyHp: 6, enemyAtk: 2 },
};
