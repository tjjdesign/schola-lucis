// The Masses of the 1962 Missal, in its order and by jgabc's names for them. jgabc also has feasts, vigils and rites
// from before 1955, which are left out. Checked against the 1960 calendar in Divinum Officium.
'use strict';
const range = (p, a, b) => Array.from({ length: b - a + 1 }, (_, i) => p + (a + i));
const week = (n, days = 'mtwhfs') => [n, ...[...days].map(d => n + d)];

const TIME = [
  ['Advent', ['Adv1', 'Adv2', 'Adv3', 'Adv3w', 'Adv3f', 'Adv3s', 'Adv4', 'Dec24']],
  ['Christmas and Epiphany', ['Dec25_1', 'Dec25_2', 'Dec25_3', 'Nat1', 'NatOct', 'Jan1', 'Nat2', 'Epi', 'Epi1', 'Epi1s', ...range('Epi', 2, 6)]],
  ['Septuagesima', ['7a', '6a', '5a']],
  ['Lent', ['5aw', '5ah', '5af', '5as', ...[1, 2, 3, 4].flatMap(n => week('Quad' + n))]],
  ['Passiontide and Holy Week', [...week('Quad5'), 'Quad5f_sd', ...week('Quad6')]],
  ['Eastertide', [...week('Pasc0'), ...range('Pasc', 1, 5), 'litaniis', 'Pasc5w', 'Asc', 'Pasc6', 'Pasc6s', ...week('Pent0')]],
  ['After Pentecost', ['Pent1', 'Pent1w', 'CorpusChristi', 'Pent2', 'SCJ', ...range('Pent', 3, 17), 'EmbWedSept', 'EmbFriSept', 'EmbSatSept',
    ...range('Pent', 18, 23), ...range('PentEpi', 3, 6), 'Pent24', 'ChristusRex']],
];

// By month: the feasts of every class, then the commemorations, which have a Mass of their own on a free day
const SAINTS = [
  ['January', '13 14 15 16 17 20 21 22 23 24 25 26 27 28 29 30 31', '11 18p 19'],
  ['February', '1 2 4 5 6 7 8 9 10 11 12 22 23 24or25 27or28', '3 14 15 18'],
  ['March', '4 6 7 8 9 10 12 17 18 19 21 24 25 27 28', ''],
  ['April', '2 4 5 11 13 14 21 22 24 25 26 27 28 29 30', '17 23'],
  ['May', '1 2 4 5 7 9 10 11 12 13 15 16 17 18 19 20 25 26 27 28 29 31', '3m 14 30'],
  ['June', '1 4 5 6 10 11 12 13 14 17 18 19 21 22 23 24 25 26 28 29 30', '2 9 15 20'],
  ['July', '1 2 3 5 7 8 10 12 14 15 18 19 20 21 22 23 25 26 28 29 31', '11 16 17 24c 27 30'],
  ['August', '2 4 5 6 7 8 9 10 12 14 15 16 17 19 20 21 22 23 24 25 27 28 29 30 31', '1 11 13 18 26'],
  ['September', '2 3 5 8 10 12 14 15 16 18 19 21 22 23 27 28 29 30', '1 9 11 17 20 24 26'],
  ['October', '2 3 4 6 7 8 9 10 11 13 14 15 16 17 18 19 20 23 24 28', '1 5 21 25 26'],
  ['November', '1 2 4 9 10 11 12 13 14 15 16 17 18 19 20 21 22 23 24 25 26 30', '8 29'],
  ['December', '2 3 4 6 7 8 11 13 16 21 26 27 28', '5 10 29 31'],
];
// not in the general calendar, but in the Missal's supplement or a national one
const IN_SOME_PLACES = ['May3', 'May6', 'May8', 'May24', 'Sep26a', 'Oct25a', 'Nov13a', 'Nov27', 'Dec12', 'Dec18'];

// commemorations jgabc has no entry for, and the common each uses
const ADDED = {
  Jan18p: { ref: 'mass_ii_virgin_martyr', title: 'St Prisca' },
  May3m: { ref: 'mass_two_or_more_martyr', title: 'Ss Alexander, Eventius, Theodulus and Juvenal' },
  Jul24c: { ref: 'mass_ii_virgin_martyr', title: 'St Christina' },
};

const VOTIVE = [
  ['For the days of the week', { votiveST: 'Mondays', votiveA: 'Tuesdays', votiveJ: 'Wednesdays', votivePP: 'Wednesdays', votiveOA: 'Wednesdays',
    votiveSS: 'Thursdays', votiveSES: 'Thursdays', votiveJCSES: 'Thursdays', votiveSC: 'Fridays', votivePJC: 'Fridays', votiveSCJ: 'Fridays' }],
  ['Our Lady on Saturday', { SMadvent: 'In Advent', SMchristmas: 'From Christmas to Candlemas', SMlent: 'From Candlemas to Easter',
    SMeaster: 'From Easter to Pentecost', SMpentecost: 'From Pentecost to Advent', Aug22: 'First Saturdays' }],
  ['Weddings, the dead, and dedications', { nuptialis: '', defunctorum: '', dedicatio: '' }],
  ['For various needs', { votiveESP: '', votiveFP: '', votiveED: '', votiveUE: '', votiveTB: '', votiveP: '', votiveVM: '', votiveRP: '', votivePIA: '',
    votiveMPI: '', votiveGBM: '', votiveQN: '', votiveECJ: '' }],
];

const MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
/** The seasons a fixed day can fall in over the centuries: Septuagesima is from January 18, and Eastertide
 *  has no feasts before March 30 or after June 12, but for the two that are moved. */
function seasonsOf(key) {
  if (key === 'Apr24') return ['Pasch'];     // in Lent once a century or so, when it has no Mass
  const m = /^([A-Z][a-z]{2})(\d+)/.exec(key);
  const d = (MONTHS.indexOf(m[1]) + 1) * 100 + Number(m[2]);
  return [...(d <= 221 || d >= 516 ? [''] : []), ...(d >= 118 && d <= 424 ? ['Quad'] : []), ...(d >= 330 && d <= 612 || /^Mar(19|25)$/.test(key) ? ['Pasch'] : [])];
}

const saints = SAINTS.map(([month, feasts, commemorated]) => {
  const p = month.slice(0, 3), day = s => parseInt(s, 10);
  const list = [...feasts.split(' ').map(s => [s, false]), ...commemorated.split(' ').filter(Boolean).map(s => [s, true])];
  return [month, list.sort((a, b) => day(a[0]) - day(b[0])).map(([s, c]) => ({
    key: p + s, detail: `${month} ${s.replace(/[pmc]$/, '').replace('or', ' or ')}${c ? ', commemoration' : ''}`,
  }))];
});
const longMonth = k => SAINTS.find(([m]) => k.startsWith(m.slice(0, 3)))[0];
saints.push(['In some places', IN_SOME_PLACES.map(key => ({ key, detail: `${longMonth(key)} ${/\d+/.exec(key)[0]}` }))]);

module.exports = {
  ADDED, seasonsOf,
  SUNDAY: /^(Adv\d|Nat1|Epi[1-6]|[765]a|Quad[1-6]|Pasc[0-6]|Pent\d+|PentEpi\d|ChristusRex)$/,
  SECTIONS: [
    { title: 'Proper of the Time', groups: TIME.map(([title, keys]) => ({ title, entries: keys.map(key => ({ key, detail: '' })) })) },
    { title: 'Proper of the Saints', groups: saints.map(([title, entries]) => ({ title, entries })) },
    { title: 'Votive Masses', groups: VOTIVE.map(([title, o]) => ({ title, entries: Object.entries(o).map(([key, detail]) => ({ key, detail })) })) },
  ],
};
