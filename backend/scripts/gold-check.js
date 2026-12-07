// Validates hand-edited gold files.
//   npm run gold:check                     every file in eval/gold
//   npm run gold:check -- A7UIR 51041      by form name (or give a path)
//   flags: --gold-dir <dir>   --require-reviewed (an unreviewed seeded file is then an error, not a warning)
// Exit code 1 if any file has an error. Compact files get the strict check (eval/GOLD_CONVENTIONS.md); a full Form.io definition
// is checked with the pipeline's own validator.
const fs = require('fs');
const path = require('path');
const { checkCompact, isCompact } = require('./goldFormat');
const { validate } = require('../helpers/formioSubset');

const args = process.argv.slice(2);
const goldDirIdx = args.indexOf('--gold-dir');
const goldDir = path.resolve(goldDirIdx > -1 ? args[goldDirIdx + 1] : path.join(__dirname, '..', 'eval', 'gold'));
const requireReviewed = args.includes('--require-reviewed');
const given = args.filter((a, i) => !a.startsWith('--') && i !== goldDirIdx + 1);
const files = given.length
  ? given.map((a) => (fs.existsSync(a) ? path.resolve(a) : path.join(goldDir, `${a.replace(/\.json$/, '')}.json`)))
  : (fs.existsSync(goldDir) ? fs.readdirSync(goldDir).filter((f) => f.endsWith('.json')).sort().map((f) => path.join(goldDir, f)) : []);

if (!files.length) { console.log(`No gold files found in ${goldDir}.`); process.exit(2); }
let failed = 0;
files.forEach((file) => {
  const name = path.basename(file).replace(/\.json$/, '');
  let errors = []; let warnings = []; let note = '';
  if (!fs.existsSync(file)) errors = [`${file} does not exist.`];
  else {
    let g;
    try { g = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { errors = [`Not valid JSON: ${e.message}`]; }
    if (g) {
      if (isCompact(g)) {
        ({ errors, warnings } = checkCompact(g, { fileName: name }));
        note = `${g.fields.filter((f) => f.type !== 'content').length} fields, compact`;
        if (requireReviewed && g.source && g.source.reviewed === false) { errors.push('source.reviewed is false (--require-reviewed).'); warnings = warnings.filter((w) => !w.startsWith('source.reviewed is false')); }
      } else { errors = validate(g); note = 'full Form.io definition (hand-built)'; }
    }
  }
  console.log(`${errors.length ? 'FAIL' : 'ok  '}  ${name}${note ? `  (${note})` : ''}`);
  errors.forEach((e) => console.log(`        error:   ${e}`));
  warnings.forEach((w) => console.log(`        warning: ${w}`));
  if (errors.length) failed += 1;
});
console.log(failed ? `\n${failed} of ${files.length} file(s) failed.` : `\nAll ${files.length} file(s) valid.`);
process.exit(failed ? 1 : 0);
