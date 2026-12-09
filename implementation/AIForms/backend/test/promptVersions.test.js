// Prompt versions: ff-0.1.0 stays frozen and runnable, ff-0.2.0 carries the new rules, skippedRegions flows through the pipeline.
process.env.FW_LOGGING_METHOD = 'console';
process.env.BLOB_KEY = process.env.BLOB_KEY || 'dGVzdA==';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { Buffer } = require('buffer');
const { PDFDocument } = require('pdf-lib');

const prompts = require('../helpers/formIngestionPrompts');
const fi = require('../helpers/formIngestion');

const V1 = prompts.getPrompts('ff-0.1.0');
const V2 = prompts.getPrompts('ff-0.2.0');
// Windows checkouts with core.autocrlf=true turn the committed LF line endings into CRLF; the prompts in code use LF.
const readLF = (...parts) => fs.readFileSync(path.join(__dirname, ...parts), 'utf8').replace(/\r\n/g, '\n');
const SAMPLE_PDF = fs.readFileSync(path.join(__dirname, '..', 'eval', 'pdfs', 'sample-isp-intake.pdf'));
const GOLD = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'eval', 'gold', 'sample-isp-intake.json'), 'utf8'));

test('versions: ff-0.2.0 is current, ff-0.1.0 stays available, unknown versions are refused', () => {
  assert.strictEqual(prompts.PROMPT_VERSION, 'ff-0.2.0');
  assert.deepStrictEqual(Object.keys(prompts.VERSIONS), ['ff-0.1.0', 'ff-0.2.0']);
  assert.strictEqual(prompts.getPrompts().PROMPT_VERSION, 'ff-0.2.0');
  assert.throws(() => prompts.getPrompts('ff-9.9.9'), /Unknown prompt version/);
  assert.strictEqual(fi.PROMPT_VERSION, 'ff-0.2.0');
});

test('ff-0.1.0 is frozen: its three prompts are verbatim in the archived document, so its results stay reproducible', () => {
  const archive = readLF('..', 'prompts', 'archive', '05-form-ingestion.ff-0.1.0.md');
  [V1.SYSTEM_PROMPT, V1.CONTRACT_PROMPT, V1.REPAIR_PROMPT].forEach((t) => assert.ok(archive.includes(t), 'the ff-0.1.0 text changed: never edit a released version'));
  assert.ok(!V1.CONTRACT_PROMPT.includes('skippedRegions'));
  assert.strictEqual(V1.emitsSkippedRegions, false);
});

test('ff-0.2.0 carries every new rule and keeps the old system prompt', () => {
  assert.strictEqual(V2.SYSTEM_PROMPT, V1.SYSTEM_PROMPT);
  const c = V2.CONTRACT_PROMPT;
  [
    [/Running headers and footers are NOT fields/, 'running headers and footers'],
    [/exactly ONE datagrid, the same way every time/, 'one table for a repeated list of names or titles'],
    [/Copy every option label EXACTLY as printed/, 'option labels exactly as printed'],
    [/Never add an option that is not printed/, 'never add an option'],
    [/printed code legend/, 'code legends'],
    [/"select" component whose "data\.values"/, 'legend becomes select options'],
    [/Every "Other:" or write-in blank gets its own text field/, 'write-in blanks get a text field'],
    [/Use "radio", not "selectboxes", for choices that exclude each other/, 'radio for exclusive choices'],
    [/Yes \/ No, Yes \/ Not Applicable/, 'Yes / Not Applicable example'],
    [/"skippedRegions": \[ \{ "page": 1, "description": "", "reason": "" \} \]/, 'skippedRegions in the envelope'],
    [/Anything you intentionally leave out must be listed in "skippedRegions"/, 'skippedRegions rule'],
    [/office-use-only or staff-only blocks/, 'office-use blocks'],
  ].forEach(([re, what]) => assert.match(c, re, `missing rule: ${what}`));
  assert.match(V2.REPAIR_PROMPT, /skippedRegions/);
  assert.strictEqual(V2.emitsSkippedRegions, true);
});

test('the current prompt document names the version, links the archive and states the changes', () => {
  const doc = readLF('..', 'prompts', '05-form-ingestion.md');
  assert.match(doc, /Prompt version:\*\* `ff-0\.2\.0` \(current\)/);
  assert.match(doc, /archive\/05-form-ingestion\.ff-0\.1\.0\.md/);
  assert.match(doc, /What changed from ff-0\.1\.0/);
});

const envelopeModel = (extra = {}) => {
  const calls = [];
  const fn = async (req) => { calls.push(req); return { content: JSON.stringify({ definition: GOLD, fields: [], ...extra }), usage: {}, mode: 'json' }; };
  fn.calls = calls;
  return fn;
};

test('runIngestion: the default sends ff-0.2.0, and promptVersion ff-0.1.0 sends exactly the old prompts and ignores skippedRegions', async () => {
  const skipped = [{ page: 1, description: 'FOR OFFICE USE ONLY', reason: 'office-use block' }];
  const m2 = envelopeModel({ skippedRegions: skipped });
  const r2 = await fi.runIngestion(SAMPLE_PDF, { callModel: m2 });
  assert.ok(m2.calls[0].text.startsWith(V2.CONTRACT_PROMPT)); assert.strictEqual(r2.usage.promptVersion, 'ff-0.2.0');
  assert.deepStrictEqual(r2.skippedRegions, skipped);

  const m1 = envelopeModel({ skippedRegions: skipped });
  const r1 = await fi.runIngestion(SAMPLE_PDF, { callModel: m1, promptVersion: 'ff-0.1.0' });
  assert.ok(m1.calls[0].text.startsWith(V1.CONTRACT_PROMPT)); assert.strictEqual(m1.calls[0].system, V1.SYSTEM_PROMPT);
  assert.strictEqual(r1.usage.promptVersion, 'ff-0.1.0');
  assert.deepStrictEqual(r1.skippedRegions, [], 'ff-0.1.0 has no skippedRegions');

  await assert.rejects(fi.runIngestion(SAMPLE_PDF, { callModel: m1, promptVersion: 'nope' }), /Unknown prompt version/);
});

test('skippedRegions: cleaned, shown in the result, merged across chunks, kept through a model repair pass', async () => {
  assert.deepStrictEqual(fi.cleanSkipped([{ page: '2', description: ' Office use ', reason: 'staff only' }, { description: '' }, null, { page: 'x', description: 'Footer' }]),
    [{ page: 2, description: 'Office use', reason: 'staff only' }, { page: null, description: 'Footer', reason: '' }]);
  assert.deepStrictEqual(fi.cleanSkipped('not a list'), []);

  // a 7-page PDF = 2 chunks; the model reports one region per chunk plus the same footer twice
  const doc = await PDFDocument.create();
  for (let i = 0; i < 7; i += 1) doc.addPage().drawText(`Page ${i + 1} of a long blank form with plenty of printed text so it counts as a text layer`, { x: 20, y: 700 });
  const buf = Buffer.from(await doc.save({ useObjectStreams: false }));
  const model = async (req) => {
    const from = Number((req.text.match(/pages (\d+) to/) || [0, 1])[1]);
    return { content: JSON.stringify({ definition: { components: [{ type: 'textfield', key: `f${from}`, label: 'Field', input: true }] }, fields: [], skippedRegions: [{ page: from, description: `Office use block ${from}`, reason: 'office-use' }, { page: 1, description: 'Footer', reason: 'running header/footer' }] }), usage: {}, mode: 'json' };
  };
  const r = await fi.runIngestion(buf, { callModel: model });
  assert.deepStrictEqual(r.skippedRegions.map((x) => x.description), ['Office use block 1', 'Footer', 'Office use block 6']);

  // repair pass: first answer is invalid (radio without options), the corrected answer omits skippedRegions -> the first list is kept
  let n = 0;
  const repairing = async () => {
    n += 1;
    const comp = n === 1 ? { type: 'radio', key: 'r', label: 'Pick', input: true, values: [] } : { type: 'radio', key: 'r', label: 'Pick', input: true, values: [{ label: 'A', value: 'a' }, { label: 'B', value: 'b' }] };
    return { content: JSON.stringify({ definition: { components: [comp] }, fields: [], ...(n === 1 ? { skippedRegions: [{ page: 1, description: 'Stamp box', reason: 'office-use' }] } : {}) }), usage: {}, mode: 'json' };
  };
  const rr = await fi.runIngestion(SAMPLE_PDF, { callModel: repairing });
  assert.strictEqual(n, 2);
  assert.deepStrictEqual(rr.skippedRegions.map((x) => x.description), ['Stamp box']);
});
