#!/usr/bin/env node
// Builds everything Schola Lucis shows, for the 1962 Missal: the Propers of the Time and of the
// Saints and the Votive Masses, with their readings, and the Kyriale. Writes, under tool/src/main/assets/chant/:
//   catalog.json   the Masses, the Kyriale, and each chant's staff lines as [bytes, pixel height]
//   readings.json  the text of the readings
//   <chant>.bin    a chant's staff lines, as WebP images one after another
//
//   node build-chants.js --jgabc ../../jgabc --exsurge ../../exsurge [--only Adv1,Mar19Quad] [--keep 1]
// --keep draws only the chants that aren't there already, for a change to the Masses alone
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
const { ADDED, SECTIONS, SUNDAY, seasonsOf } = require('./masses');

const ZOOM = 2.77;          // about four staff lines a screen
const SCREEN = { screenWidth: 1080, margin: 40 };
const OUT = path.join(__dirname, '../tool/src/main/assets/chant');

const TITLES = {
  Nat1: 'Sunday within the Octave of Christmas', votiveESP: 'For electing a Pope',
  Nat2: 'The Most Holy Name of Jesus', Epi: 'The Epiphany', Epi1: 'The Holy Family', Jan1: 'Octave Day of Christmas',
  Dec24: 'Vigil of Christmas', Dec25_1: 'Christmas: Midnight Mass', Dec25_2: 'Christmas: Mass at Dawn', Dec25_3: 'Christmas: Mass of the Day',
  Pasc1: 'Low Sunday', Pasc6: 'Sunday after the Ascension', Pasc6s: 'Vigil of Pentecost', Asc: 'The Ascension', Pasc5w: 'Vigil of the Ascension', Pent0: 'Pentecost',
  Pent2: '2nd Sunday after Pentecost', Pent3: '3rd Sunday after Pentecost', SCJ: 'The Sacred Heart of Jesus', ChristusRex: 'Christ the King',
  PentEpi3: '3rd Sunday left over after Epiphany', PentEpi4: '4th Sunday left over after Epiphany',
  PentEpi5: '5th Sunday left over after Epiphany', PentEpi6: '6th Sunday left over after Epiphany',
  Aug22: 'The Immaculate Heart of Our Lady', Nov1: 'All Saints', Nov2: 'All Souls', Quad6h: 'Holy Thursday',
  NatOct: 'Within the Octave of Christmas', Epi1s: 'Weekdays after the Holy Family', Pent1w: 'Weekdays after Trinity Sunday',
  Quad5f_sd: 'Our Lady of Sorrows', litaniis: 'Rogation Days', Apr30: 'St Catherine of Siena', Aug2: 'St Alphonsus Mary de Liguori',
  Feb11: 'Our Lady of Lourdes', Jun17: 'St Gregory Barbarigo', Jul24c: 'St Christina', Sep16: 'Ss Cornelius and Cyprian',
  Jun2: 'Ss Marcellinus, Peter, and Erasmus', Jun15: 'Ss Vitus, Modestus, and Crescentia', May3: 'The Finding of the Holy Cross', Dec18: 'The Expectation of Our Lady',
  ...Object.fromEntries(['SMadvent', 'SMchristmas', 'SMlent', 'SMeaster', 'SMpentecost'].map(k => [k, 'Our Lady on Saturday'])),
  nuptialis: 'Wedding Mass', defunctorum: 'Mass for the Dead', dedicatio: 'Dedication of a Church',
  Feb22: 'Chair of St Peter', May1: 'St Joseph the Worker', Nov9: 'Dedication of the Archbasilica of Our Saviour',
};
const PART_NAMES = {
  introitus: 'Introit', graduale: 'Gradual', alleluia: 'Alleluia', tractus: 'Tract', sequentia: 'Sequence',
  offertorium: 'Offertory', communio: 'Communion', hymnus: 'Hymn',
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
  const own = proprium[key] || {}, seasonal = proprium[key + season];
  const ref = own.ref || key;
  // A day with chants of its own on top of a common's keeps them; jgabc's page drops them for the common's
  const hasChants = o => Object.keys(o).some(k => /ID$/.test(k));
  if (season && seasonal && hasChants(seasonal)) {
    // what comes between the readings is the season's own
    const common = clone(proprium[seasonal.ref] || {});
    for (const k of ['alID', 'trID', 'seqID']) delete common[k];
    return Object.assign(common, seasonal);
  }
  if (!season && own.ref && hasChants(own)) return Object.assign({}, proprium[own.ref], own);
  let sel = seasonal ? proprium[seasonal.ref] : proprium[ref + season];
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
  for (const [key, a] of Object.entries(ADDED)) proprium[key] = { ref: a.ref };
  // jgabc has these without their Alleluias for Eastertide
  proprium.Jun4Pasch = Object.assign({}, proprium.Jun4, { grID: 1170, alID: 569 });
  proprium.Jun5Pasch = Object.assign({}, proprium.Jun5, { grID: 528, alID: 314 });
  proprium.May18Pasch = { ref: 'mass_one_martyr' };
  // St Barnabas falls before Pentecost once a century or so. The Gradual isn't sung then; its first Alleluia isn't known here
  proprium.Jun11Pasch = Object.assign({}, proprium.Jun11, { grID: '' });
  proprium.NatOct = proprium.Dec25_3;     // the days in the octave repeat the Mass of the Day
  proprium.Pasc5w = proprium.Pasc5;       // the vigil repeats Sunday's chants
  const english = {};
  for (const k of [...get('sundayKeys'), ...get('saintKeys'), ...get('ultimaeDominicaePostPentecosten'), ...get('otherKeys')]) if (k.key) english[k.key] = k.en.trim();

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
    const paschal = season === 'Pasch' || /^(Pasc|Asc|Pent0|SMeaster)/.test(key);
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
        parts.push({ name: (slot === 'gr' && PART_NAMES[partOf(h)]) || name, incipit: h.name || '', chant: k, slot });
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
    const between = p => /^(gr|al|tr)$/.test(p.slot);
    const responses = parts.filter(between);
    if (responses.length < lessons.length) throw new Error(`${key}: ${lessons.length} lessons but ${responses.length} chants between`);
    lessons.forEach((l, i) => before(p => p === responses[i], l));
    after(p => between(p) || p.name === 'Sequence', [...gospel, ...ord.credo]);
    after(called('Introit'), [...ord.kyrie, ...ord.gloria]);
    after(called('Offertory'), [...ord.sanctus, ...ord.agnus]);
    after(called('Communion'), ord.ite);
    return parts;
  }

  const capital = s => s.charAt(0).toUpperCase() + s.slice(1);
  const title = key => (TITLES[key] || (ADDED[key] || {}).title || capital((english[key] || key).trim().replace(/^(Votive )?Mass (of|for) (the )?/, '')).replace(/^[A-Z][a-z]{2} \d+(?: or \d+)?: /, '')).replace(/(the Blessed Virgin Mary|\bBVM\b)/, 'Our Lady').replace(/^Sts\b/, 'Ss');
  // "Rorate... Ps. Caeli enarrant" and "Justus ut palma (Off.)" are GregoBase's own notes to itself
  const incipit = s => s.replace(/\.*\s*Ps\..*$/, '').replace(/\s*\([^)]*\)?\s*$/, '').replace(/\s+(cum|sine) All?eluia.*$/, '').replace(/ +:/, ':').replace('Ego autem in', 'Ego autem in Domino').replace('nes Cordis', 'nes cordis').replace(/\s*\.\.\.\s*$/, '').trim();
  const masses = [];
  const done = new Set();
  SECTIONS.forEach((section, i) => section.groups.forEach(g => g.entries.forEach(({ key }) => {
    if (done.has(key)) return;
    done.add(key);
    const seasons = key === 'Aug22' || i === 2 && !/^SM/.test(key) ? ['', 'Quad', 'Pasch'] : i === 1 ? seasonsOf(key) : key === 'litaniis' ? ['Pasch'] : /^SM(christmas|lent)$/.test(key) ? ['', 'Quad'] : [''];
    let plain = null;
    for (const season of seasons) {
      const parts = mass(key, season), as = JSON.stringify(parts);
      if (key === 'Quad5f_sd') parts.splice(parts.findIndex(p => p.slot === 'al'), 1);
      for (const n of ['in', 'of', 'co']) if (!/^Quad6[fs]$/.test(key) && !parts.some(p => p.slot === n)) warnings.push(`${key}${season}: no ${n}`);
      const has = n => parts.some(p => p.name === n);
      if (season === 'Quad' && has('Alleluia')) warnings.push(`${key} in Lent has an Alleluia`);
      if (season === 'Pasch' && has('Gradual') && key !== 'defunctorum') warnings.push(`${key} at Easter has a Gradual`);
      if (season && as === plain) continue;     // the app falls back on the plain one
      if (!season) plain = as;
      masses.push({ key: key + season, base: key, season, title: title(key), parts, ...(SUNDAY.test(key) ? { sunday: true } : {}) });
    }
  })));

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
    const own = proprium[m.key] || {}, plain = proprium[m.base] || {};
    const common = m.season === 'Pasch' ? own.ref || plain.ref : null;
    let read = null;
    try { read = readings.forMass(m.base, plain.ref, common); } catch (e) { warnings.push(`${m.key}: ${e.message}`); }
    if (!read) warnings.push(`${m.key}: no readings`);
    m.parts = complete(m.base, m.parts, read || { lessons: [], gospel: [] }, ordinaryFor(m.key, kyriale));
    for (const p of m.parts) delete p.slot;
    delete m.base; delete m.season;
  }
  const index = SECTIONS.map(s => ({ title: s.title, groups: s.groups.map(g => ({ title: g.title, entries: g.entries.map(e => ({ ...e, title: title(e.key) })) })) }));
  return { index, readings: readings.texts, jobs, masses, kyriale, warnings };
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
      const images = [], lines = [];
      for (const l of R.lineSvgs(ctxt, score)) {
        const img = R.rasterLine(jgabc, l, ZOOM, SCREEN);
        const image = (await R.encode(img, ['webp-gray4']))['webp-gray4'];
        images.push(image); lines.push([image.length, img.height]);
      }
      if (!lines.length) throw new Error('no staff lines');
      fs.writeFileSync(path.join(OUT, job.key + '.bin'), Buffer.concat(images));
      process.send({ key: job.key, lines, note });
    } catch (e) { process.send({ key: job.key, error: String(e && e.message || e) }); }
  }
  process.disconnect();
}

async function main() {
  const o = {};
  for (let i = 2; i < process.argv.length; i += 2) o[process.argv[i].replace(/^--/, '')] = process.argv[i + 1];
  if (!o.jgabc || !o.exsurge) throw new Error('Give --jgabc and --exsurge, the paths to their checkouts');
  const { jobs, index, masses, kyriale, readings, warnings } = plan(o.jgabc, o.exsurge);
  if (o.plan) { console.log(JSON.stringify({ index, masses, kyriale, warnings, jobs: jobs.size }, null, 1)); return; }
  let todo = [...jobs.values()];
  const chants = {};
  if (o.only) {
    const keys = new Set(o.only.split(','));
    const wanted = new Set([].concat(...[...masses, ...kyriale].filter(m => keys.has(m.key)).map(m => m.parts.map(p => p.chant))));
    todo = todo.filter(j => wanted.has(j.key));
  } else if (o.keep) {
    const drawn = JSON.parse(fs.readFileSync(path.join(OUT, 'catalog.json'), 'utf8')).chants;
    for (const j of todo) if (drawn[j.key]) chants[j.key] = drawn[j.key];
    todo = todo.filter(j => !chants[j.key]);
  } else fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });
  const n = Math.min(todo.length, Math.max(1, Math.floor(os.cpus().length * 0.7)));
  const errors = [];
  await Promise.all(Array.from({ length: n }, (_, w) => new Promise((done, fail) => {
    const p = fork(__filename, [], { env: Object.assign({}, process.env, { CHANT_WORKER: '1' }) });
    p.send({ jobs: todo.filter((_, i) => i % n === w), jgabc: o.jgabc, exsurge: o.exsurge });
    p.on('message', m => { if (m.error) errors.push(`${m.key}: ${m.error}`); else { chants[m.key] = m.lines; if (m.note) warnings.push(`${m.key}: ${m.note}`); } });
    p.on('exit', code => code ? fail(new Error('worker exit ' + code)) : done());
  })));
  const has = m => Object.assign({}, m, { parts: m.parts.filter(p => p.reading || chants[p.chant]) });
  const sorted = Object.fromEntries(Object.keys(chants).sort().map(k => [k, chants[k]]));
  fs.writeFileSync(path.join(OUT, 'catalog.json'), JSON.stringify({ index, masses: masses.map(has).filter(m => m.parts.length), kyriale: kyriale.map(has).filter(m => m.parts.length), chants: sorted }));
  fs.writeFileSync(path.join(OUT, 'readings.json'), JSON.stringify(readings));
  const bytes = Object.values(chants).flat().reduce((a, l) => a + l[0], 0);
  console.log(`${masses.length} Masses, ${kyriale.length} Kyriale entries, ${Object.keys(chants).length} chants, ${Object.values(chants).flat().length} lines, ${(bytes / 1e6).toFixed(1)} MB`);
  for (const w of warnings) console.log('note:', w);
  for (const e of errors) console.log('FAILED', e);
  if (errors.length) process.exitCode = 1;
}

if (process.env.CHANT_WORKER) process.once('message', m => work(m.jobs, m.jgabc, m.exsurge));
else main().catch(e => { console.error(e); process.exit(1); });
