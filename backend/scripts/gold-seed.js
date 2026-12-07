// Seeds a hand-editable gold file from a model draft written by `smoke:model --out` (or one run of `--runs N --out`).
//   npm run gold:seed -- path/to/A7UIR.json                  -> eval/gold/A7UIR.json (name taken from the draft's PDF name)
//   npm run gold:seed -- path/to/runs.json --run 2 --name h1700-3
//   flags: --name <form>   --run <n>   --gold-dir <dir>   --force (overwrite an existing gold file)
// The seed is the MODEL's answer, not the truth: the file lists what to check, and `npm run gold:check` refuses it until the
// placeholders are fixed. It never overwrites an existing gold file unless --force, because that file may hold hand corrections.
const fs = require('fs');
const path = require('path');
const { seedFromDraft, formatCompact, checkCompact } = require('./goldFormat');

const args = process.argv.slice(2);
const opt = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : null);
const valueIdx = new Set(['--name', '--run', '--gold-dir'].map((f) => args.indexOf(f) + 1).filter((i) => i > 0));
const draftArg = args.find((a, i) => !a.startsWith('--') && !valueIdx.has(i));
const goldDir = path.resolve(opt('--gold-dir') || path.join(__dirname, '..', 'eval', 'gold'));
const run = opt('--run') === null ? 1 : Number(opt('--run'));

if (!draftArg) { console.log('usage: npm run gold:seed -- <draft.json> [--name <form>] [--run <n>] [--gold-dir <dir>] [--force]'); process.exit(2); }
if (!Number.isInteger(run) || run < 1) { console.log('NOT SEEDED: --run must be a whole number from 1.'); process.exit(2); }
if (!fs.existsSync(draftArg)) { console.log(`NOT SEEDED: ${draftArg} not found.`); process.exit(2); }

let doc;
try { doc = JSON.parse(fs.readFileSync(draftArg, 'utf8')); } catch (e) { console.log(`NOT SEEDED: ${draftArg} is not valid JSON (${e.message}).`); process.exit(2); }
let gold;
try { gold = seedFromDraft(doc, { name: opt('--name') || undefined, run, draftFile: draftArg }); } catch (e) { console.log(`NOT SEEDED: ${e.message}`); process.exit(2); }
if (!/^[A-Za-z0-9._-]+$/.test(gold.name)) { console.log(`NOT SEEDED: "${gold.name}" is not a usable file name; pass --name <form>.`); process.exit(2); }

const out = path.join(goldDir, `${gold.name}.json`);
if (fs.existsSync(out) && !args.includes('--force')) {
  console.log(`NOT SEEDED: ${out} already exists and may hold hand corrections. Use --force to overwrite it, or --name to write a different file.`);
  process.exit(2);
}
fs.mkdirSync(goldDir, { recursive: true });
fs.writeFileSync(out, formatCompact(gold));
const { errors } = checkCompact(gold, { fileName: gold.name });
const inputs = gold.fields.filter((f) => f.type !== 'content');
console.log(`Seeded ${out}`);
console.log(`  ${inputs.length} fields (${gold.fields.filter((f) => f.type === 'content').length} content blocks) from ${path.basename(draftArg)}${doc.drafts ? `, run ${run}` : ''}; prompt ${gold.source.promptVersion || 'unknown'}`);
console.log(`  ${gold.todo.length} item(s) in "todo" and ${errors.length} problem(s) for gold:check to clear before this counts as gold.`);
console.log('Next: edit the file against the PDF (eval/GOLD_CONVENTIONS.md), delete "todo", set source.reviewed to true, then run:');
console.log(`  npm run gold:check -- ${gold.name}`);
