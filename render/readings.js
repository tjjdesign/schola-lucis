// The readings of each Mass in the 1962 Missal, in Latin (Vulgate) and English (Douay-Rheims), from the
// references and Bible texts in jgabc. They're the Bible's text: the Missal's own openings ("In illo tempore",
// "Fratres") and its small changes of wording aren't there.
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

// where jgabc has the readings from before 1955, those of another feast, or none
const CORRECTED = {
  Quad6: ['Matthæus 26: 36-75; 27: 1-60'],            // after the epistle, below
  SCJ: ['Ad Ephesios 3: 8-12, 14-19', 'Joannes 19: 31-37'],
  May1: ['Ad Colossenses 3: 14-15, 17, 23-24', 'Matthæus 13: 54-58'],
  Quad6f: ['Osee 6: 1-6', 'Exodus 12: 1-11', 'Joannes 18: 1-40; 19: 1-42'],
};
CORRECTED.Quad6.unshift('Ad Philippenses 2: 5-11');
const PALMS = 'Matthæus 21: 1-9';
const VIGIL = ['Genesis 1: 1-31; 2: 1-2', 'Exodus 14: 24-31; 15: 1', 'Isaias 4: 2-6', 'Deuteronomium 31: 22-30'];
const ALL_SOULS = [
  ['First Mass', '1 Ad Corinthios 15: 51-57', 'Joannes 5: 25-29'],
  ['Second Mass', '2 Machabæorum 12: 43-46', 'Joannes 6: 37-40'],
  ['Third Mass', 'Apocalypsis 14: 13', 'Joannes 6: 51-55'],
];

const ENGLISH = {
  'Actus Apostolorum': 'Acts', 'Ad Colossenses': 'Colossians', 'Ad Corinthios': 'Corinthians', 'Ad Ephesios': 'Ephesians',
  'Ad Galatas': 'Galatians', 'Ad Hebræos': 'Hebrews', 'Ad Philippenses': 'Philippians', 'Ad Romanos': 'Romans',
  'Ad Thessalonicenses': 'Thessalonians', 'Ad Titum': 'Titus', Apocalypsis: 'Apocalypse', 'Canticum Canticorum': 'Canticle of Canticles',
  Daniel: 'Daniel', Deuteronomium: 'Deuteronomy', Ecclesiasticus: 'Ecclesiasticus', Exodus: 'Exodus', Ezechiel: 'Ezechiel', Genesis: 'Genesis',
  Isaias: 'Isaias', Jacobi: 'James', Joannes: 'John', Joannis: 'John', Joel: 'Joel', Judith: 'Judith', Leviticus: 'Leviticus', Lucas: 'Luke',
  Machabæorum: 'Machabees', Malachias: 'Malachias', Marcus: 'Mark', Matthæus: 'Matthew', Osee: 'Osee', Petri: 'Peter', Proverbia: 'Proverbs', Sapientia: 'Wisdom',
};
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
        const all = numbers.map(n => { const t = verses(edition, file).get(n); if (!t) throw new Error(`${edition} has no ${file} ${n}`); return t; });
        const out = [];
        for (let i = 0; i < all.length; i += VERSES_TOGETHER) out.push(all.slice(i, i + VERSES_TOGETHER).join(' '));
        return out;
      };
      texts[title] = { latin: paragraphs('vulgate'), english: paragraphs('douay-rheims') };
    }
    return title;
  }

  const part = (name, group, ref) => ({ name, group, reading: text(ref) });
  const isEpistle = ref => /^(\d )?(Ad |Petri|Jacobi|Joannis)/.test(ref);
  const lesson = ref => part(isEpistle(ref) ? 'Epistle' : 'Lesson', 'epistle', ref);

  /** A Mass's readings: those before the Gospel, and the Gospel. */
  function forMass(key, ref) {
    if (key === 'Nov2') {
      const named = (p, mass) => Object.assign(p, { name: `${p.name}, ${mass}` });
      return { lessons: [ALL_SOULS.map(([mass, e]) => named(lesson(e), mass))], gospel: ALL_SOULS.map(([mass, , g]) => named(part('Gospel', 'gospel', g), mass)) };
    }
    const refs = CORRECTED[key] || lectiones[key.replace(/^PentEpi/, 'Epi')] || lectiones[ref];
    if (!refs) throw new Error('no readings for ' + key);
    const gospel = refs[refs.length - 1].replace(/:(?=\d)/g, ': ');
    return {
      lessons: refs.slice(0, -1).map(r => [lesson(r)]),
      gospel: [part(/^Quad6f?$/.test(key) ? 'The Passion' : 'Gospel', 'gospel', gospel)],
    };
  }
  return { texts, forMass, palms: () => part('Gospel of the Palms', 'gospel', PALMS), vigil: () => VIGIL.map(lesson) };
};
