// compare-prompt-versions.js: builds the before / after table from two sets of --runs files. Files only; no model, no network.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { compareForm, pairFiles, render, fmt } = require('../scripts/compare-prompt-versions');

const run = (n, over = {}) => ({ run: n, ok: true, fieldCount: 20, flaggedCount: 8, inventedOptions: 3, labelsNotFound: 2, repeatedLabels: 6, droppedBlocks: 4, skippedRegions: 0, ...over });
const doc = (version, runs, overlap) => ({ promptVersion: version, runsRequested: runs.length, perRun: runs, labelOverlapJaccard: overlap === null ? null : { mean: overlap } });
const verdicts = (c) => Object.fromEntries(c.rows.map((r) => [r.label, r.verdict]));

test('fmt: mean, with the range only when the runs differ', () => {
  assert.strictEqual(fmt([4, 4, 4]), '4');
  assert.strictEqual(fmt([2, 4, 3]), '3 (2–4)');
  assert.strictEqual(fmt([null, null]), 'n/a');
});

test('compareForm: lower is better for flags, invented options and dropped blocks; higher overlap is better; field count is not scored', () => {
  const before = doc('ff-0.1.0', [run(1), run(2), run(3, { fieldCount: 22 })], 0.8);
  const after = doc('ff-0.2.0', [run(1, { flaggedCount: 3, inventedOptions: 0, droppedBlocks: 1, fieldCount: 31 }), run(2, { flaggedCount: 4, inventedOptions: 0, droppedBlocks: 1, fieldCount: 31 }), run(3, { flaggedCount: 3, inventedOptions: 0, droppedBlocks: 1, fieldCount: 31 })], 0.95);
  const c = compareForm(before, after);
  const v = verdicts(c);
  assert.strictEqual(c.overall, 'improved');
  assert.strictEqual(v['Flagged fields'], 'better'); assert.strictEqual(v['Invented options (not in PDF text)'], 'better');
  assert.strictEqual(v['Dropped blocks (heuristic)'], 'better'); assert.strictEqual(v['Label overlap between runs (Jaccard, 1 = identical)'], 'better');
  assert.strictEqual(v['Field count'], 'not scored');
  assert.strictEqual(v['Field labels not in PDF text'], 'same');
  assert.strictEqual(c.worse, 0);
});

test('compareForm: a form the new prompt hurts, and a mixed one, are reported as such', () => {
  const base = doc('ff-0.1.0', [run(1), run(2)], 0.9);
  const hurt = compareForm(base, doc('ff-0.2.0', [run(1, { flaggedCount: 14, droppedBlocks: 9 }), run(2, { flaggedCount: 14, droppedBlocks: 9 })], 0.6));
  assert.strictEqual(hurt.overall, 'worse');
  const mixed = compareForm(base, doc('ff-0.2.0', [run(1, { inventedOptions: 0, droppedBlocks: 10 }), run(2, { inventedOptions: 0, droppedBlocks: 10 })], 0.9));
  assert.strictEqual(mixed.overall, 'mixed');
  const same = compareForm(base, doc('ff-0.2.0', [run(1), run(2)], 0.9));
  assert.strictEqual(same.overall, 'no change');
});

test('compareForm: a single run has no overlap figure, and checks that did not run (null) are n/a, not zero', () => {
  const c = compareForm(doc('ff-0.1.0', [run(1, { inventedOptions: null })], null), doc('ff-0.2.0', [run(1, { inventedOptions: null })], null));
  const v = verdicts(c);
  assert.strictEqual(v['Label overlap between runs (Jaccard, 1 = identical)'], 'n/a');
  assert.strictEqual(v['Invented options (not in PDF text)'], 'n/a');
});

test('failed runs are left out of the means', () => {
  const before = doc('ff-0.1.0', [run(1), { run: 2, ok: false }, run(3)], 0.9);
  const after = doc('ff-0.2.0', [run(1), run(2), run(3)], 0.9);
  assert.strictEqual(compareForm(before, after).rows.find((r) => r.label === 'Flagged fields').before, '8');
});

test('folders are paired by file name, and the overall section names improved, worse and mixed forms', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cmp-'));
  const [b, a] = ['before', 'after'].map((d) => { const p = path.join(dir, d); fs.mkdirSync(p); return p; });
  const put = (d, name, o) => fs.writeFileSync(path.join(d, `${name}.json`), JSON.stringify(o));
  put(b, 'formA', doc('ff-0.1.0', [run(1), run(2)], 0.8)); put(a, 'formA', doc('ff-0.2.0', [run(1, { flaggedCount: 2, inventedOptions: 0 }), run(2, { flaggedCount: 2, inventedOptions: 0 })], 0.9));
  put(b, 'formB', doc('ff-0.1.0', [run(1), run(2)], 0.9)); put(a, 'formB', doc('ff-0.2.0', [run(1, { flaggedCount: 15 }), run(2, { flaggedCount: 15 })], 0.5));
  put(b, 'onlyBefore', doc('ff-0.1.0', [run(1)], null));
  const pairs = pairFiles(b, a);
  assert.deepStrictEqual(pairs.map((p) => p.name).sort(), ['formA', 'formB']);
  const text = render(pairs);
  assert.match(text, /- improved: formA/); assert.match(text, /- worse: formB/);
  assert.match(text, /does not help every form/);
  fs.rmSync(dir, { recursive: true, force: true });
});
