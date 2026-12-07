// Gold files (compact format, seeding, checking), the tuning/holdout split, and the eval harness end to end in a temp folder.
// No model, no network: the harness runs with --replay on saved replies.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const G = require('../scripts/goldFormat');
const { resolveSets } = require('../scripts/evalSplit');
const { scoreForm } = require('../scripts/evalMetrics');
const { flattenFields } = require('../helpers/formioSubset');

const ROOT = path.join(__dirname, '..');
const SAMPLE_GOLD = JSON.parse(fs.readFileSync(path.join(ROOT, 'eval', 'gold', 'sample-isp-intake.json'), 'utf8'));
const SAMPLE_PDF = fs.readFileSync(path.join(ROOT, 'eval', 'pdfs', 'sample-isp-intake.pdf'));
const SAMPLE_REPLAY = fs.readFileSync(path.join(ROOT, 'eval', 'replay', 'sample-isp-intake.json'), 'utf8');

// a `smoke:model --out` style draft built from the sample gold form
const draftDoc = (extra = {}) => {
  const manifest = [];
  flattenFields(SAMPLE_GOLD).forEach(({ component: c }) => manifest.push({ key: c.key, sourcePage: c.key === 'consentAgree' || /signature|dateSigned/i.test(c.key) ? 2 : 1 }));
  return { pdf: 'Demo.pdf', promptVersion: 'ff-0.2.0', deployment: 'gpt-4.1', definition: SAMPLE_GOLD, manifest, skippedRegions: [], checks: { fieldLabelsNotFound: [], optionsNotFound: [], droppedBlocks: [] }, ...extra };
};
const withRoles = (g) => { // what a person does with the TODO roles
  const roles = ['Individual or guardian', 'Support coordinator'];
  let i = 0;
  g.fields.forEach((f) => { if (f.role === G.TODO) { f.role = roles[i % roles.length]; i += 1; } });
  return g;
};

// ---------------- seeding and the compact format ----------------
test('seed: compact fields (label, type, required, options, page), content blocks, a table with columns, TODO roles on repeated labels', () => {
  const g = G.seedFromDraft(draftDoc(), { draftFile: '/x/Demo.json', today: '2026-12-07' });
  assert.strictEqual(g.format, 'gold-compact-1'); assert.strictEqual(g.name, 'Demo');
  assert.deepStrictEqual(g.source, { kind: 'seeded', from: 'model draft', draftFile: 'Demo.json', promptVersion: 'ff-0.2.0', deployment: 'gpt-4.1', seededOn: '2026-12-07', reviewed: false, reviewedBy: null });
  const name = g.fields.find((f) => f.label === 'Name of Individual');
  assert.deepStrictEqual(name, { label: 'Name of Individual', type: 'textfield', required: true, page: 1 });
  const living = g.fields.find((f) => f.label === 'Living Arrangement');
  assert.deepStrictEqual(living.options, ['Family home', 'Supported apartment', 'Group home']);
  const grid = g.fields.find((f) => f.type === 'datagrid');
  assert.deepStrictEqual(grid.columns.map((c) => c.label), ['Medication', 'Dose', 'Frequency', 'Prescriber']);
  assert.ok(g.fields.some((f) => f.type === 'content' && /Complete all fields marked/.test(f.text)), 'static text becomes content entries');
  const dates = g.fields.filter((f) => f.label === 'Date Signed');
  assert.strictEqual(dates.length, 2); assert.ok(dates.every((d) => d.role === 'TODO'));
  assert.ok(g.todo.some((t) => /Repeated label "Date Signed"/.test(t)));
});

test('seed: the todo list carries the draft\'s skipped regions, unprinted labels and dropped blocks', () => {
  const g = G.seedFromDraft(draftDoc({
    skippedRegions: [{ page: 1, description: 'FOR OFFICE USE ONLY', reason: 'office-use' }],
    checks: { fieldLabelsNotFound: [{ key: 'x', label: 'Invented label' }], optionsNotFound: [{ key: 'r', label: 'Pick', option: 'Other' }], droppedBlocks: [{ page: 2, text: 'Retention note' }] },
  }));
  const text = g.todo.join('\n');
  assert.match(text, /skipped "FOR OFFICE USE ONLY"/); assert.match(text, /Label "Invented label" is not in the PDF text/);
  assert.match(text, /Option "Other" of "Pick"/); assert.match(text, /did not convert \(page 2\)/);
});

test('seed: one run of a --runs file is picked; an unknown run is refused', () => {
  const runs = { promptVersion: 'ff-0.2.0', deployment: 'gpt-4.1', pdf: 'Multi.pdf', drafts: [{ run: 1, ...draftDoc() }, { run: 2, ...draftDoc({ definition: { components: [{ type: 'textfield', key: 'only', label: 'Only field', input: true }] }, manifest: [] }) }] };
  assert.deepStrictEqual(G.seedFromDraft(runs, { run: 2 }).fields.map((f) => f.label), ['Only field']);
  assert.strictEqual(G.seedFromDraft(runs, { run: 2 }).name, 'Multi');
  assert.throws(() => G.seedFromDraft(runs, { run: 3 }), /no run 3/);
  assert.throws(() => G.seedFromDraft({ nothing: true }), /not a smoke:model --out file/);
});

test('format: one field per line, valid JSON, round-trips', () => {
  const g = G.seedFromDraft(draftDoc(), { draftFile: 'Demo.json' });
  const text = G.formatCompact(g);
  assert.deepStrictEqual(JSON.parse(text), JSON.parse(JSON.stringify(g)));
  assert.ok(text.split('\n').filter((l) => /^ {4}\{ "label": "Name of Individual"/.test(l)).length === 1, 'a plain field is one line');
  assert.match(text, /\{ "label": "Living Arrangement", "type": "radio", "required": true, "options": \["Family home", "Supported apartment", "Group home"\], "page": 1 \}/);
});

// ---------------- the checker ----------------
test('check: the untouched seed is refused until the TODO roles are filled in; then it passes with a warning that it is unreviewed', () => {
  const g = G.seedFromDraft(draftDoc(), { draftFile: 'Demo.json' });
  const first = G.checkCompact(g, { fileName: 'Demo' });
  assert.ok(first.errors.some((e) => /role is still "TODO"/.test(e)));
  const fixed = G.checkCompact(withRoles(g), { fileName: 'Demo' });
  assert.deepStrictEqual(fixed.errors, []);
  assert.ok(fixed.warnings.some((w) => /reviewed is false/.test(w))); assert.ok(fixed.warnings.some((w) => /todo list/.test(w)));
});

test('check: reports each kind of mistake', () => {
  const base = () => ({ format: 'gold-compact-1', name: 'X', source: { kind: 'hand-built', reviewed: true, reviewedBy: 'me' }, fields: [{ label: 'A', type: 'textfield', required: false, page: 1 }] });
  const errs = (mutate, opts) => { const g = base(); mutate(g); return G.checkCompact(g, opts).errors.join(' | '); };
  assert.deepStrictEqual(G.checkCompact(base(), { fileName: 'X' }), { errors: [], warnings: [] });
  assert.match(errs((g) => { g.format = 'v0'; }), /"format" must be/);
  assert.match(errs(() => {}, { fileName: 'Y' }), /file is Y\.json/);
  assert.match(errs((g) => { g.fields[0].label = ' '; }), /"label" is required/);
  assert.match(errs((g) => { g.fields[0].type = 'dropdown'; }), /not one of/);
  assert.match(errs((g) => { g.fields[0].required = 'yes'; }), /"required" must be true or false/);
  assert.match(errs((g) => { g.fields[0].options = ['a']; }), /"options" only belongs on radio/);
  assert.match(errs((g) => { g.fields[0].type = 'radio'; }), /needs "options"/);
  assert.match(errs((g) => { g.fields[0].type = 'radio'; g.fields[0].options = ['Yes', 'yes']; }), /appears twice/);
  assert.match(errs((g) => { g.fields[0].page = 0; }), /"page" must be/);
  assert.match(errs((g) => { g.fields.push({ type: 'content', text: '' }); }), /needs the printed "text"/);
  assert.match(errs((g) => { g.fields.push({ type: 'datagrid', label: 'T', page: 1 }); }), /needs "columns"/);
  assert.match(errs((g) => { g.fields = []; }), /non-empty list/);
  assert.match(errs((g) => { g.source.kind = 'guessed'; }), /source\.kind/);
});

test('check: a repeated label needs a distinct role on every entry', () => {
  const mk = (r1, r2) => ({ format: 'gold-compact-1', name: 'X', source: { kind: 'hand-built', reviewed: true, reviewedBy: 'me' }, fields: [
    { label: 'Date Signed', type: 'datetime', required: true, page: 1, ...(r1 ? { role: r1 } : {}) },
    { label: 'date signed:', type: 'datetime', required: true, page: 1, ...(r2 ? { role: r2 } : {}) }] });
  assert.match(G.checkCompact(mk(null, null)).errors.join(), /every one needs a "role"/);
  assert.match(G.checkCompact(mk('Guardian', null)).errors.join(), /every one needs a "role"/);
  assert.match(G.checkCompact(mk('Guardian', 'guardian')).errors.join(), /roles are the same/);
  assert.deepStrictEqual(G.checkCompact(mk('Guardian', 'Staff')).errors, []);
});

test('check: a write-in field must follow a choice that has an "Other" option (warning)', () => {
  const g = { format: 'gold-compact-1', name: 'X', source: { kind: 'hand-built', reviewed: true, reviewedBy: 'me' }, fields: [
    { label: 'Relationship', type: 'radio', required: false, options: ['Family', 'Other'], page: 1 },
    { label: 'Other', type: 'textfield', required: false, writeIn: true, page: 1 },
    { label: 'Stray', type: 'textfield', required: false, writeIn: true, page: 1 }] };
  const r = G.checkCompact(g);
  assert.deepStrictEqual(r.errors, []);
  assert.strictEqual(r.warnings.filter((w) => /writeIn/.test(w)).length, 1); assert.match(r.warnings[0], /"Stray"/);
});

// ---------------- scoring against a compact gold ----------------
test('scoring: a corrected seed of the draft scores 100% against that draft; office-use fields are counted and reported separately', () => {
  const g = withRoles(G.seedFromDraft(draftDoc()));
  const def = G.compactToDefinition(g);
  const s = scoreForm(SAMPLE_GOLD, def);
  assert.strictEqual(s.recall, 1); assert.strictEqual(s.precision, 1); assert.strictEqual(s.typeAccuracy, 1); assert.strictEqual(s.optionAccuracy, 1); assert.strictEqual(s.requiredAccuracy, 1);
  assert.strictEqual(s.goldOfficeUse, 0);

  // add an office-use block the draft does not have: it lowers recall but not recall excluding office-use
  g.fields.push({ label: 'Received by clerk', type: 'textfield', required: false, officeUse: true, page: 2 });
  const s2 = scoreForm(SAMPLE_GOLD, G.compactToDefinition(g));
  assert.ok(s2.recall < 1); assert.strictEqual(s2.recallExOfficeUse, 1); assert.strictEqual(s2.goldOfficeUse, 1);
});

// ---------------- the split ----------------
const have = (pdfs, golds) => ({ pdfs, golds });
test('split: tuning is the listed forms, holdout is every other form that has a PDF and a gold file', () => {
  const split = { tuning: ['h1700-3', '51041', 'A7UIR'], holdout: '*' };
  const r = resolveSets(have(['A7UIR', '51041', 'h1700-3', 'newForm', 'pdfOnly'], ['A7UIR', '51041', 'h1700-3', 'newForm', 'goldOnly']), split, 'all');
  assert.deepStrictEqual(r.tuning, ['51041', 'A7UIR', 'h1700-3'].sort().filter((n) => ['51041', 'A7UIR', 'h1700-3'].includes(n)).length === 3 ? r.tuning : []);
  assert.deepStrictEqual([...r.tuning].sort(), ['51041', 'A7UIR', 'h1700-3']);
  assert.deepStrictEqual(r.holdout, ['newForm']);
  assert.deepStrictEqual(r.selected, ['51041', 'A7UIR', 'h1700-3', 'newForm']);
  assert.strictEqual(r.setOf('newForm'), 'holdout'); assert.strictEqual(r.setOf('A7UIR'), 'tuning');
  assert.deepStrictEqual(resolveSets(have(['A7UIR', 'newForm'], ['A7UIR', 'newForm']), split, 'holdout').selected, ['newForm']);
  assert.deepStrictEqual(resolveSets(have(['A7UIR', 'newForm'], ['A7UIR', 'newForm']), split, 'tuning').selected, ['A7UIR']);
});

test('split: listed tuning forms that are missing are reported with the reason, never silently dropped', () => {
  const r = resolveSets(have(['A7UIR', '51041'], ['A7UIR', 'h1700-3']), { tuning: ['h1700-3', '51041', 'A7UIR', 'ghost'], holdout: '*' }, 'tuning');
  assert.deepStrictEqual(r.selected, ['A7UIR']);
  assert.deepStrictEqual(r.unavailable.map((u) => `${u.name}: ${u.reason}`).sort(), ['51041: no gold file in eval/gold', 'ghost: no PDF and no gold file', 'h1700-3: no PDF in eval/pdfs']);
});

test('split: bad input is a problem, not a crash', () => {
  assert.match(resolveSets(have([], []), { tuning: ['a'], holdout: '*' }, 'both').problems.join(), /--set must be one of/);
  assert.match(resolveSets(have(['a'], ['a']), { tuning: ['a'], holdout: ['a'] }, 'all').problems.join(), /In both tuning and holdout/);
  assert.match(resolveSets(have([], []), { holdout: '*' }, 'all').problems.join(), /needs "tuning"/);
  assert.deepStrictEqual(resolveSets(have(['a'], ['a']), null, 'all').selected, ['a']); // no split file: everything is "all"
});

// ---------------- the CLIs and the harness, as real processes ----------------
const run = (script, args, env = {}) => new Promise((resolve) => {
  const child = spawn(process.execPath, [path.join(ROOT, 'scripts', script), ...args], { env: { PATH: process.env.PATH, ...env }, cwd: ROOT });
  let out = '';
  child.stdout.on('data', (d) => { out += d; }); child.stderr.on('data', (d) => { out += d; });
  child.on('close', (code) => resolve({ code, out }));
});
const tmp = (p) => fs.mkdtempSync(path.join(os.tmpdir(), p));

test('gold:seed and gold:check: seed, refuse to overwrite, refuse the placeholders, accept the corrected file', async () => {
  const dir = tmp('gold-cli-');
  const draft = path.join(dir, 'Demo.json');
  fs.writeFileSync(draft, JSON.stringify(draftDoc()));
  const goldDir = path.join(dir, 'gold');

  const seeded = await run('gold-seed.js', [draft, '--gold-dir', goldDir]);
  assert.strictEqual(seeded.code, 0, seeded.out); assert.match(seeded.out, /Seeded .*Demo\.json/);
  const file = path.join(goldDir, 'Demo.json');
  assert.ok(fs.existsSync(file));

  const again = await run('gold-seed.js', [draft, '--gold-dir', goldDir]);
  assert.strictEqual(again.code, 2); assert.match(again.out, /already exists and may hold hand corrections/);
  assert.strictEqual((await run('gold-seed.js', [draft, '--gold-dir', goldDir, '--force'])).code, 0);

  const bad = await run('gold-check.js', ['Demo', '--gold-dir', goldDir]);
  assert.strictEqual(bad.code, 1); assert.match(bad.out, /FAIL {2}Demo/); assert.match(bad.out, /role is still "TODO"/);

  const g = withRoles(JSON.parse(fs.readFileSync(file, 'utf8')));
  fs.writeFileSync(file, G.formatCompact(g));
  const good = await run('gold-check.js', ['Demo', '--gold-dir', goldDir]);
  assert.strictEqual(good.code, 0, good.out); assert.match(good.out, /ok +Demo/); assert.match(good.out, /warning: source\.reviewed is false/);
  assert.strictEqual((await run('gold-check.js', ['Demo', '--gold-dir', goldDir, '--require-reviewed'])).code, 1);

  // the seeded file must not leak the path of the draft, only its name
  assert.ok(!fs.readFileSync(file, 'utf8').includes(dir));
  fs.rmSync(dir, { recursive: true, force: true });
});

test('gold:seed: a runs file needs a valid --run; unusable names and missing files are refused', async () => {
  const dir = tmp('gold-runs-');
  const runsFile = path.join(dir, 'runs.json');
  fs.writeFileSync(runsFile, JSON.stringify({ pdf: 'Multi.pdf', promptVersion: 'ff-0.2.0', drafts: [{ run: 1, ...draftDoc() }, { run: 2, ...draftDoc() }] }));
  assert.strictEqual((await run('gold-seed.js', [runsFile, '--run', '2', '--gold-dir', path.join(dir, 'g')])).code, 0);
  assert.ok(fs.existsSync(path.join(dir, 'g', 'Multi.json')));
  assert.strictEqual((await run('gold-seed.js', [runsFile, '--run', '9', '--gold-dir', path.join(dir, 'g'), '--name', 'x'])).code, 2);
  assert.strictEqual((await run('gold-seed.js', [path.join(dir, 'nope.json')])).code, 2);
  assert.strictEqual((await run('gold-seed.js', [runsFile, '--name', 'bad/name', '--gold-dir', path.join(dir, 'g')])).code, 2);
  fs.rmSync(dir, { recursive: true, force: true });
});

// a throwaway eval folder: two forms (one seeded gold, one hand-built full definition), a split that also lists a form that is missing
const makeRoot = ({ reviewed = false, tuning = ['formA', 'ghost'] } = {}) => {
  const root = tmp('eval-root-');
  ['pdfs', 'gold', 'replay'].forEach((d) => fs.mkdirSync(path.join(root, d)));
  ['formA', 'formB'].forEach((n) => { fs.writeFileSync(path.join(root, 'pdfs', `${n}.pdf`), SAMPLE_PDF); fs.writeFileSync(path.join(root, 'replay', `${n}.json`), SAMPLE_REPLAY); });
  const g = withRoles(G.seedFromDraft(draftDoc(), { name: 'formA', draftFile: 'formA.json' }));
  g.source.reviewed = reviewed; if (reviewed) g.source.reviewedBy = 'Santhosh'; delete g.todo;
  fs.writeFileSync(path.join(root, 'gold', 'formA.json'), G.formatCompact(g));
  fs.writeFileSync(path.join(root, 'gold', 'formB.json'), JSON.stringify(SAMPLE_GOLD));
  fs.writeFileSync(path.join(root, 'split.json'), JSON.stringify({ tuning, holdout: '*' }));
  return root;
};
const harness = (root, args) => run('eval-form-ingestion.js', ['--root', root, '--replay', ...args]);

test('eval harness: --set tuning --runs 3 writes the results file with version, date, n, per-form metrics, mean and range, and the gold statements', async () => {
  const root = makeRoot();
  const r = await harness(root, ['--set', 'tuning', '--runs', '3']);
  assert.strictEqual(r.code, 0, r.out);
  const file = path.join(root, 'results', 'ff-0.2.0-tuning-replay.md');
  assert.ok(fs.existsSync(file));
  const md = fs.readFileSync(file, 'utf8');
  assert.match(md, /\*\*Prompt version:\*\* ff-0\.2\.0/);
  assert.match(md, /\*\*Date:\*\* \d{4}-\d{2}-\d{2}/);
  assert.match(md, /\*\*Set:\*\* tuning \(tuning: formA; holdout: formB\)/);
  assert.match(md, /\*\*n forms:\*\* 1 scored of 1 evaluated/);
  assert.match(md, /\*\*Runs per form:\*\* 3 \(cells show mean \[min–max\]\)/);
  ['Field recall', 'Precision', 'Type acc.', 'Option acc.', 'Required acc.'].forEach((h) => assert.ok(md.includes(h), h));
  assert.match(md, /\| formA \| tuning \| seeded, UNREVIEWED \| 2 \| \d+\.\d% \[\d+\.\d%–\d+\.\d%\] \|/);
  assert.match(md, /Gold NOT reviewed:\*\* for formA/);
  assert.match(md, /n = 1 form: a small sample/); assert.match(md, /differences inside the printed ranges \(3 runs per form\) are noise/);
  assert.match(md, /Not evaluated:\*\* ghost \(tuning: no PDF and no gold file\)/);
  assert.match(md, /Tuning set: the forms the prompt is iterated on/);
  assert.ok(!md.includes('| formB |'));
  fs.rmSync(root, { recursive: true, force: true });
});

test('eval harness: reviewed seeded gold says it was seeded from model drafts and manually corrected; holdout and all', async () => {
  const root = makeRoot({ reviewed: true });
  const hold = await harness(root, ['--set', 'holdout']);
  assert.strictEqual(hold.code, 0, hold.out);
  const holdMd = fs.readFileSync(path.join(root, 'results', 'ff-0.2.0-holdout-replay.md'), 'utf8');
  assert.match(holdMd, /\| formB \| holdout \| hand-built \|/); assert.ok(!holdMd.includes('| formA |'));
  assert.match(holdMd, /Holdout set: these forms are not used to tune the prompt; do not tune on them/);
  assert.match(holdMd, /\*\*Runs per form:\*\* 1\n/);

  const all = await harness(root, []);
  assert.strictEqual(all.code, 0, all.out);
  const allMd = fs.readFileSync(path.join(root, 'results', 'ff-0.2.0-replay.md'), 'utf8');
  assert.match(allMd, /\*\*n forms:\*\* 2 scored of 2 evaluated/);
  assert.match(allMd, /for formA the gold was seeded from model drafts and then manually corrected/);
  assert.match(allMd, /Gold that starts from model output can make scores optimistic/);
  assert.match(allMd, /\| formA \| tuning \| seeded, reviewed \|/); assert.match(allMd, /\| formB \| holdout \| hand-built \|/);
  fs.rmSync(root, { recursive: true, force: true });
});

test('eval harness: refuses a bad --set, a bad --runs, and an empty set, with a reason', async () => {
  const root = makeRoot({ tuning: ['formA', 'formB'] });
  const badSet = await harness(root, ['--set', 'both']);
  assert.strictEqual(badSet.code, 2); assert.match(badSet.out, /--set must be one of/);
  const badRuns = await harness(root, ['--runs', '0']);
  assert.strictEqual(badRuns.code, 2); assert.match(badRuns.out, /--runs needs a whole number from 1 to 10/);
  const empty = await harness(root, ['--set', 'holdout']);
  assert.strictEqual(empty.code, 2); assert.match(empty.out, /no forms in the "holdout" set/);
  fs.rmSync(root, { recursive: true, force: true });
});
