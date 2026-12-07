// Eval harness (US-7): runs the ingestion pipeline over the forms in eval/pdfs that have a gold file in eval/gold, scores each result
// against its gold, prints a Markdown table and writes eval/results/<promptVersion>[-<set>].md.
//
//   npm run eval:forms                      real model, every form with a gold file (needs FOUNDRY_API_KEY + FOUNDRY_URL)
//   npm run eval:forms -- --set tuning      only the tuning forms listed in eval/split.json (iterate the prompt on these)
//   npm run eval:forms -- --set holdout     only the holdout forms: every other form with a PDF and a gold file (never tune on these)
//   npm run eval:forms -- --runs 3          call the model 3 times per form; cells show mean [min-max]
//   npm run eval:forms -- --replay          no network: replays eval/replay/<name>.json (a saved model reply); checks the harness only
//   npm run eval:forms -- --only name       one form
//   npm run eval:forms -- --prompt ff-0.1.0 an earlier prompt version (its results stay in their own file)
//   npm run eval:forms -- --root <dir>      use another eval folder (pdfs/, gold/, replay/, split.json, results/): for tests and trials
//
// Gold files are compact (npm run gold:seed / gold:check, see eval/GOLD_CONVENTIONS.md) or a full Form.io definition.
// Commit eval/results/ together with the prompt version it was produced with. No secrets are ever written to it.
process.env.FW_LOGGING_METHOD = 'console'; // never upload/delete anything in the log container from an eval run
const fs = require('fs');
const path = require('path');

require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const { scoreForm } = require('./evalMetrics');
const { loadGold } = require('./goldFormat');
const { resolveSets } = require('./evalSplit');

const args = process.argv.slice(2);
const opt = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : null);
const ROOT = path.resolve(opt('--root') || path.join(__dirname, '..', 'eval'));
const replay = args.includes('--replay');
const only = opt('--only');
const promptArg = opt('--prompt');
const setArg = opt('--set') || 'all';
const runsArg = opt('--runs');
const runsN = runsArg === null ? 1 : Number(runsArg);
const SAMPLE_NAME = 'sample-isp-intake'; // the fictional demo form shipped with the repo

const mean = (xs) => { const v = xs.filter((x) => x !== null && x !== undefined); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
const pct = (v) => (v === null || v === undefined ? 'n/a' : `${(v * 100).toFixed(1)}%`);
// one run: the value; several runs: mean [min-max]
const cell = (xs, f = pct) => {
  const v = xs.filter((x) => x !== null && x !== undefined);
  if (!v.length) return 'n/a';
  if (xs.length === 1) return f(v[0]);
  return `${f(mean(v))} [${f(Math.min(...v))}–${f(Math.max(...v))}]`;
};
const num = (v) => (v === null ? 'n/a' : String(Math.round(v)));
const hostOf = (u) => { try { return new URL(u).host; } catch (e) { return 'n/a'; } };

(async () => {
  const fi = require('../helpers/formIngestion');

  const promptVersion = promptArg || fi.PROMPT_VERSION;
  try { fi.getPrompts(promptVersion); } catch (e) { console.log(`NOT RUN: ${e.message}`); process.exit(2); }
  if (!Number.isInteger(runsN) || runsN < 1 || runsN > 10) { console.log(`NOT RUN: --runs needs a whole number from 1 to 10 (got "${runsArg}"). Each run is a separate model call per form.`); process.exit(2); }

  const apiKey = process.env.FOUNDRY_API_KEY;
  const baseUrl = process.env.FOUNDRY_URL;
  const deployment = replay ? 'n/a (replay)' : (process.env.FOUNDRY_LLM_MODEL || 'gpt-4.1');
  const list = (dir, ext) => (fs.existsSync(path.join(ROOT, dir)) ? fs.readdirSync(path.join(ROOT, dir)).filter((f) => f.endsWith(ext)).map((f) => f.slice(0, -ext.length)) : []);
  const split = fs.existsSync(path.join(ROOT, 'split.json')) ? JSON.parse(fs.readFileSync(path.join(ROOT, 'split.json'), 'utf8')) : null;
  const sets = resolveSets({ pdfs: list('pdfs', '.pdf'), golds: list('gold', '.json') }, split, setArg);
  if (sets.problems.length) { console.log(`NOT RUN: ${sets.problems.join(' ')}`); process.exit(2); }
  if (!split && setArg !== 'all') { console.log(`NOT RUN: --set ${setArg} needs ${path.join(ROOT, 'split.json')}.`); process.exit(2); }
  const names = sets.selected.filter((n) => !only || n === only);
  const unavailable = sets.unavailable.filter((u) => setArg === 'all' || u.set === setArg);
  if (!names.length) {
    console.log(`NOT RUN: no forms in the "${setArg}" set${only ? ` matching --only ${only}` : ''}.`);
    unavailable.forEach((u) => console.log(`  - ${u.name} (${u.set}): ${u.reason}`));
    process.exit(2);
  }
  if (!replay) {
    const missing = ['FOUNDRY_API_KEY', 'FOUNDRY_URL'].filter((n) => !process.env[n] || /^<.*>$/.test(process.env[n]));
    if (missing.length) { console.log(`NOT RUN: missing ${missing.join(', ')}. Run "npm run check:env", then "npm run smoke:model" first.`); process.exit(2); }
  }

  const modes = new Set();
  const makeCaller = (name) => {
    if (replay) {
      const file = path.join(ROOT, 'replay', `${name}.json`);
      return async () => ({ content: fs.readFileSync(file, 'utf8'), usage: { prompt_tokens: 0, completion_tokens: 0 }, mode: 'replay' });
    }
    const real = fi.makeFoundryCaller({ apiKey, baseUrl, model: deployment });
    return async (req) => { const out = await real(req); modes.add(out.mode); return out; };
  };

  const rows = [];
  for (const name of names) {
    const gold = loadGold(path.join(ROOT, 'gold', `${name}.json`));
    const pdf = fs.readFileSync(path.join(ROOT, 'pdfs', `${name}.pdf`));
    const scores = []; let firstError = null;
    for (let i = 0; i < runsN; i += 1) {
      try {
        const r = await fi.runIngestion(pdf, { filename: `${name}.pdf`, model: deployment, promptVersion, callModel: makeCaller(name) });
        const s = scoreForm(r.definition, gold.definition);
        scores.push({ ...s, valid: s.structurallyValid && r.problems.length === 0, pages: r.usage.pages, tokens: r.usage.promptTokens + r.usage.completionTokens, seconds: r.usage.seconds });
      } catch (e) { if (!firstError) firstError = e; }
    }
    if (!scores.length) {
      const info = fi.describeFoundryError(firstError);
      rows.push({ name, gold, set: sets.setOf(name), error: `${info.errorClass}${info.status ? ` HTTP ${info.status}` : ''}: ${fi.scrub(firstError.message, apiKey).slice(0, 120)}`, hint: info.hint });
    } else rows.push({ name, gold, set: sets.setOf(name), scores, failedRuns: runsN - scores.length, missing: scores[0].missing });
  }

  const ok = rows.filter((r) => !r.error);
  const col = (r, k) => r.scores.map((s) => s[k]);
  const fmean = (k) => mean(ok.map((r) => mean(col(r, k))));
  const hasOffice = ok.some((r) => r.gold.officeUse > 0);

  // what the gold is, said plainly
  const seeded = ok.filter((r) => r.gold.kind === 'seeded');
  const seededReviewed = seeded.filter((r) => r.gold.reviewed).map((r) => r.name);
  const seededUnreviewed = seeded.filter((r) => !r.gold.reviewed).map((r) => r.name);
  const handBuilt = ok.filter((r) => r.gold.kind !== 'seeded').map((r) => r.name);
  const goldLines = [];
  if (seededReviewed.length) goldLines.push(`**Gold:** for ${seededReviewed.join(', ')} the gold was seeded from model drafts and then manually corrected.`);
  if (seededUnreviewed.length) goldLines.push(`**Gold NOT reviewed:** for ${seededUnreviewed.join(', ')} the gold was seeded from a model draft and has not been corrected by a person yet, so its scores mostly measure agreement with the model's own draft.`);
  if (handBuilt.length) goldLines.push(`**Gold:** ${handBuilt.join(', ')} ${handBuilt.length === 1 ? 'was' : 'were'} built by hand${handBuilt.every((n) => n === SAMPLE_NAME) ? ' (the fictional demo form, not an official state form)' : ''}.`);
  if (seeded.length) goldLines.push('Gold that starts from model output can make scores optimistic, most of all for the prompt version that wrote the draft.');
  goldLines.push(`**n = ${ok.length} form${ok.length === 1 ? '' : 's'}: a small sample.** Treat the numbers as indicative, not as an accuracy claim${runsN > 1 ? `; differences inside the printed ranges (${runsN} runs per form) are noise` : ''}.`);
  const splitLine = setArg === 'holdout' ? 'Holdout set: these forms are not used to tune the prompt; do not tune on them.' : setArg === 'tuning' ? 'Tuning set: the forms the prompt is iterated on. Scores here are optimistic as a measure of new forms; check the holdout set.' : (split ? 'Both tuning and holdout forms are included; read the Set column.' : '');

  const header = ['Form', 'Set', 'Gold', 'Pages', 'Field recall', ...(hasOffice ? ['Recall excl. office-use'] : []), 'Precision', 'Type acc.', 'Option acc.', 'Required acc.', 'Valid', 'Tokens', 'Sec'];
  const goldLabel = (g) => (g.kind === 'seeded' ? (g.reviewed ? 'seeded, reviewed' : 'seeded, UNREVIEWED') : 'hand-built');
  const rowLine = (r) => {
    if (r.error) return `| ${r.name} | ${r.set} | ${goldLabel(r.gold)} | | ERROR: ${r.error} |${' |'.repeat(header.length - 5)}`;
    const valid = r.scores.filter((s) => s.valid).length;
    return `| ${[r.name, r.set, goldLabel(r.gold), r.scores[0].pages, cell(col(r, 'recall')), ...(hasOffice ? [r.gold.officeUse ? cell(col(r, 'recallExOfficeUse')) : cell(col(r, 'recall'))] : []), cell(col(r, 'precision')), cell(col(r, 'typeAccuracy')), cell(col(r, 'optionAccuracy')), cell(col(r, 'requiredAccuracy')), runsN === 1 ? (valid ? '✓' : '✗') : `${valid}/${r.scores.length}`, cell(col(r, 'tokens'), num), cell(col(r, 'seconds'), (v) => (v === null ? 'n/a' : v.toFixed(1)))].join(' | ')} |`;
  };
  const meanRow = `| **Mean of forms** | | | | **${pct(fmean('recall'))}** | ${hasOffice ? `${pct(fmean('recallExOfficeUse'))} | ` : ''}${pct(fmean('precision'))} | **${pct(fmean('typeAccuracy'))}** | ${pct(fmean('optionAccuracy'))} | ${pct(fmean('requiredAccuracy'))} | | | |`;
  const lines = [
    `# Form ingestion eval — prompt ${promptVersion}${replay ? ' (REPLAY: harness check only, not a model result)' : ''}`,
    '',
    `- **Prompt version:** ${promptVersion}`,
    `- **Date:** ${new Date().toISOString().slice(0, 10)}`,
    `- **Set:** ${setArg}${split ? ` (tuning: ${sets.tuning.join(', ') || 'none available'}; holdout: ${sets.holdout.join(', ') || 'none available'})` : ' (no eval/split.json)'}`,
    `- **n forms:** ${ok.length} scored of ${rows.length} evaluated`,
    `- **Runs per form:** ${runsN}${runsN > 1 ? ' (cells show mean [min–max])' : ''}`,
    `- **Deployment (model):** ${deployment}${replay ? '' : ` at ${hostOf(baseUrl)}`}`,
    `- **JSON mode:** ${replay ? 'n/a (replay)' : [...modes].join(', ') || 'n/a (no successful call)'}`,
    '- **Match rule:** label similarity ≥ 0.8, one-to-one',
    ...(unavailable.length ? [`- **Not evaluated:** ${unavailable.map((u) => `${u.name} (${u.set}: ${u.reason})`).join('; ')}`] : []),
    '',
    ...goldLines.map((l) => `> ${l}`),
    ...(splitLine ? ['>', `> ${splitLine}`] : []),
    '',
    `| ${header.join(' | ')} |`,
    `|${header.map((h, i) => (i < 3 ? '---' : '---:')).join('|')}|`,
    ...rows.map(rowLine),
    meanRow,
    '',
    'Targets (project brief): field recall ≥ 85%, type accuracy ≥ 90%, 100% valid.',
    ...(hasOffice ? ['', '"Recall excl. office-use" leaves out gold fields flagged `officeUse` (a prompt may skip those on purpose); "Field recall" counts them.'] : []),
    '',
    ...ok.filter((r) => r.missing.length).map((r) => `**${r.name}** — gold fields not found (first run): ${r.missing.join('; ')}`),
    ...ok.filter((r) => r.failedRuns).map((r) => `**${r.name}** — ${r.failedRuns} of ${runsN} runs failed and are left out of the means.`),
    ...rows.filter((r) => r.error).map((r) => `**${r.name}** — what to fix: ${r.hint}`),
  ];
  const out = lines.join('\n');
  console.log(out);
  fs.mkdirSync(path.join(ROOT, 'results'), { recursive: true });
  const suffix = `${setArg === 'all' ? '' : `-${setArg}`}${replay ? '-replay' : ''}`;
  const file = path.join(ROOT, 'results', `${promptVersion}${suffix}.md`);
  fs.writeFileSync(file, `${out}\n`);
  console.log(`\nwrote ${path.relative(process.cwd(), file)}`);
  process.exit(rows.length > 0 && ok.length === rows.length ? 0 : 1);
})();
