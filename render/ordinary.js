// Which Mass of the Kyriale goes with a day, following the headings in the Gradual (any may be sung on any day),
// and when the Gloria, Credo and Ite are sung by the rubrics of 1960.
'use strict';
const OUR_LADY = /^(Mar25|May31|Jul2$|Aug15|Aug22|Sep8|Sep15|Oct7|Oct11|Dec8)/;
const FIRST_CLASS = /^(Dec25|Jan1$|Epi$|CorpusChristi|SCJ|ChristusRex|Pent1$|Mar19|Jun24|Jun29|Jul1$|Sep29|Nov1$)/;
const SUNDAY = /^(Nat1|Epi[2-6]|Pent\d+|PentEpi\d)$/;

function kyrialeFor(key) {
  if (key === 'Nov2') return 'requiem';
  if (/^(5aw|Dec24)$/.test(key)) return 'massXVIII';
  if (/^(Adv\d|7a|6a|5a|Quad[1-6])$/.test(key)) return 'massXVII';
  if (/^(Pasc|Asc|Pent0|Quad6s)/.test(key) || /Pasch$/.test(key)) return 'massI';
  if (OUR_LADY.test(key)) return 'massIX';
  if (FIRST_CLASS.test(key)) return 'massII';
  if (SUNDAY.test(key)) return 'massXI';
  return 'massIV';
}
const gloria = key => !/^(Adv\d|Dec24|7a|6a|5a|5aw|Quad[1-6]|Quad6f|Nov2)$/.test(key);
const credo = key => !/^(5aw|Quad6[hfs]|Dec24|Pasc6s|Nov2|Jul26|Aug10|Aug16)$/.test(key);
// a procession follows, or it's already among the day's own chants
const ite = key => !/^(Quad6[hs]|CorpusChristi|Nov2)$/.test(key);

/** The ordinary's chants for a day by name. */
module.exports = function ordinaryFor(key, kyriale) {
  const parts = kyriale.find(k => k.key === kyrialeFor(key)).parts;
  const first = (re, group) => parts.filter(p => re.test(p.name)).slice(0, 1).map(p => ({ name: p.name.replace(/ \(in Miss\. def\.\)| \(within.*\)/, ''), incipit: '', chant: p.chant, group }));
  return {
    kyrie: first(/^Kyrie/, 'kyrie'),
    gloria: gloria(key) ? first(/^Gloria/, 'gloria') : [],
    credo: credo(key) ? kyriale.find(k => k.key === 'credo').parts.slice(0, 1).map(p => ({ ...p, group: 'credo' })) : [],
    sanctus: first(/^Sanctus/, 'sanctus'),
    agnus: key === 'Quad6s' ? [] : first(/^Agnus/, 'agnus'),
    ite: ite(key) ? first(/^Pasc0/.test(key) ? /within octave/ : /^Ite/, 'ite') : [],
  };
};
