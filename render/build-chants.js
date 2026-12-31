#!/usr/bin/env node
// Builds everything Schola Lucis shows, for the 1962 Missal: the propers of Sundays and of 1st and
// 2nd class feasts with their readings, and the Kyriale. Writes, under tool/src/main/assets/chant/:
//   catalog.json   the Masses, the Kyriale, and each chant's staff lines as [bytes, pixel height]
//   readings.json  the text of the readings
//   <chant>.bin    a chant's staff lines, as PNGs one after another
//
//   node build-chants.js --jgabc ../../jgabc --exsurge ../../exsurge [--only Adv1,Mar19Quad]
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
const { fork } = require('child_process');
const prep = require('./gabc-prep');
const R = require('./render-mass');
const loadGloriaPatri = require('./gloria-patri');
const loadReadings = require('./readings');
const ordinaryFor = require('./ordinary');

const ZOOM = 2.77;          // about four staff lines a screen
const SCREEN = { screenWidth: 1080, margin: 40 };
const OUT = path.join(__dirname, '../tool/src/main/assets/chant');

// ---------- what to include ----------
const range = (p, a, b) => Array.from({ length: b - a + 1 }, (_, i) => p + (a + i));
const TEMPORAL = [
  ...range('Adv', 1, 4), 'Dec24', 'Dec25_1', 'Dec25_2', 'Dec25_3', 'Nat1', 'Jan1', 'Nat2', 'Epi',
  ...range('Epi', 1, 6), '7a', '6a', '5a', '5aw', ...range('Quad', 1, 6), 'Quad6h', 'Quad6f', 'Quad6s',
  'Pasc0', 'Pasc0m', 'Pasc0t', 'Pasc0w', 'Pasc0h', 'Pasc0f', 'Pasc0s', ...range('Pasc', 1, 5), 'Asc', 'Pasc6', 'Pasc6s',
  'Pent0', 'Pent0m', 'Pent0t', 'Pent0w', 'Pent0h', 'Pent0f', 'Pent0s', 'Pent1', 'CorpusChristi', 'Pent2', 'SCJ',
  ...range('Pent', 3, 23), 'PentEpi3', 'PentEpi4', 'PentEpi5', 'PentEpi6', 'Pent24', 'ChristusRex',
];
// fixed feasts of the 1st and 2nd class in the 1960 calendar; the seasons each can fall in, when its chants differ
const SANCTORAL = {
  Jan13: '', Feb2: ',Quad', Feb22: ',Quad', Feb24or25: ',Quad', Mar19: 'Quad,Pasch', Mar25: 'Quad,Pasch', Apr25: 'Pasch',
  May1: 'Pasch', May11: 'Pasch', May31: ',Pasch', Jun24: '', Jun29: '', Jul1: '', Jul2: '', Jul25: '', Jul26: '',
  Aug6: '', Aug10: '', Aug15: '', Aug16: '', Aug22: '', Aug24: '', Sep8: '', Sep14: '', Sep15: '', Sep21: '', Sep29: '',
  Oct7: '', Oct11: '', Oct18: '', Oct28: '', Nov1: '', Nov2: '', Nov9: '', Nov30: '', Dec8: '', Dec21: '', Dec26: '', Dec27: '', Dec28: '',
};
const TITLES = {
  Nat2: 'The Most Holy Name of Jesus', Epi: 'The Epiphany', Epi1: 'The Holy Family', Jan1: 'Octave of Christmas',
  Dec24: 'Vigil of Christmas', Dec25_1: 'Christmas: Midnight Mass', Dec25_2: 'Christmas: Mass at Dawn', Dec25_3: 'Christmas: Mass of the Day',
  Pasc1: 'Low Sunday', Pasc6: 'Sunday after the Ascension', Pasc6s: 'Vigil of Pentecost', Asc: 'The Ascension', Pent0: 'Pentecost',
  Pent2: '2nd Sunday after Pentecost', Pent3: '3rd Sunday after Pentecost', SCJ: 'The Sacred Heart of Jesus', ChristusRex: 'Christ the King',
  PentEpi3: '3rd Sunday left over after Epiphany', PentEpi4: '4th Sunday left over after Epiphany',
  PentEpi5: '5th Sunday left over after Epiphany', PentEpi6: '6th Sunday left over after Epiphany',
  Aug22: 'The Immaculate Heart of Our Lady', Nov1: 'All Saints', Nov2: 'All Souls', Quad6h: 'Holy Thursday',
  Feb22: 'Chair of St Peter', May1: 'St Joseph the Worker', Nov9: 'Dedication of the Archbasilica of Our Saviour',
};
const PART_NAMES = {
  introitus: 'Introit', graduale: 'Gradual', alleluia: 'Alleluia', tractus: 'Tract', sequentia: 'Sequence',
  offertorium: 'Offertory', communio: 'Communion',
};
const SLOTS = [['in', 'Introit'], ['gr', 'Gradual'], ['al', 'Alleluia'], ['tr', 'Tract'], ['seq', 'Sequence'], ['of', 'Offertory'], ['co', 'Communion']];
const FULL_SLOT = { in: 'introitus', gr: 'graduale', al: 'alleluia', tr: 'tractus', seq: 'sequentia', of: 'offertorium', co: 'communio' };

// chants after Mass that jgabc doesn't list with it: the hymns of the Corpus Christi procession in the
// Roman Ritual, ending with the Tantum ergo at Benediction
const AFTER = {
  CorpusChristi: ['The Procession of the Blessed Sacrament', [1310, 2274, 53, 2092, 2809, 2176]],
};
// where jgabc keeps a Mass's extra chants under another name
const EXTRAS_FROM = { Nov2: 'defunctorum' };

const isRegExp = o => Object.prototype.toString.call(o) === '[object RegExp]';
const isArray = o => Array.isArray(o) || Object.prototype.toString.call(o) === '[object Array]';
const clone = o => Object.assign({}, o);

// ---------- which chants a Mass has, following updateDay() in jgabc's propers.js ----------
function resolve(proprium, key, season) {
  const own = proprium[key] || {};
  const ref = own.ref || key;
  let sel = proprium[key + season] || proprium[ref + season];
  if (!sel && proprium[ref]) {
    sel = proprium[ref];
    if (season && key !== ref) {
      sel = clone(sel);
      if (sel.alPaschID && !sel.grPaschID) sel.grPaschID = sel.alID;
      Object.assign(sel, own); delete sel.ref;
    }
  }
  if (sel && sel.ref && proprium[sel.ref]) sel = proprium[sel.ref];
  if (!sel) throw new Error('No Mass ' + key);
  sel = clone(sel);
  for (const k of Object.keys(sel)) if (isArray(sel[k])) sel[k] = [...sel[k]];
  if (season && key !== ref) {
    let suffix = null;
    if (season === 'Quad') { delete sel.alID; suffix = /^(\w{2,3})(?:Quad|Sept)ID$/; }
    else if (season === 'Pasch' && sel.alID) {
      sel.grID = isArray(sel.alID) ? sel.alID.shift() : sel.grID;
      suffix = /^(\w{2,3})PaschID$/;
    }
    for (const k of Object.keys(sel)) { const m = suffix && suffix.exec(k); if (m) sel[m[1] + 'ID'] = sel[k]; }
    if (!('grID' in sel) && isArray(sel.alID) && sel.alID.length > 1) sel.grID = sel.alID.shift();
  }
  return sel;
}

function plan(jgabc, exsurge) {
  const jg = R.loadJgabc(jgabc, exsurge);
  const ctx = vm.createContext({ console });
  vm.runInContext(fs.readFileSync(path.join(jgabc, 'propersdata.js'), 'utf8'), ctx);
  vm.runInContext(fs.readFileSync(path.join(jgabc, 'ordinarydata.js'), 'utf8'), ctx);
  const get = n => vm.runInContext(n, ctx);
  const [proprium, extraChants] = [get('proprium'), get('extraChants')];
  const english = {};
  for (const k of [...get('sundayKeys'), ...get('saintKeys'), ...get('ultimaeDominicaePostPentecosten')]) if (k.key) english[k.key] = k.en.trim();

  const readings = loadReadings(jgabc);

  const jobs = new Map();   // chant key -> how to make it
  const header = id => jg.getHeader(fs.readFileSync(path.join(jgabc, 'gabc', id + '.gabc'), 'utf8'));
  const partOf = h => String(h.officePart || h['office-part'] || '').trim().toLowerCase();
  const warnings = [];

  function chant(id, o = {}) {
    id = String(id);
    if (!fs.existsSync(path.join(jgabc, 'gabc', id + '.gabc'))) { warnings.push(`${o.mass}: no file for chant ${id}`); return null; }
    let key = id.replace(/\W+/g, '_');
    const src = fs.readFileSync(path.join(jgabc, 'gabc', id + '.gabc'), 'utf8');
    const paschal = !!o.paschal && /T\.\s*P\./.test(src);
    if (paschal) key += '_p';
    if (o.noGloriaPatri) key += '_n';
    const replace = (o.replace || []).map(x => isRegExp(x) ? { re: x.source, flags: x.flags } : x);
    if (replace.length) key += '_' + o.mass.toLowerCase();
    if (!jobs.has(key)) jobs.set(key, { key, id, paschal, noGloriaPatri: !!o.noGloriaPatri, introit: o.introit, replace });
    return key;
  }

  function extras(mass, list, paschal, group = '') {
    const out = [];
    let title = null;
    list.forEach((x, i) => {
      if (x.title) title = x.title.replace(/<[^>]*>/g, '');
      let id = x.id;
      if (id && typeof id === 'object') id = Object.values(id)[0];
      let key = null, name = null;
      if (id != null) {
        key = chant(id, { mass, paschal, replace: x.gabcReplace && [...x.gabcReplace] });
        if (key) name = header(id).name;
      } else if (x.gabc) {
        key = `x_${mass}_${group && group + '_'}${i}`.toLowerCase().replace(/\W+/g, '_');
        if (jobs.has(key) && jobs.get(key).gabc !== x.gabc) throw new Error('two chants called ' + key);
        jobs.set(key, { key, gabc: x.gabc, paschal, replace: [] });
      }
      if (!key) return;
      out.push({ name: title ? titleCase(title) : '', incipit: name || '', chant: key });
      title = null;
    });
    return out;
  }
  const titleCase = s => /^[IVX]+\.?$/.test(s) ? 'Antiphon ' + s.replace('.', '') : s === s.toUpperCase() ? s.toLowerCase().replace(/(^|\s)(?!of |the |and )\w/g, c => c.toUpperCase()).replace(/^\w/, c => c.toUpperCase()) : s;

  function mass(key, season) {
    const sel = resolve(proprium, key, season);
    const paschal = season === 'Pasch' || /^(Pasc|Asc|Pent0)/.test(key);
    const parts = [];
    const ex = extraChants[EXTRAS_FROM[key] || key];
    const groups = ex && isArray(ex) ? { before: [...ex] } : ex || {};
    const add = (...names) => names.forEach(n => { if (groups[n]) parts.push(...extras(key, [...groups[n]], paschal, n === 'before' ? '' : n)); });
    add('before', 'asperges', 'introitus');
    for (const [slot, name] of SLOTS) {
      const ids = sel[slot + 'ID'];
      if (ids != null && ids !== '') for (const id of isArray(ids) ? ids : String(ids).split(/\s*,\s*/)) {
        const k = chant(id, {
          mass: key + season, paschal, introit: slot === 'in',
          noGloriaPatri: slot === 'in' && sel.gloriaPatri === false,
          replace: sel[FULL_SLOT[slot] + 'Replace'] && [...sel[FULL_SLOT[slot] + 'Replace']],
        });
        if (!k) continue;
        const h = header(id);
        // a feast in Paschaltide has an Alleluia where the Gradual would be, so the chant's own kind names it
        parts.push({ name: (slot === 'gr' && PART_NAMES[partOf(h)]) || name, incipit: h.name || '', chant: k });
      }
      if (slot === 'gr') add('graduale');
      if (slot === 'al') add('alleluia');
    }
    add('before-ite', 'ite');
    for (const g of Object.keys(groups)) if (!['before', 'asperges', 'introitus', 'graduale', 'alleluia', 'before-ite', 'ite'].includes(g)) {
      warnings.push(`${key}: extra chants at "${g}" put last`); add(g);
    }
    if (key === 'Quad6h' && extraChants['Quad6h-lotio']) {   // the washing of the feet comes after the Gospel
      const washing = extraChants['Quad6h-lotio'];
      const list = extras('Quad6h-lotio', isArray(washing) ? [...washing] : [].concat(...Object.values(washing).map(g => [...g])), false);
      if (list.length) { list[0].name = 'The Washing of the Feet'; parts.splice(parts.findIndex(p => p.name === 'Offertory'), 0, ...list); }
    }
    if (AFTER[key]) AFTER[key][1].forEach((id, i) => {
      const k = chant(id, { mass: key });
      if (k) parts.push({ name: i ? '' : AFTER[key][0], incipit: header(id).name || '', chant: k });
    });
    if (!parts.length) warnings.push(`${key}${season}: no chants`);
    return parts;
  }

  // puts the readings and the ordinary where they come in the Mass
  function complete(key, parts, { lessons, gospel }, ord) {
    const before = (test, items) => {
      const i = parts.findIndex(test);
      if (i < 0) throw new Error(`${key}: nowhere to put ${items.map(x => x.name)}`);
      parts.splice(i, 0, ...items);
    };
    const after = (test, items) => {
      const i = parts.length - 1 - [...parts].reverse().findIndex(test);
      if (i >= parts.length) throw new Error(`${key}: nowhere to put ${items.map(x => x.name)}`);
      parts.splice(i + 1, 0, ...items);
    };
    const called = name => p => p.name === name;
    const starts = incipit => p => (p.incipit || '').startsWith(incipit);
    if (key === 'Quad6f') {
      before(starts('Domine audivi'), lessons[0]);
      before(starts('Eripe me'), lessons[1]);
      after(starts('Eripe me'), gospel);
      return parts;
    }
    if (key === 'Quad6s') {
      const [creation, exodus, isaias, moses] = readings.vigil();
      before(starts('Cantemus Domino'), [creation, exodus]);
      before(starts('Vinea facta'), [isaias]);
      before(starts('Attende'), [moses]);
      before(starts('Confitemini'), [...ord.kyrie, ...ord.gloria, ...lessons[0]]);
      after(starts('Laudate'), [...gospel, ...ord.sanctus]);
      return parts;
    }
    if (key === 'Quad6') before(called('The Procession with Blessed Palms'), [readings.palms()]);
    // each lesson has its own Gradual, Alleluia or Tract after it
    const between = p => /^(Gradual|Alleluia|Tract)$/.test(p.name);
    const responses = parts.filter(between);
    lessons.forEach((l, i) => before(p => p === responses[i], l));
    after(p => between(p) || p.name === 'Sequence', [...gospel, ...ord.credo]);
    after(called('Introit'), [...ord.kyrie, ...ord.gloria]);
    after(called('Offertory'), [...ord.sanctus, ...ord.agnus]);
    after(called('Communion'), ord.ite);
    return parts;
  }

  const title = key => (TITLES[key] || (english[key] || key).replace(/^[A-Z][a-z]{2} \d+(?: or \d+)?: /, '')).replace(/\bBVM\b/, 'Our Lady');
  // "Rorate... Ps. Caeli enarrant" and "Justus ut palma (Off.)" are GregoBase's own notes to itself
  const incipit = s => s.replace(/\.*\s*Ps\..*$/, '').replace(/\s*\([^)]*\)?\s*$/, '').replace(/\s+cum All?eluia.*$/, '').replace(/\s*\.\.\.\s*$/, '').trim();
  const masses = [];
  for (const key of TEMPORAL) masses.push({ key, title: title(key), parts: mass(key, '') });
  for (const [key, seasons] of Object.entries(SANCTORAL)) for (const s of seasons.split(',')) masses.push({ key: key + s, title: title(key), parts: mass(key, s) });

  // ---------- the Kyriale: Masses I to XVIII, the Requiem, and the other chants ----------
  const roman = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII', 'XVIII'];
  const list = v => v == null ? [] : isArray(v) ? [...v] : [v];
  const ordinaryParts = vs => vs.map(v => ({ name: v.name, incipit: '', chant: chant(v.id, { mass: 'Kyriale' }) })).filter(p => p.chant);
  const kyriale = [];
  const adLib = get('ordinaryAdLib');
  const take = (l, re) => list(l).filter(v => re.test(v.name));
  kyriale.push({ key: 'asperges', title: 'Asperges & Vidi Aquam', use: 'Before Sunday Mass', parts: ordinaryParts([497, 905, 142, 958].map(id => list(adLib.asperges).find(v => v.id === id))) });
  for (const m of get('massOrdinary')) {
    const n = roman.find(r => new RegExp(`^Kyrie ${r}(?: [A-C])?$`).test(list(m.kyrie)[0].name));
    const requiem = /defunctis/.test(m.season);
    if (!n && !requiem) continue;    // St Hildegard and the Missa Regia aren't in the Kyriale
    kyriale.push({
      key: requiem ? 'requiem' : 'mass' + n,
      title: requiem ? 'Requiem' : `Mass ${n}${m.name ? ': ' + m.name : ''}`,
      use: requiem ? 'For the dead' : m.season.replace(/ - (\d)\.$/, ' ($1)').replace(/\.$/, '').replace(/(\([^)]*)$/, '$1)').replace(/\((\d)\)\)$/, '($1)'),
      parts: ordinaryParts([].concat(...['kyrie', 'gloria', 'sanctus', 'agnus', 'ite', 'benedicamus'].map(p => list(m[p])))),
    });
  }
  kyriale.push({ key: 'credo', title: 'Credo I\u2013VI', use: 'Sundays and 1st class feasts', parts: ordinaryParts(take(adLib.credo, /^Credo (I|II|III|IV|V|VI)$/)) });
  kyriale.push({ key: 'adlib', title: 'Ad Libitum', use: 'Other chants, for any day', parts: ordinaryParts([].concat(...['kyrie', 'gloria', 'sanctus', 'agnus', 'benedicamus'].map(p => take(adLib[p], /ad lib/)))) });
  for (const m of masses) {
    for (const p of m.parts) p.incipit = incipit(p.incipit).replace(/\.\.\..*$/, '');
    const key = m.key.replace(/(Quad|Pasch)$/, '');
    m.parts = complete(key, m.parts, readings.forMass(key, (proprium[key] || {}).ref), ordinaryFor(m.key, kyriale));
  }
  return { readings: readings.texts, jobs, masses, kyriale, warnings };
}

// ---------- images ----------
async function work(jobs, jgabc, exsurge) {
  const jg = R.loadJgabc(jgabc, exsurge);
  const ctxt = R.makeContext(jg);
  const gloriaPatri = loadGloriaPatri(path.resolve(jgabc));
  const width = (SCREEN.screenWidth - 2 * SCREEN.margin) / ZOOM;
  for (const job of jobs) {
    try {
      let src = job.gabc || fs.readFileSync(path.join(jgabc, 'gabc', job.id + '.gabc'), 'utf8');
      for (let i = 0; i + 1 < job.replace.length; i += 2) {
        const r = job.replace[i];
        src = src.replace(typeof r === 'string' ? r : new RegExp(r.re, r.flags), job.replace[i + 1]);
      }
      const header = jg.getHeader(src);
      let gabc = header.original ? src.slice(header.original.length) : src;
      let note = null;
      if (job.introit) {
        const mode = parseInt(header.mode, 10);
        if (gloriaPatri.cue.test(gabc)) {
          if (job.noGloriaPatri) gabc = gabc.replace(gloriaPatri.cueToEnd, '');
          else if (mode) gabc = gloriaPatri.full(gabc, mode);
          else note = 'no mode, so only the Gloria Patri cue';
        } else if (!job.noGloriaPatri) note = 'no Gloria Patri in the source';
      }
      gabc = prep.exsurgeGabc(prep.runGabcReplaces(gabc, header.officePart), job.paschal ? 'Pasch' : '');
      const noDropCap = 'initialStyle' in header ? header.initialStyle === '0' : /-/.test(job.id || '');
      const score = R.layout(jg, ctxt, { header, gabc, noDropCap }, width);
      const pngs = [], lines = [];
      for (const l of R.lineSvgs(ctxt, score)) {
        const img = R.rasterLine(jgabc, l, ZOOM, SCREEN);
        const png = (await R.encode(img, ['png-gray4']))['png-gray4'];
        pngs.push(png); lines.push([png.length, img.height]);
      }
      if (!lines.length) throw new Error('no staff lines');
      fs.writeFileSync(path.join(OUT, job.key + '.bin'), Buffer.concat(pngs));
      process.send({ key: job.key, lines, note });
    } catch (e) { process.send({ key: job.key, error: String(e && e.message || e) }); }
  }
  process.disconnect();
}

async function main() {
  const o = {};
  for (let i = 2; i < process.argv.length; i += 2) o[process.argv[i].replace(/^--/, '')] = process.argv[i + 1];
  if (!o.jgabc || !o.exsurge) throw new Error('Give --jgabc and --exsurge, the paths to their checkouts');
  const { jobs, masses, kyriale, readings, warnings } = plan(o.jgabc, o.exsurge);
  if (o.plan) { console.log(JSON.stringify({ masses, kyriale, warnings, jobs: jobs.size }, null, 1)); return; }
  let todo = [...jobs.values()];
  if (o.only) {
    const keys = new Set(o.only.split(','));
    const wanted = new Set([].concat(...[...masses, ...kyriale].filter(m => keys.has(m.key)).map(m => m.parts.map(p => p.chant))));
    todo = todo.filter(j => wanted.has(j.key));
  } else fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });
  const n = Math.max(1, Math.min(todo.length, Math.floor(os.cpus().length * 0.7)));
  const chants = {}, errors = [];
  await Promise.all(Array.from({ length: n }, (_, w) => new Promise((done, fail) => {
    const p = fork(__filename, [], { env: Object.assign({}, process.env, { CHANT_WORKER: '1' }) });
    p.send({ jobs: todo.filter((_, i) => i % n === w), jgabc: o.jgabc, exsurge: o.exsurge });
    p.on('message', m => { if (m.error) errors.push(`${m.key}: ${m.error}`); else { chants[m.key] = m.lines; if (m.note) warnings.push(`${m.key}: ${m.note}`); } });
    p.on('exit', code => code ? fail(new Error('worker exit ' + code)) : done());
  })));
  const has = m => Object.assign({}, m, { parts: m.parts.filter(p => p.reading || chants[p.chant]) });
  const sorted = Object.fromEntries(Object.keys(chants).sort().map(k => [k, chants[k]]));
  fs.writeFileSync(path.join(OUT, 'catalog.json'), JSON.stringify({ masses: masses.map(has).filter(m => m.parts.length), kyriale: kyriale.map(has).filter(m => m.parts.length), chants: sorted }));
  fs.writeFileSync(path.join(OUT, 'readings.json'), JSON.stringify(readings));
  const bytes = Object.values(chants).flat().reduce((a, l) => a + l[0], 0);
  console.log(`${masses.length} Masses, ${kyriale.length} Kyriale entries, ${Object.keys(chants).length} chants, ${Object.values(chants).flat().length} lines, ${(bytes / 1e6).toFixed(1)} MB`);
  for (const w of warnings) console.log('note:', w);
  for (const e of errors) console.log('FAILED', e);
  if (errors.length) process.exitCode = 1;
}

if (process.env.CHANT_WORKER) process.once('message', m => work(m.jobs, m.jgabc, m.exsurge));
else main().catch(e => { console.error(e); process.exit(1); });
