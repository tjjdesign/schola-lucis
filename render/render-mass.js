#!/usr/bin/env node
// Renders the chants of one Mass from jgabc to one PNG per staff line, sized for the
// Light Phone III screen, and measures what all the chant would weigh as images.
//
// It runs jgabc's own engraver, Exsurge, in Node with jgabc's own fonts, so no browser is needed.
//
//   node render-mass.js --jgabc ../../jgabc --exsurge ../../exsurge --mass Adv1 --out ../out
//   node render-mass.js --jgabc ../../jgabc --exsurge ../../exsurge --measure all --scales 2.77 --out ../out
//
// See README.md for every option.

'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const opentype = require('opentype.js');
const { Resvg } = require('@resvg/resvg-js');
const sharp = require('sharp');
const prep = require('./gabc-prep');

// ---------- options ----------
function parseArgs(argv) {
  const o = {
    jgabc: null, exsurge: null, mass: 'Adv1', out: 'out', season: null,
    screenWidth: 1080, screenHeight: 1240, margin: 40,
    chantHeight: 1100,          // screen height left for chant above the SDK's back bar (a guess until tested)
    lines: '3,4,5',             // staff lines per screen to aim for, one size each
    scales: null,               // or fixed zooms, e.g. 2.6,3.3,4.4 (overrides --lines)
    split: 'both',              // no, yes or both
    measure: null,              // all (every file in gabc/) or proprium (chants that some Mass uses)
    every: 1,                   // measure every nth chant only
    screens: true,
  };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    const key = a.replace(/^--/, '').replace(/-([a-z])/g, (m, c) => c.toUpperCase());
    if (a === '--no-screens') { o.screens = false; continue; }
    if (!(key in o)) throw new Error('Unknown option ' + a);
    o[key] = argv[++i];
  }
  for (const k of ['screenWidth', 'screenHeight', 'margin', 'chantHeight', 'every']) o[k] = Number(o[k]);
  if (!o.jgabc) throw new Error('Give the path to a jgabc checkout with --jgabc');
  if (!o.exsurge) throw new Error('Give the path to an exsurge checkout with --exsurge (for its symbol font)');
  return o;
}

// ---------- jgabc in a sandbox ----------
let EXSURGE_DIR = null, JGABC_DIR = null;
function loadJgabc(dir, exsurgeDir) {
  EXSURGE_DIR = exsurgeDir; JGABC_DIR = dir;
  const ctx = vm.createContext({ console, localStorage: {}, navigator: { userAgent: '' } });
  ctx.window = ctx;
  for (const f of ['exsurge.min.js', 'util.js', 'propersdata.js']) {
    vm.runInContext(fs.readFileSync(path.join(dir, f), 'utf8'), ctx, { filename: f });
  }
  return {
    dir, exsurgeDir,
    exsurge: ctx.exsurge,
    getHeader: ctx.getHeader,
    proprium: vm.runInContext('proprium', ctx),
    sundayKeys: vm.runInContext('sundayKeys', ctx),
  };
}

const FONT_FILES = {
  Regular: 'fonts/CrimsonText-Regular.ttf',
  Italic: 'fonts/CrimsonText-Italic.ttf',
  Bold: 'fonts/CrimsonText-Bold.ttf',
  BoldItalic: 'fonts/CrimsonText-BoldItalic.ttf',
};
// The V/. and R/. symbols, asterisks and crosses are drawn with Exsurge's own font, Exsurge Characters
// (SIL Open Font License), from the exsurge repo, not with jgabc's versiculum.ttf, which has no license.
const SYMBOL_FONT = 'assets/fonts/ExsurgeChar.otf';

// the same settings as makeExsurgeChantContext() in jgabc's util.js, but measuring text with
// opentype.js instead of a browser canvas
function makeContext(jg) {
  const { exsurge } = jg;
  const fonts = {};
  for (const [k, f] of Object.entries(FONT_FILES)) fonts[k] = opentype.loadSync(path.join(jg.dir, f));
  fonts["'Exsurge Characters'"] = fonts['Exsurge Characters'] = opentype.loadSync(path.join(jg.exsurgeDir, SYMBOL_FONT));
  const ctxt = new exsurge.ChantContext(exsurge.TextMeasuringStrategy.OpenTypeJS);
  ctxt.condenseLineAmount = 1;
  ctxt.lineBreaking = 'optimal';
  ctxt.setGlyphScaling(1 / 16);
  ctxt.setFont("'Crimson Text', serif", 19.2 / 0.9, {}, fonts);
  ctxt.textColor = '#000';
  ctxt.staffLineColor = ctxt.neumeLineColor = ctxt.dividerLineColor = '#000';
  ctxt.negativeFillColor = '#fff';
  // jgabc sets spaceBetweenSystems to 0; left at Exsurge's default here, because createSvgForEachLine
  // adds that space to each line's offset and the lines drift up out of their images without it
  ctxt.textStyles.dropCap.size = 64;
  ctxt.textStyles.annotation.size = 12.8;
  ctxt.minLyricWordSpacing *= 0.7;
  ctxt.accidentalSpaceMultiplier = 1.5;
  ctxt.specialCharProperties['font-family'] = "'Exsurge Characters'";
  ctxt.specialCharProperties['font-variant'] = 'normal';
  ctxt.specialCharProperties['font-weight'] = '400';
  // the font keeps its versicle and response signs at lowercase v and r (jgabc's util.js does the same)
  const specialCharText = ctxt.specialCharText;
  ctxt.specialCharText = c => (specialCharText(c) || c).toLowerCase();
  // the screen shows black and white only, so red rubrics become mid-gray
  ctxt.setRubricColor('#808080');
  return ctxt;
}

// ---------- one chant ----------
const MASS_PARTS = [
  ['in', 'Introit'], ['gr', 'Gradual'], ['al', 'Alleluia'], ['tr', 'Tract'],
  ['seq', 'Sequence'], ['of', 'Offertory'], ['co', 'Communion'],
];

function chantFile(jg, id) {
  const file = path.join(jg.dir, 'gabc', id + '.gabc');
  return fs.existsSync(file) ? file : null;
}

function prepChant(jg, id, season) {
  const file = chantFile(jg, id);
  if (!file) return null;
  let gabc = fs.readFileSync(file, 'utf8');
  const header = jg.getHeader(gabc);
  if (header.original) gabc = gabc.slice(header.original.length);
  gabc = prep.runGabcReplaces(gabc, header.officePart);
  gabc = prep.exsurgeGabc(gabc, season);
  const noDropCap = ('initialStyle' in header) ? header.initialStyle === '0' : /-/.test(String(id));
  return { id: String(id), header, gabc, noDropCap };
}

function layout(jg, ctxt, chant, width, gabc) {
  const { exsurge } = jg;
  const mappings = exsurge.Gabc.createMappingsFromSource(ctxt, gabc || chant.gabc);
  const score = new exsurge.ChantScore(ctxt, mappings, !chant.noDropCap);
  const ann = !chant.noDropCap && prep.annotationFor(chant.header);
  if (ann) score.annotation = new exsurge.Annotations(ctxt, ...ann);
  score.performLayout(ctxt);
  score.layoutChantLines(ctxt, width);
  return score;
}

// Split: every line that holds two words or more is cut in two at the word that starts nearest its
// middle. Forced, unjustified line breaks go at the cut and at each line's own start, so each line of
// the plain layout becomes exactly two shorter lines, at the same note size, the first ending on a word.
function splitLayout(jg, ctxt, chant, width) {
  const { LyricType } = jg.exsurge;
  const first = layout(jg, ctxt, chant, width);
  const cuts = new Map();   // source index -> text to insert
  const lyricAt = i => { const n = first.notations[i]; return n && n.lyrics && n.lyrics[0]; };
  first.lines.forEach((line, li) => {
    const begin = line.notationsStartIndex, end = begin + line.numNotationsOnLine;
    if (li > 0) {
      // keep this line's own start, so the halves don't flow into each other
      for (let i = begin; i < end; i++) {
        const lyr = lyricAt(i);
        if (lyr && lyr.sourceIndex != null) {
          const wordStart = lyr.lyricType === LyricType.SingleSyllable || lyr.lyricType === LyricType.BeginningSyllable;
          cuts.set(lyr.sourceIndex, wordStart ? '(Z) ' : '(Z)');
          break;
        }
      }
    }
    const starts = [];
    for (let i = begin + 1; i < end; i++) {
      const lyr = lyricAt(i);
      if (lyr && lyr.sourceIndex != null &&
        (lyr.lyricType === LyricType.SingleSyllable || lyr.lyricType === LyricType.BeginningSyllable)) {
        starts.push({ x: first.notations[i].bounds.x, idx: lyr.sourceIndex });
      }
    }
    if (starts.length < 1) return;
    const mid = width / 2;
    starts.sort((a, b) => Math.abs(a.x - mid) - Math.abs(b.x - mid));
    if (starts[0].x > width * 0.2 && starts[0].x < width * 0.8) cuts.set(starts[0].idx, '(Z) ');
  });
  let gabc = chant.gabc;
  for (const idx of [...cuts.keys()].sort((a, b) => b - a)) gabc = gabc.slice(0, idx) + cuts.get(idx) + gabc.slice(idx);
  return layout(jg, ctxt, chant, width, gabc);
}

// resvg can't read the character table of Exsurge Characters, and would draw its signs in Crimson Text at
// the wrong width. So the versicle and response signs become outlines, and the text around them is placed
// span by span with the same measurements the layout used.
let SYMBOLS = null;
const TEXT_FONTS = {};
const unescapeXml = t => t.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
function outlineSymbols(ctxt, svg, jgDir) {
  if (!SYMBOLS) {
    SYMBOLS = opentype.loadSync(path.join(EXSURGE_DIR, SYMBOL_FONT));
    for (const [k, f] of Object.entries(FONT_FILES)) TEXT_FONTS[k] = opentype.loadSync(path.join(jgDir, f));
  }
  const size = Number(ctxt.textStyles.lyric.size);
  return svg.replace(/<text\b[^>]*>(?:(?!<\/text>)[\s\S])*<\/text>/g, text => {
    if (!/font-family: 'Exsurge Characters'/.test(text)) return text;
    const open = /^<text\b[^>]*>/.exec(text)[0];
    if (!/class="(directive )?lyric"/.test(open) || !/text-anchor="start"/.test(open)) throw new Error('a sign outside the lyrics: ' + open);
    let x = Number(/ x="([-\d.]+)"/.exec(open)[1]);
    const y = Number(/ y="([-\d.]+)"/.exec(open)[1]);
    return text.replace(open, '').replace('</text>', '').replace(/<tspan\b([^>]*)>([^<]*)<\/tspan>/g, (span, attrs, content) => {
      const at = x, t = unescapeXml(content);
      if (/Exsurge Characters/.test(attrs)) {
        x += SYMBOLS.getAdvanceWidth(t, size);
        return `<path fill="${/fill: (#\w+)/.exec(attrs)[1]}" d="${SYMBOLS.getPath(t, at, y, size).toPathData(3)}"/>`;
      }
      const face = (/weight: bold/.test(attrs) ? 'Bold' : '') + (/style: italic/.test(attrs) ? 'Italic' : '') || 'Regular';
      x += TEXT_FONTS[face].getAdvanceWidth(t, size);
      return open.replace(/ x="[-\d.]+"/, ` x="${at}" xml:space="preserve"`) + span + '</text>';
    });
  });
}

// one SVG string per staff line, with its height in layout units
function lineSvgs(ctxt, score) {
  const all = score.createSvgForEachLine(ctxt);
  return all.split(/(?=<svg )/).filter(s => s.trim()).map(s => {
    const m = s.match(/^<svg[^>]*?\bheight="([0-9.]+)"/);
    return { svg: outlineSymbols(ctxt, s, JGABC_DIR), height: Number(m[1]) };
  });
}

// ---------- images ----------
let FONT_PATHS = null;
function rasterLine(jgDir, line, scale, o) {
  if (!FONT_PATHS) FONT_PATHS = Object.values(FONT_FILES).map(f => path.join(jgDir, f)).concat(path.join(EXSURGE_DIR, SYMBOL_FONT));
  const h = Math.ceil(line.height * scale);
  // Drawn with room to spare all round, since words over the staff reach past the layout's box; then cut
  // back to that box, or to the ink where the ink goes further.
  const SPARE = 60;
  const H = h + 2 * SPARE;
  const outer = line.svg.replace(/^<svg([^>]*?)\bwidth="[0-9.]+"([^>]*?)\bheight="[0-9.]+"([^>]*?)\bviewBox="[^"]*"/,
    `<svg$1width="${o.screenWidth}"$2height="${H}"$3viewBox="${-o.margin / scale} ${-SPARE / scale} ${o.screenWidth / scale} ${H / scale}"`);
  if (outer === line.svg) throw new Error('unexpected SVG: ' + line.svg.slice(0, 200));
  const r = new Resvg(outer, {
    background: '#ffffff',
    font: { fontFiles: FONT_PATHS, loadSystemFonts: false, defaultFontFamily: 'Crimson Text' },
  });
  const img = r.render();
  const px = img.pixels, stride = img.width * 4;
  const inked = y => { for (let i = y * stride; i < (y + 1) * stride; i += 4) if (px[i] < 200) return true; return false; };
  let top = 0, bottom = img.height;
  while (top < SPARE + 6 && !inked(top)) top++;
  while (bottom > SPARE + h && !inked(bottom - 1)) bottom--;
  top = Math.max(0, top - 6);
  if (bottom > SPARE + h) bottom = Math.min(img.height, bottom + 6);
  return { rgba: px.subarray(top * stride, bottom * stride), width: img.width, height: bottom - top };
}

// the formats compared for size; the first is the one written to disk
const FORMATS = {
  // 16 greys, lossless
  'webp-gray4': (s) => s.webp({ lossless: true, effort: 6 }),
  'png-gray4': (s) => s.png({ palette: true, colours: 16, compressionLevel: 9, effort: 10 }),
  'png-gray8': (s) => s.png({ compressionLevel: 9, effort: 10 }),
  'webp-lossless': (s) => s.webp({ lossless: true, effort: 6 }),
};

async function encode(img, formats) {
  const out = {};
  for (const f of formats) {
    let base = sharp(Buffer.from(img.rgba), { raw: { width: img.width, height: img.height, channels: 4 } })
      .removeAlpha().greyscale().toColourspace('b-w');
    if (f === 'webp-gray4') {
      const { data, info } = await base.raw().toBuffer({ resolveWithObject: true });
      base = sharp(data.map((v) => Math.round(v / 17) * 17), { raw: info });
    }
    out[f] = await FORMATS[f](base).toBuffer();
  }
  return out;
}

// a phone-sized screen, pages filled with whole lines, in the dark or light theme
async function makeScreens(pages, o, theme) {
  const bars = 1240 - o.chantHeight;
  const bufs = [];
  for (const page of pages) {
    let y = 0;
    const layers = [];
    for (const item of page) {
      if (item.title) {
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${o.screenWidth}" height="${item.height}">
          <text x="${o.margin}" y="${item.height - 18}" font-family="Crimson Text" font-size="40" fill="#555">${item.title}</text></svg>`;
        layers.push({ input: Buffer.from(svg), top: y, left: 0 });
      } else {
        layers.push({ input: item.png, top: y, left: 0 });
      }
      y += item.height;
    }
    const barSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${o.screenWidth}" height="${bars}">
      <line x1="0" y1="1" x2="${o.screenWidth}" y2="1" stroke="#999" stroke-width="2"/>
      <text x="${o.screenWidth / 2}" y="${bars / 2 + 14}" text-anchor="middle" font-family="sans-serif" font-size="36" fill="#999">space for the SDK back bar</text></svg>`;
    layers.push({ input: Buffer.from(barSvg), top: o.chantHeight, left: 0 });
    let img = sharp({ create: { width: o.screenWidth, height: o.screenHeight, channels: 3, background: '#ffffff' } })
      .composite(layers);
    let buf = await img.png().toBuffer();
    if (theme === 'dark') buf = await sharp(buf).flatten({ background: '#ffffff' }).negate({ alpha: false }).png().toBuffer();
    bufs.push(buf);
  }
  return bufs;
}

function paginate(items, chantHeight) {
  const pages = [];
  let page = [], y = 0;
  for (const item of items) {
    const keepWithNext = !!item.title;
    if (y + item.height > chantHeight && page.length) {
      // don't leave a title alone at the foot of a screen
      if (page.length && page[page.length - 1].title) {
        const t = page.pop();
        pages.push(page); page = [t]; y = t.height;
      } else { pages.push(page); page = []; y = 0; }
    }
    page.push(item); y += item.height;
    if (keepWithNext) continue;
  }
  if (page.length) pages.push(page);
  return pages;
}

// ---------- the Mass ----------
function massChants(jg, key) {
  const m = jg.proprium[key];
  if (!m) throw new Error('No Mass called ' + key + ' in jgabc propersdata.js');
  const list = [];
  for (const [p, name] of MASS_PARTS) {
    const id = m[p + 'ID'];
    if (id == null || id === '') continue;
    for (const one of String(id).split(/\s*,\s*/)) list.push({ part: p, name, id: one });
  }
  return list;
}

function seasonFor(key) {
  if (/^(Pasc|Asc|Pent[0]?$)/.test(key)) return 'Pasch';
  return key.replace(/\d.*$/, '');
}

const median = a => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
const ppi = (o) => Math.hypot(o.screenWidth, o.screenHeight) / 3.92;  // the Light Phone III is 3.92 in

async function renderMass(jg, ctxt, o) {
  const season = o.season || seasonFor(o.mass);
  const content = o.screenWidth - 2 * o.margin;
  const chants = massChants(jg, o.mass).map(c => Object.assign(c, prepChant(jg, c.id, season)));

  // pick zooms from the median staff line height at zoom 1, so each size fits that many lines
  let scales;
  if (o.scales) scales = String(o.scales).split(',').map(Number).map(s => ({ scale: s, label: 'zoom' + s }));
  else {
    const heights = [];
    for (const c of chants) for (const l of lineSvgs(ctxt, layout(jg, ctxt, c, content))) heights.push(l.height);
    const h1 = median(heights);
    scales = String(o.lines).split(',').map(Number).map(n => ({
      scale: Math.round(o.chantHeight / n / h1 * 100) / 100, label: n + '-lines',
    }));
  }
  const splits = o.split === 'both' ? [false, true] : [o.split === 'yes'];
  const report = { mass: o.mass, season, screen: [o.screenWidth, o.screenHeight], chantHeight: o.chantHeight, variants: [] };

  for (const { scale, label } of scales) {
    for (const split of splits) {
      const name = `${label}${split ? '-split' : ''}`;
      const dir = path.join(o.out, o.mass, name);
      fs.mkdirSync(path.join(dir, 'lines'), { recursive: true });
      const width = content / scale;
      const v = { name, zoom: scale, split, lines: 0, bytes: {}, staffSpaceMm: 0, linesPerScreen: 0, chants: [] };
      const items = [];
      const lineHeights = [];
      for (const c of chants) {
        const score = split ? splitLayout(jg, ctxt, c, width) : layout(jg, ctxt, c, width);
        const lines = lineSvgs(ctxt, score);
        items.push({ title: c.name, height: 70 });
        let n = 0;
        for (const l of lines) {
          const img = rasterLine(jg.dir, l, scale, o);
          const enc = await encode(img, Object.keys(FORMATS));
          for (const [f, b] of Object.entries(enc)) v.bytes[f] = (v.bytes[f] || 0) + b.length;
          n++;
          const file = `${String(MASS_PARTS.findIndex(p => p[0] === c.part) + 1)}-${c.part}-${String(n).padStart(2, '0')}.png`;
          fs.writeFileSync(path.join(dir, 'lines', file), enc['png-gray4']);
          items.push({ png: enc['png-gray4'], height: img.height });
          lineHeights.push(img.height);
        }
        v.chants.push({ part: c.name, id: c.id, name: c.header.name, lines: n });
        v.lines += n;
      }
      v.staffSpaceMm = +(ctxt.staffInterval * scale / ppi(o) * 25.4).toFixed(2);
      v.medianLinePx = median(lineHeights);
      v.linesPerScreen = +(o.chantHeight / v.medianLinePx).toFixed(1);
      if (o.screens) {
        const pages = paginate(items, o.chantHeight);
        v.screens = pages.length;
        for (const theme of ['dark', 'light']) {
          fs.mkdirSync(path.join(dir, 'screens-' + theme), { recursive: true });
          const bufs = await makeScreens(pages, o, theme);
          bufs.forEach((b, i) => fs.writeFileSync(path.join(dir, 'screens-' + theme, `screen-${String(i + 1).padStart(2, '0')}.png`), b));
        }
      }
      report.variants.push(v);
      console.log(`${name}: zoom ${scale}, ${v.lines} lines, ${v.linesPerScreen} lines a screen, staff space ${v.staffSpaceMm} mm,`,
        Object.entries(v.bytes).map(([f, b]) => `${f} ${(b / 1024).toFixed(0)} KB`).join(', '));
    }
  }
  fs.writeFileSync(path.join(o.out, o.mass, 'report.json'), JSON.stringify(report, null, 2));
  return report;
}

// ---------- measuring everything ----------
function proprIds(jg) {
  const ids = new Set();
  for (const m of Object.values(jg.proprium)) {
    for (const [k, v] of Object.entries(m)) {
      if (/ID$/.test(k) && v != null && v !== '') String(v).split(/\s*,\s*/).forEach(x => x && ids.add(x));
    }
  }
  return [...ids];
}

async function measure(jg, ctxt, o) {
  const content = o.screenWidth - 2 * o.margin;
  let ids = o.measure === 'proprium' ? proprIds(jg)
    : fs.readdirSync(path.join(jg.dir, 'gabc')).filter(f => f.endsWith('.gabc')).map(f => f.replace(/\.gabc$/, ''));
  ids = ids.filter(id => chantFile(jg, id)).sort();
  const sample = ids.filter((id, i) => i % o.every === 0);
  const scales = String(o.scales).split(',').map(Number);
  const splits = o.split === 'both' ? [false, true] : [o.split === 'yes'];
  const result = { set: o.measure, chants: ids.length, sampled: sample.length, variants: [] };
  for (const scale of scales) for (const split of splits) {
    const v = { zoom: scale, split, lines: 0, failed: [], bytes: {} };
    const t0 = Date.now();
    for (const id of sample) {
      try {
        const c = prepChant(jg, id, 'Adv');
        const score = split ? splitLayout(jg, ctxt, c, content / scale) : layout(jg, ctxt, c, content / scale);
        for (const l of lineSvgs(ctxt, score)) {
          const enc = await encode(rasterLine(jg.dir, l, scale, o), Object.keys(FORMATS));
          for (const [f, b] of Object.entries(enc)) v.bytes[f] = (v.bytes[f] || 0) + b.length;
          v.lines++;
        }
      } catch (e) { v.failed.push(id); }
    }
    const k = ids.length / sample.length;
    v.estimate = {
      lines: Math.round(v.lines * k),
      megabytes: Object.fromEntries(Object.entries(v.bytes).map(([f, b]) => [f, +(b * k / 1e6).toFixed(1)])),
    };
    v.seconds = Math.round((Date.now() - t0) / 1000);
    result.variants.push(v);
    console.log(`zoom ${scale}${split ? ' split' : ''}: ${v.estimate.lines} lines,`,
      Object.entries(v.estimate.megabytes).map(([f, m]) => `${f} ${m} MB`).join(', '), `(${v.failed.length} failed, ${v.seconds}s)`);
  }
  fs.mkdirSync(o.out, { recursive: true });
  fs.writeFileSync(path.join(o.out, `measure-${o.measure}.json`), JSON.stringify(result, null, 2));
  return result;
}

module.exports = { loadJgabc, makeContext, prepChant, chantFile, layout, lineSvgs, rasterLine, encode };

if (require.main === module) (async () => {
  const o = parseArgs(process.argv);
  const jg = loadJgabc(o.jgabc, o.exsurge);
  const ctxt = makeContext(jg);
  if (o.measure) await measure(jg, ctxt, o);
  else await renderMass(jg, ctxt, o);
})().catch(e => { console.error(e && e.stack || e); process.exit(1); });
