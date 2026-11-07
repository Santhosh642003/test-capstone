// Eval harness (US-7): runs the ingestion pipeline over eval/pdfs/*.pdf, scores each result against the
// hand-built eval/gold/<same name>.json, prints a Markdown table and writes eval/results/<promptVersion>.md.
//
//   npm run eval:forms                 real model (needs FOUNDRY_API_KEY / FOUNDRY_LLM_MODEL in the environment/.env)
//   npm run eval:forms -- --replay     no network: replays eval/replay/<name>.json (a saved model reply) -- used to
//                                      check the harness itself; scores say nothing about model quality
//   npm run eval:forms -- --only name  one PDF
//
// Commit eval/results/ together with the prompt version it was produced with.
const fs = require('fs');
const path = require('path');
const { scoreForm } = require('./evalMetrics');

const ROOT = path.join(__dirname, '..', 'eval');
const args = process.argv.slice(2);
const replay = args.includes('--replay');
const only = args.includes('--only') ? args[args.indexOf('--only') + 1] : null;

const pct = (v) => (v === null || v === undefined ? 'n/a' : `${(v * 100).toFixed(1)}%`);
const avg = (xs) => { const v = xs.filter((x) => x !== null && x !== undefined); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };

const makeCaller = (name) => {
  if (replay) {
    const file = path.join(ROOT, 'replay', `${name}.json`);
    return async () => ({ content: fs.readFileSync(file, 'utf8'), usage: { prompt_tokens: 0, completion_tokens: 0 } });
  }
  const { FOUNDRY_API_KEY, FOUNDRY_LLM_MODEL } = require('../config');
  const fi = require('../helpers/formIngestion');

  return fi.makeFoundryCaller({ apiKey: FOUNDRY_API_KEY, model: FOUNDRY_LLM_MODEL || 'gpt-4.1' });
};

(async () => {
  const fi = require('../helpers/formIngestion');

  const names = fs.readdirSync(path.join(ROOT, 'pdfs')).filter((f) => f.endsWith('.pdf')).map((f) => f.replace(/\.pdf$/, '')).filter((n) => !only || n === only);
  const rows = [];
  for (const name of names) {
    const goldFile = path.join(ROOT, 'gold', `${name}.json`);
    if (!fs.existsSync(goldFile)) { console.log(`skip ${name}: no gold file`); continue; }
    const gold = JSON.parse(fs.readFileSync(goldFile, 'utf8'));
    try {
      const r = await fi.runIngestion(fs.readFileSync(path.join(ROOT, 'pdfs', `${name}.pdf`)), { filename: `${name}.pdf`, callModel: makeCaller(name) });
      const s = scoreForm(r.definition, gold);
      rows.push({ name, pages: r.usage.pages, ...s, valid: s.structurallyValid && r.problems.length === 0, tokens: r.usage.promptTokens + r.usage.completionTokens, seconds: r.usage.seconds });
    } catch (e) {
      rows.push({ name, error: e.message });
    }
  }

  const ok = rows.filter((r) => !r.error);
  const lines = [
    `# Form ingestion eval — prompt ${fi.PROMPT_VERSION}${replay ? ' (REPLAY: harness check only, not a model result)' : ''}`,
    '',
    `Run: ${new Date().toISOString().slice(0, 10)} · ${ok.length}/${rows.length} forms scored · match threshold: label similarity ≥ 0.8`,
    '',
    '| Form | Pages | Field recall | Precision | Type acc. | Option acc. | Required acc. | Valid | Tokens | Tokens/page | Sec |',
    '|---|---:|---:|---:|---:|---:|---:|:-:|---:|---:|---:|',
    ...rows.map((r) => (r.error
      ? `| ${r.name} | | ERROR: ${r.error} | | | | | | | | |`
      : `| ${r.name} | ${r.pages} | ${pct(r.recall)} | ${pct(r.precision)} | ${pct(r.typeAccuracy)} | ${pct(r.optionAccuracy)} | ${pct(r.requiredAccuracy)} | ${r.valid ? '✓' : '✗'} | ${r.tokens} | ${Math.round(r.tokens / r.pages)} | ${r.seconds} |`)),
    `| **Mean** | | **${pct(avg(ok.map((r) => r.recall)))}** | ${pct(avg(ok.map((r) => r.precision)))} | **${pct(avg(ok.map((r) => r.typeAccuracy)))}** | ${pct(avg(ok.map((r) => r.optionAccuracy)))} | ${pct(avg(ok.map((r) => r.requiredAccuracy)))} | ${ok.filter((r) => r.valid).length}/${ok.length} | ${ok.reduce((a, r) => a + r.tokens, 0)} | | |`,
    '',
    'Targets: field recall ≥ 85%, type accuracy ≥ 90%, 100% valid.',
    '',
    ...ok.filter((r) => r.missing.length).map((r) => `**${r.name}** — gold fields not found: ${r.missing.join('; ')}`),
  ];
  const out = lines.join('\n');
  console.log(out);
  fs.mkdirSync(path.join(ROOT, 'results'), { recursive: true });
  fs.writeFileSync(path.join(ROOT, 'results', `${fi.PROMPT_VERSION}${replay ? '-replay' : ''}.md`), `${out}\n`);
  process.exit(ok.length === rows.length ? 0 : 1);
})();
