// The display rewrites that jgabc's propers page runs on a GregoBase GABC file before Exsurge
// lays it out. Ported from jgabc's propers.js (removeNotApplicableFromGabc, runGabcReplaces and
// exsurgeGabc), which is public domain (https://github.com/bbloomf/jgabc).
//
// Not ported yet: the full Gloria Patri for Introits, ad libitum verses, Offertory verses,
// responsory bolding and the Chants Abrégés options. Those come with the full build.

'use strict';

// season: 'Pasch' for Paschaltide, anything else otherwise
function removeNotApplicable(gabc, season) {
  var TP = season == 'Pasch';
  if (gabc.match(/[+†][^)]*\(/) && gabc.match(/<i>\s*T\.\s*P\.\s*<\/i>|<i>.*?extra\s+T\.\s+P\./i)) {
    if ((TP && gabc.match(/<i>\s*T\.\s*P\.\s*<\/i>/i)) || ((!TP && gabc.match(/<i>.*?extra\s+T\.\s+P\./i)))) {
      gabc = gabc.replace(/[+†](\([^)]+\)\s?)?[^+†]+?(([+†]|<\/i>)+[^\w()]*(\(:*\)\s*)*)+\s*/, '$1');
    } else {
      gabc = gabc.replace(/(?:\(\))?[+†](?:\(\))?\s*([^+†]+)(\(::\))[^+†]*[+†][^+†]*\(::\)/, '$1$2');
    }
  }
  if (TP) {
    gabc = gabc.replace(/(?:\(::\)\s+)?<i>\s*T\.\s*P\.\s*<\/i>(?:\(::\))?/, '(:)');
  } else {
    gabc = gabc.replace(/\(::\)\s+<i>\s*T\.\s*P\.\s*<\/i>[\s\S]*?(?=\(::\))/, '')
      .replace(/<i>\s*T\.\s*P\.\s*<\/i>\(::\)[\s\S]*?(?=[^\s(]*\(::\))/, '')
      .replace(/\s+<i>\s*T\.\s*P\.\s*<\/i>[\s\S]*?(?=\(::\))/, ' ');
  }
  return gabc;
}

function runGabcReplaces(gabc, officePart) {
  gabc = gabc.replace(/(<sp>[arvARV]\/<\/sp>)\./g, '$1');
  gabc = gabc.replace(/([^\s()])\(\s*([zZ][-+]?)\)/g, '$1() ($2)');
  var match = gabc.match(/<sp>V\/<\/sp>(?! \d)/g);
  if (match && match.length > 1 && !gabc.match(/<sp>R\/<\/sp>\.?/)) {
    var count = 2;
    gabc = gabc.replace(/<sp>V\/<\/sp>(?! \d)/g, function (m) { return m + ' ' + (count++) + '.'; });
  }
  if (/Sequentia|Hymnus/.exec(officePart || '') && !gabc.match(/\b\d+\. /)) {
    var count2 = 2;
    gabc = gabc.replace(/\(::\)\s+(?=.*\([a-m]\))(?!\d|<sp>|A\([^)]+\)men\.\([^)]+\))/g, function (m) { return m + (count2++) + '. '; });
  }
  return gabc;
}

// the gabc as Exsurge needs it, from propers.js exsurgeGabc()
function exsurgeGabc(gabc, season) {
  gabc = removeNotApplicable(gabc, season);
  return gabc.replace(/<v>\\([VRA])bar<\/v>/g, function (m, barType) { return barType + '/.'; })
    .replace(/<sp>([VRA])\/<\/sp>\.?/g, function (m, barType) { return barType + '/.'; })
    .replace(/(\)\s+)([^()]*V\/\.\s*\d+\.?)(?=[ (])/g, '$1^$2^')
    .replace(/(\s*)((?:<(\w+)>[^()]*?<\/\3>)?(?:<(\w+)>[^()]*?<\/\4>|[^()<>])+)(?=\s+[^\s()]+\([^)])/g, function (match, whitespace, main) {
      return (main.match(/[|^]|^\s*$/) || (main.match(/[aeiouyáéíóúýæǽœë]/i) && !main.match(/<\w+>/))) ? match : (whitespace + '^' + main + '^');
    })
    .replace(/\\emph{([^(}]+)\}/g, '_$1_')
    .replace(/(v[A-Z]__[A-Z])([^_])/g, '$1_3$2')
    .replace(/([^)]\s+)([*†]|<i>i+j\.<\/i>)\(/g, '$1^$2^(')
    .replace(/\^?(<i>[^(|]*? [^(|]*?<\/i>)\^?([^(|]*)/g, '^$1^$2')
    .replace(/\*(\([:;,]+\))\s+(<i>i+j\.<\/i>)\(/g, '{*} $2$1 (')
    .replace(/(\s+)({?<i>i+j\.<\/i>}?)\(/g, '$1^$2^(')
    .replace(/\[([^\]\s-áéíóú]+)\](?=\()/g, '|$1 ')
    .replace(/\[([^\]\s-]+)-?\](?=\()/g, '|$1')
    .replace(/(<b>[^<]+)œ́/g, '$1œ</b>\u0301<b>')
    .replace(/(?:{})?<i>\(([^)]+)\)<\/i>/g, '_{}$1_')
    .replace(/<\/?i>/g, '_')
    .replace(/(\)\s+(?:\([^)]*\))*)(\s*[^(^|]+)(?=\(\))/g, '$1^$2^')
    .replace(/\\hspace{[^}]*}/g, '')
    .replace(/(?:\(Z\)\s*)?<alt>(.*?\\emph.*?)<\/alt>/gi, '^_$1_^() (Z)\n')
    .replace(/\[[ou]ll:[01]?[{}][01]?\]/ig, '')
    .replace(/\s(<nlba>)?\^?\*\^?(?!~[^<(]*<\/nlba>|\^?\s*<b>)(?=\s*[^(])/g, ' $1*()')
    .replace(/(\))\s*\(\)/g, ')');
}

const partAbbrev = {
  tractus: 'Tract.', offertorium: 'Offert.', introitus: 'Intr.', graduale: 'Grad.',
  communio: 'Comm.', sequentia: 'Seq.', hymnus: 'Hymn.', antiphona: 'Ant.',
};
const romanNumeral = ['', 'i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii'];

// the two lines above the drop cap, e.g. "Intr." and "viii"
function annotationFor(header) {
  const part = (header['office-part'] || header.officePart || '').toLowerCase();
  const abbrev = partAbbrev[part];
  const mode = romanNumeral[parseInt(header.mode, 10)] || '';
  if (abbrev && mode) return ['%' + abbrev + '%', '%' + mode + '%'];
  if (abbrev) return ['%' + abbrev + '%'];
  if (mode) return ['%' + mode + '%'];
  return null;
}

module.exports = { removeNotApplicable, runGabcReplaces, exsurgeGabc, annotationFor };
