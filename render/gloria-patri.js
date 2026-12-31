// The full Gloria Patri after an Introit, in the Introit's own tone. GregoBase's files only have
// the cue ("Gloria Patri. E u o u a e."), so this runs jgabc's own functions, lifted out of
// propers.js and psalmtone.js (public domain).
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

// the source of `var name = function(...) {...}` / `function name(...) {...}` / `var name = ...;`
function lift(src, name) {
  const start = src.search(new RegExp(`(?:^|\\n)[ \\t]*(?:(?:var|const|let)\\s+${name}\\s*=|function\\s+${name}\\s*\\()`));
  if (start < 0) return null;
  // grow a line at a time until it parses
  const lines = src.slice(start).replace(/^\n/, '').split('\n');
  for (let n = 1; n <= Math.min(lines.length, 400); n++) {
    const code = lines.slice(0, n).join('\n');
    if (!/[;}]\s*(\/\/.*)?$/.test(code)) continue;
    try { new vm.Script(code); return code.replace(/^\s*(const|let)\s/, 'var '); } catch (e) { /* keep going */ }
  }
  return null;
}

module.exports = function load(jgabcDir) {
  const read = f => fs.readFileSync(path.join(jgabcDir, f), 'utf8');
  const stub = new Proxy(function () {}, { get: (t, k) => k === Symbol.toPrimitive ? () => '' : stub, apply: () => stub });
  const ctx = vm.createContext({ console, URLSearchParams, setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, navigator: { userAgent: '' }, localStorage: {}, location: { search: '', hash: '' } });
  ctx.window = ctx; ctx.$ = ctx.jQuery = stub; ctx.document = stub;
  for (const f of ['jquery.hypher.js', 'patterns/la-hypher.js', 'util.js', 'psalmtone.js']) vm.runInContext(read(f), ctx, { filename: f });
  const sources = [read('propers.js'), read('util.js'), read('psalmtone.js')];
  const have = n => vm.runInContext(`typeof ${n} !== 'undefined'`, ctx);
  const need = n => {
    if (have(n)) return;
    for (const s of sources) { const code = lift(s, n); if (code) { vm.runInContext(code, ctx); return; } }
    throw new Error('jgabc no longer has ' + n);
  };
  need('getFullGloriaPatriGabc'); need('regexGabcGloriaPatri'); need('regexGabcGloriaPatriEtFilio');
  const full = (gabc, mode) => {
    const part = { gabc, mode };
    for (let i = 0; i < 40; i++) {
      try { return ctx.getFullGloriaPatriGabc(part); }
      catch (e) {
        const m = /^(\w+) is not defined/.exec(e.message);
        if (!m) throw e;
        need(m[1]);
      }
    }
    throw new Error('too many missing functions');
  };
  // cue: finds the short Gloria Patri; cueToEnd: the same through its double bar, to take it out
  return { full, cue: ctx.regexGabcGloriaPatri, cueToEnd: ctx.regexGabcGloriaPatriEtFilio };
};
