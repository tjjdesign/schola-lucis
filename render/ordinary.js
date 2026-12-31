// Which Mass of the Kyriale goes with a day, following the headings in the Gradual (any may be sung on any day),
// and when the Gloria, Credo and Ite are sung by the rubrics of 1960.
'use strict';
const OUR_LADY = /^(Feb11|Mar25|May24|May31|Jul2$|Jul16|Aug5|Aug15|Aug22|Sep8|Sep12|Sep15|Sep24|Oct7|Oct11|Nov21|Nov27|Dec8|Dec12|Dec18|SM|Quad5f_sd)/;
const FIRST_CLASS = /^(Dec25|NatOct|Jan1$|Epi$|CorpusChristi|SCJ|ChristusRex|Pent1$|Mar19|Jun24|Jun29|Jul1$|Sep29|Nov1$|dedicatio)/;
const SECOND_CLASS = /^(Nat2|Epi1$|Jan13|Feb2(Quad)?$|Feb22|Feb24or25|Jul25|Jul26|Aug6|Aug10|Aug16|Aug24|Sep14|Sep21|Oct18|Oct28|Nov9|Nov30|Dec2[1678]$|Quad6h)/;
const SUNDAY = /^(Nat1|Epi[2-6]|Pent\d+|PentEpi\d)$/;
const LENT_OR_VIGIL = /^(5a[whfs]|Quad\d[mtwhfs]$|Adv3[wfs]|Emb|Dec24$|Jun23|Jun28|Aug9$|Aug14|litaniis)/;
const SAINT = /^(?!Epi|Pent|Emb)[A-Z][a-z]{2}\d/;

function kyrialeFor(key) {
  if (/^litaniis/.test(key)) return 'massXVIII';
  if (/^(Nov2|defunctorum)$/.test(key)) return 'requiem';
  if (/^(Pasc|Asc|Pent0|Quad6s)/.test(key) || /Pasch$/.test(key) || key === 'SMeaster') return 'massI';
  if (SECOND_CLASS.test(key)) return 'massIV';
  if (LENT_OR_VIGIL.test(key)) return 'massXVIII';
  if (/^(Adv\d|7a|6a|5a|Quad[1-6])$/.test(key)) return 'massXVII';
  if (OUR_LADY.test(key)) return 'massIX';
  if (FIRST_CLASS.test(key)) return 'massII';
  if (SUNDAY.test(key)) return 'massXI';
  return SAINT.test(key) || /^(nuptialis|votiveA|votiveSCJ|votiveJCSES)/.test(key) ? 'massXII' : 'massXVI';
}
// violet and black Masses have none; nor do weekdays outside the seasons, or votive Masses but those of the Angels and Our
// Lady on Saturday, a wedding or a dedication, and those with the rank of a feast
const gloria = key => (key === 'Quad6h' || !LENT_OR_VIGIL.test(key)) && !/^(Adv\d|7a|6a|5a|Quad[1-6]|Quad6f|Nov2|defunctorum|Epi1s|Pent1w)$/.test(key) &&
  (!/^votive/.test(key) || /^votive(A|SCJ|JCSES)(Quad|Pasch)?$/.test(key));
const CREDO_SEASONS = /^(Adv\d|Dec25_\d|Nat\w*|Jan1|Epi|Epi[1-6]|[765]a|Quad[1-6]|Pasc0[mtwhfs]?|Pasc[1-6]|Asc|Pent0?\w?|Pent\d+|PentEpi\d|CorpusChristi|SCJ|ChristusRex|dedicatio)(Quad|Pasch)?$/;
// feasts of the 1st class, of Our Lord and Our Lady in the 2nd, and of the Apostles and Evangelists
const CREDO_FEASTS = /^(Jan13|Feb2|Feb22|Feb24or25|Mar19|Mar25|Apr25|May1|May11|May31|Jun11|Jun24|Jun29|Jul1|Jul2|Jul25|Aug6|Aug15|Aug22|Aug24|Sep8|Sep14|Sep15|Sep21|Sep29|Oct7|Oct11|Oct18|Oct28|Nov1|Nov9|Nov30|Dec8|Dec21|Dec26|Dec27|Dec28)(Quad|Pasch)?$/;
const credo = key => (CREDO_SEASONS.test(key) && key !== 'Pent1w') || CREDO_FEASTS.test(key);
// a procession follows, or it's already among the day's own chants
const ite = key => !/^(Quad6[hs]|CorpusChristi|Nov2|defunctorum)$/.test(key);

/** The ordinary's chants for a day by name. A fixed one stays whichever Mass of the Kyriale is chosen. */
module.exports = function ordinaryFor(key, kyriale) {
  const parts = kyriale.find(k => k.key === kyrialeFor(key)).parts;
  const fixed = kyrialeFor(key) === 'requiem';   // the only one there is for the dead
  const first = (re, group) => parts.filter(p => re.test(p.name)).slice(0, 1).map(p => ({ name: p.name.replace(/ \(in Miss\. def\.\)| \(within.*\)/, ''), incipit: '', chant: p.chant, group, ...(fixed ? { fixed } : {}) }));
  return {
    kyrie: first(/^Kyrie/, 'kyrie'),
    gloria: gloria(key) ? first(/^Gloria/, 'gloria') : [],
    credo: credo(key) ? kyriale.find(k => k.key === 'credo').parts.slice(0, 1).map(p => ({ ...p, group: 'credo' })) : [],
    sanctus: first(/^Sanctus/, 'sanctus'),
    agnus: key === 'Quad6s' ? [] : first(/^Agnus/, 'agnus'),
    // Mass XVI has only a Benedicamus, which isn't sung without a procession now
    ite: !ite(key) ? [] : kyrialeFor(key) === 'massXVI' ? [{ ...kyriale.find(k => k.key === 'massXV').parts.find(p => /^Ite/.test(p.name)), group: 'ite' }] :
      /^Pasc0/.test(key) ? first(/within octave/, 'ite').map(p => ({ ...p, fixed: true })) : first(/^Ite/, 'ite'),
  };
};
