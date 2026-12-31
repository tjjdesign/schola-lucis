// The readings of each Mass in the 1962 Missal, in Latin (Vulgate) and English (Douay-Rheims), from the
// references and Bible texts in jgabc. They're the Bible's text: the Missal's own openings ("In illo tempore",
// "Fratres") and its small changes of wording aren't there.
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

// where jgabc has the readings from before 1955, those of another day, or none; checked with Divinum Officium
const DOCTOR = ['2 Ad Timotheum 4: 1-8', 'Matthæus 5: 13-19'], POPE = ['1 Petri 5: 1-4, 10-11', 'Matthæus 16: 13-19'];
const BISHOP = ['Ecclesiasticus 44: 16-27; 45: 3-20', 'Matthæus 25: 14-23'], VIRGIN = ['2 Ad Corinthios 10: 17-18; 11: 1-2', 'Matthæus 25: 1-13'];
const VIRGIN_MARTYR = ['Ecclesiasticus 51: 13-17', 'Matthæus 13: 44-52'];
const CORRECTED = {
  Quad6: ['Matthæus 26: 36-75; 27: 1-60'],            // after the epistle, below
  Pasc5w: ['Ad Ephesios 4: 7-13', 'Joannes 17: 1-11'],
  SCJ: ['Ad Ephesios 3: 8-12, 14-19', 'Joannes 19: 31-37'],
  Quad6f: ['Osee 6: 1-6', 'Exodus 12: 1-11', 'Joannes 18: 1-40; 19: 1-42'],
  NatOct: ['Ad Titum 3: 4-7', 'Lucas 2: 15-20'],
  Jan11: POPE, Jan18p: VIRGIN_MARTYR,
  Jan24: ['1 Ad Timotheum 6: 11-16', 'Lucas 14: 26-33'],
  Feb18: ['Jacobi 1: 12-18', 'Lucas 14: 26-33'],
  Feb23: DOCTOR,
  May1: ['Ad Colossenses 3: 14-15, 17, 23-24', 'Matthæus 13: 54-58'],
  May3m: ['1 Petri 1: 3-7', 'Joannes 15: 5-11'],
  May8: ['Apocalypsis 1: 1-5', 'Matthæus 18: 1-10'],
  May30: POPE, Jun1: VIRGIN, Jun6: BISHOP,
  Jun15: ['Sapientia 3: 1-8', 'Lucas 10: 16-20'],
  Jul3: ['2 Ad Timotheum 3: 14-17; 4: 1-5', 'Matthæus 10: 28-33'],
  Jul21: DOCTOR, Jul24c: VIRGIN_MARTYR,
  Jul30: ['2 Ad Corinthios 6: 4-10', 'Matthæus 5: 1-12'],
  Aug1: ['Ad Hebræos 11: 33-39', 'Lucas 12: 1-8'],
  Aug8: ['Ecclesiasticus 31: 8-11', 'Lucas 12: 35-40'],
  Aug11: ['Ad Hebræos 11: 33-39', 'Lucas 12: 1-8'],
  Aug18: ['2 Ad Timotheum 2: 8-10; 3: 10-12', 'Joannes 12: 24-26'],
  Sep9: ['2 Ad Timotheum 2: 8-10; 3: 10-12', 'Matthæus 10: 26-32'],
  Sep11: ['Ad Hebræos 10: 32-38', 'Lucas 12: 1-8'],
  Sep26: ['Ad Hebræos 10: 32-38', 'Lucas 12: 1-8'],
  Oct25: ['2 Ad Corinthios 6: 4-10', 'Lucas 11: 47-51'],
  Nov8: ['Ad Hebræos 11: 33-39', 'Matthæus 5: 1-12'],
  Nov29: ['2 Ad Timotheum 2: 8-10; 3: 10-12', 'Matthæus 10: 26-32'],
  Dec10: POPE,
};
// a martyr's Mass from the common in Eastertide has its own readings, but for those proper to the saint
const PASCHAL = {
  mass_one_martyr: ['Sapientia 5: 1-5', 'Joannes 15: 1-7'],
  mass_two_or_more_martyr: ['1 Petri 1: 3-7', 'Joannes 15: 5-11'],
};
const OWN_AT_EASTER = {
  Apr13: [null, 'Lucas 14: 26-33'],
  Apr23: ['2 Ad Timotheum 2: 8-10; 3: 10-12', null],
  Apr25: ['Ezechiel 1: 10-14', 'Lucas 10: 1-9'],
  Apr29: ['2 Ad Timotheum 2: 8-10; 3: 10-12', null],
};
CORRECTED.Quad6.unshift('Ad Philippenses 2: 5-11');
const PALMS = 'Matthæus 21: 1-9';
const VIGIL = ['Genesis 1: 1-31; 2: 1-2', 'Exodus 14: 24-31; 15: 1', 'Isaias 4: 2-6', 'Deuteronomium 31: 22-30'];
const ALL_SOULS = [
  ['First Mass', '1 Ad Corinthios 15: 51-57', 'Joannes 5: 25-29'],
  ['Second Mass', '2 Machabæorum 12: 43-46', 'Joannes 6: 37-40'],
  ['Third Mass', 'Apocalypsis 14: 13', 'Joannes 6: 51-55'],
];

const THE_DEAD = [
  ['at a burial', '1 Ad Thessalonicenses 4: 12-17', 'Joannes 11: 21-27'],
  ['on an anniversary', '2 Machabæorum 12: 43-46', 'Joannes 6: 37-40'],
  ['on any day', 'Apocalypsis 14: 13', 'Joannes 6: 51-55'],
];

const ENGLISH = {
  'Actus Apostolorum': 'Acts', 'Ad Colossenses': 'Colossians', 'Ad Corinthios': 'Corinthians', 'Ad Ephesios': 'Ephesians',
  'Ad Galatas': 'Galatians', 'Ad Hebræos': 'Hebrews', 'Ad Philippenses': 'Philippians', 'Ad Romanos': 'Romans',
  'Ad Thessalonicenses': 'Thessalonians', 'Ad Timotheum': 'Timothy', 'Ad Titum': 'Titus', Amos: 'Amos', Apocalypsis: 'Apocalypse',
  'Canticum Canticorum': 'Canticle of Canticles', Daniel: 'Daniel', Deuteronomium: 'Deuteronomy', Ecclesiasticus: 'Ecclesiasticus', Esther: 'Esther',
  Exodus: 'Exodus', Ezechiel: 'Ezechiel', Genesis: 'Genesis', Isaias: 'Isaias', Jacobi: 'James', Jeremias: 'Jeremias', Joannes: 'John', Joannis: 'John',
  Joel: 'Joel', Jonas: 'Jonas', Judith: 'Judith', Judæ: 'Jude', Leviticus: 'Leviticus', Lucas: 'Luke', Machabæorum: 'Machabees', Malachias: 'Malachias',
  Marcus: 'Mark', Matthæus: 'Matthew', Michæa: 'Micheas', Nehemiæ: 'Nehemias', Numeri: 'Numbers', Osee: 'Osee', Petri: 'Peter', Proverbia: 'Proverbs',
  Regum: 'Kings', Sapientia: 'Wisdom', Tobiæ: 'Tobias', Zacharias: 'Zacharias',
};
// verses jgabc's Douay-Rheims lacks, from Project Gutenberg's
const MISSING = {
  'Esther 13:8': 'But Mardochai besought the Lord, remembering all his works,',
  'Esther 13:9': 'And said: O Lord, Lord, almighty king, for all things are in thy power, and there is none that can resist thy will, if thou determine to save Israel.',
  'Esther 13:10': 'Thou hast made heaven and earth and all things that are under the cope of heaven.',
  'Esther 13:11': 'Thou art Lord of all, and there is none that can resist thy majesty.',
  'Esther 13:15': 'And now, O Lord, O king, O God of Abraham, have mercy on thy people, because our enemies resolve to destroy us, and extinguish thy inheritance.',
  'Esther 13:16': 'Despise not thy portion, which thou hast redeemed for thyself out of Egypt.',
  'Esther 13:17': 'Hear my supplication, and be merciful to thy lot and inheritance, and turn our mourning into joy, that we may live and praise thy name, O Lord, and shut not the mouths of them that sing to thee.',
  'Amos 9:15': 'And I will plant them upon their own land: and I will no more pluck them out of their land which I have given them, saith the Lord thy God.',
};
// where a verse of the English runs on into the next one
const RUNS_ON = { 'Amos 9:14': / And I will plant them upon their own land:.*$/ };
const VERSES_TOGETHER = 4;

module.exports = function loadReadings(jgabc) {
  const ctx = vm.createContext({ console });
  vm.runInContext(fs.readFileSync(path.join(jgabc, 'lectiones.js'), 'utf8'), ctx);
  const lectiones = vm.runInContext('lectiones', ctx);
  const books = {}, texts = {};

  function verses(edition, book) {
    return books[edition + book] ||= new Map(fs.readFileSync(path.join(jgabc, edition, book + '.txt'), 'utf8').split(/\r?\n/).filter(Boolean)
      .map(l => l.split('\t')).map(([c, v, ...t]) => [c + ':' + v, t.join(' ').normalize('NFC').replace(/[[\]]/g, '').trim()]));
  }

  /** Adds the text of a reference such as "2 Ad Corinthios 11: 19-33; 12: 1-9", and returns its key. */
  function text(ref) {
    const m = /^(?:(\d) )?([^\d]+?) (\d.*)$/.exec(ref);
    if (!m || !ENGLISH[m[2]]) throw new Error('unknown book: ' + ref);
    const file = m[2] + (m[1] ? ' ' + m[1] : '');
    const numbers = [];
    let chapter = null;
    for (const range of m[3].split(/[,;]/)) {
      const r = /^\s*(?:(\d+):\s*)?(\d+)(?:-(\d+))?\s*$/.exec(range);
      if (!r) throw new Error('unreadable reference: ' + ref);
      chapter = r[1] || chapter;
      for (let v = +r[2]; v <= +(r[3] || r[2]); v++) numbers.push(chapter + ':' + v);
    }
    const title = `${m[1] ? m[1] + ' ' : ''}${ENGLISH[m[2]]} ${m[3].replace(/:\s*/g, ':')}`;
    if (!texts[title]) {
      const paragraphs = edition => {
        const all = numbers.map(n => { let t = verses(edition, file).get(n); if (edition !== 'vulgate') t = t ? t.replace(RUNS_ON[`${file} ${n}`] || /$^/, '') : MISSING[`${file} ${n}`]; if (!t) throw new Error(`${edition} has no ${file} ${n}`); return t; });
        const out = [];
        for (let i = 0; i < all.length; i += VERSES_TOGETHER) out.push(all.slice(i, i + VERSES_TOGETHER).join(' '));
        return out;
      };
      texts[title] = { latin: paragraphs('vulgate'), english: paragraphs('douay-rheims') };
    }
    return title;
  }

  const part = (name, group, ref) => ({ name, group, reading: text(ref) });
  const isEpistle = ref => /^(\d )?(Ad |Petri|Jacobi|Joannis|Judæ)/.test(ref);
  const lesson = ref => part(isEpistle(ref) ? 'Epistle' : 'Lesson', 'epistle', ref);

  /** A Mass's readings: those before the Gospel, and the Gospel. Null when jgabc has none. */
  function forMass(key, ref, paschalCommon) {
    const several = { Nov2: ALL_SOULS, defunctorum: THE_DEAD }[key];
    if (several) {
      const named = (p, mass) => Object.assign(p, { name: `${p.name}, ${mass}` });
      return { lessons: [several.map(([mass, e]) => named(lesson(e), mass))], gospel: several.map(([mass, , g]) => named(part('Gospel', 'gospel', g), mass)) };
    }
    let refs = CORRECTED[key] || lectiones[key.replace(/^PentEpi/, 'Epi')] || lectiones[ref];
    if (PASCHAL[paschalCommon]) refs = PASCHAL[paschalCommon].map((r, i) => (OWN_AT_EASTER[key] || [])[i] || r);
    if (!refs) return null;
    refs = refs.map(r => r.replace(' et ', ', ').replace(/:(?=\d)/g, ': ').replace(/,(?=\d)/g, ', '));
    return {
      lessons: refs.slice(0, -1).map(r => [lesson(r)]),
      gospel: [part(/^Quad6[twf]?$/.test(key) ? 'The Passion' : 'Gospel', 'gospel', refs[refs.length - 1])],
    };
  }
  return { texts, forMass, palms: () => part('Gospel of the Palms', 'gospel', PALMS), vigil: () => VIGIL.map(lesson) };
};
