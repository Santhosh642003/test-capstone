// Deterministic checks against the PDF's own text layer: whole-unit label matching, repeated labels, dropped blocks.
process.env.FW_LOGGING_METHOD = 'console';
process.env.BLOB_KEY = process.env.BLOB_KEY || 'dGVzdA==';
const test = require('node:test');
const assert = require('node:assert');
const { Buffer } = require('buffer');
const { PDFDocument } = require('pdf-lib');

const T = require('../helpers/pdfTextCheck');
const { heuristicFlags } = require('../helpers/formioSubset');
const fi = require('../helpers/formIngestion');

// a text-layer PDF with the given lines per page (pdf-lib, no files)
const makePdf = async (pages) => {
  const doc = await PDFDocument.create();
  pages.forEach((lines) => { const p = doc.addPage(); lines.forEach((l, i) => p.drawText(l, { x: 40, y: 760 - i * 22, size: 11 })); });
  return Buffer.from(await doc.save({ useObjectStreams: false }));
};

test('labelUnits: whole words, case ignored, decoration stripped, inner punctuation kept', () => {
  assert.deepStrictEqual(T.labelUnits('Name of Individual *'), ['name', 'of', 'individual']);
  assert.deepStrictEqual(T.labelUnits('  (Check one):  '), ['check', 'one']);
  assert.deepStrictEqual(T.labelUnits('Family-Guardian'), ['family-guardian']);
  assert.deepStrictEqual(T.labelUnits('A+'), ['a+']);
  assert.deepStrictEqual(T.labelUnits('Provider / Agency / Facility'), ['provider/agency/facility']);
  assert.deepStrictEqual(T.labelUnits('DDD – Provider'), ['ddd', 'provider']); // a spaced dash is not a unit
  assert.deepStrictEqual(T.labelUnits('Name: ________'), ['name']);
  assert.deepStrictEqual(T.labelUnits(''), []);
});

test('containsUnits: contiguous whole units only; "Family" is not accepted because "Family-Guardian" exists; "A" is not "A+"', () => {
  const doc = T.labelUnits('Relationship: Family-Guardian Friend. Reporting Code A+ B');
  assert.strictEqual(T.containsUnits(doc, T.labelUnits('Family-Guardian')), true);
  assert.strictEqual(T.containsUnits(doc, T.labelUnits('Family')), false);
  assert.strictEqual(T.containsUnits(doc, T.labelUnits('Guardian')), false);
  assert.strictEqual(T.containsUnits(doc, T.labelUnits('A')), false);
  assert.strictEqual(T.containsUnits(doc, T.labelUnits('A+')), true);
  assert.strictEqual(T.containsUnits(doc, T.labelUnits('reporting code')), true);
  assert.strictEqual(T.containsUnits(doc, T.labelUnits('code reporting')), false); // order matters
  assert.strictEqual(T.containsUnits(doc, T.labelUnits('friend code')), false); // contiguous: "reporting" sits between
  assert.strictEqual(T.containsUnits(doc, T.labelUnits('friend reporting')), true); // adjacent once the full stop is stripped
  assert.strictEqual(T.containsUnits(doc, []), true);
});

test('checkLabels on a real text layer: flags a label or option that is not printed, as whole units', async () => {
  const pdf = await makePdf([['Relationship to individual: Family-Guardian   Friend   Neighbor', 'Reporting Code   A+   B', 'Incident Type: ________']]);
  const layer = await T.readTextLayer(pdf);
  assert.ok(layer && layer.pages.length === 1 && layer.chars > 30);
  const def = { components: [
    { type: 'radio', key: 'rel', label: 'Relationship to individual', input: true, values: [{ label: 'Family-Guardian', value: 'a' }, { label: 'Family', value: 'b' }, { label: 'Friend', value: 'c' }, { label: 'Other', value: 'd' }] },
    { type: 'radio', key: 'code', label: 'Reporting Code', input: true, values: [{ label: 'A+', value: 'a' }, { label: 'A', value: 'b' }, { label: 'B', value: 'c' }] },
    { type: 'textfield', key: 'type', label: 'Incident Type', input: true },
    { type: 'textfield', key: 'made', label: 'Staff Supervisor Name', input: true },
  ] };
  const r = T.checkLabels(def, layer);
  assert.deepStrictEqual(r.optionsNotFound.map((o) => `${o.key}:${o.option}`), ['rel:Family', 'rel:Other', 'code:A']);
  assert.deepStrictEqual(r.fieldLabelsNotFound.map((f) => f.key), ['made']);
});

test('a PDF pdf.js cannot read gives null (the checks are skipped, never failed)', async () => {
  assert.strictEqual(await T.readTextLayer(Buffer.from('%PDF-1.4 definitely not a pdf')), null);
});

test('repeated labels: EVERY occurrence is flagged, whatever the type, ignoring case, spacing and decoration', () => {
  const all = [
    { type: 'datetime', label: 'Date Signed' }, { type: 'datetime', label: 'date signed:' },
    { type: 'signature', label: 'Signature' }, { type: 'signature', label: 'Signature *' },
    { type: 'textfield', label: 'Name' }, { type: 'textfield', label: 'Name of person' },
    { type: 'checkbox', label: 'I agree' }, { type: 'textfield', label: 'I agree' },
  ];
  const flagged = all.map((c) => heuristicFlags(c, all).includes('Duplicate label'));
  assert.deepStrictEqual(flagged, [true, true, true, true, false, false, true, true]);
  assert.ok(heuristicFlags({ type: 'radio', label: 'Pick', values: [{ label: 'Yes' }, { label: 'yes ' }] }, []).includes('Duplicate option label'));
});

test('repeated labels with section context: flagged only inside the same panel or table, or with no context', () => {
  const { sectionContexts } = require('../helpers/formioSubset');
  const mk = (key, label) => ({ type: 'textfield', key, label, input: true });
  const form = { components: [
    { type: 'panel', key: 'p1', title: 'Consumer', components: [mk('n1', 'Name'), mk('d1', 'Date'), mk('d2', 'Date')] },
    { type: 'panel', key: 'p2', title: 'Reporter', components: [mk('n2', 'Name'), { type: 'datagrid', key: 'g', label: 'Contacts', components: [mk('n3', 'Name')] }] },
    mk('top1', 'Signature'), mk('top2', 'Signature'),
  ] };
  const all = [];
  const collect = (l) => l.forEach((c) => { if (c.components) collect(c.components); else all.push(c); });
  collect(form.components);
  const ctx = sectionContexts(form);
  const flagged = Object.fromEntries(all.map((c) => [c.key, heuristicFlags(c, all, ctx).includes('Duplicate label')]));
  assert.deepStrictEqual(flagged, { n1: false, d1: true, d2: true, n2: false, n3: false, top1: true, top2: true });
  assert.ok(heuristicFlags(all[0], all).includes('Duplicate label'), 'without contexts the old every-occurrence rule applies');
});

test('the manifest carries the new flags, so smoke counts them as flagged', async () => {
  const pdf = await makePdf([['Relationship: Family-Guardian   Friend', 'The incident date and the report date are both printed on this page of the form']]);
  const model = async () => ({ content: JSON.stringify({ definition: { components: [
    { type: 'radio', key: 'rel', label: 'Relationship', input: true, values: [{ label: 'Family', value: 'a' }, { label: 'Friend', value: 'b' }] },
    { type: 'textfield', key: 'a', label: 'Zebra Code', input: true }, { type: 'textfield', key: 'b', label: 'Zebra Code', input: true },
  ] }, fields: [{ key: 'rel', sourcePage: 1, confidence: 0.95 }, { key: 'a', sourcePage: 1, confidence: 0.95 }, { key: 'b', sourcePage: 1, confidence: 0.95 }] }), usage: {}, mode: 'json' });
  const r = await fi.runIngestion(pdf, { callModel: model });
  const by = (k) => r.fields.find((f) => f.key === k).flags;
  assert.deepStrictEqual(by('rel'), ['Option "Family" not found in PDF text', ...[]].filter(Boolean));
  assert.deepStrictEqual(by('a'), ['Duplicate label', 'Label not found in PDF text']);
  assert.strictEqual(r.checks.optionsNotFound.length, 1);
  assert.deepStrictEqual(r.checks.repeatedLabels, [{ label: 'Zebra Code', count: 2 }]);
});

test('droppedBlocks: printed text that nothing accounts for; headers and footers repeating across pages are ignored; skipped regions are accounted for', async () => {
  const pdf = await makePdf([
    ['Acme Form 12 - Page 1 of 2', 'Name of Individual: ________', 'FOR OFFICE USE ONLY', 'Received by clerk and stamped on arrival', 'Date received by office', 'Narrative of the events described below'],
    ['Acme Form 12 - Page 2 of 2', 'Signature of Guardian: ________', 'Retention note: keep this record for seven years'],
  ]);
  const layer = await T.readTextLayer(pdf);
  const def = { components: [
    { type: 'textfield', key: 'n', label: 'Name of Individual', input: true },
    { type: 'signature', key: 's', label: 'Signature of Guardian', input: true },
  ] };
  const dropped = T.findDroppedBlocks(layer, def, []);
  assert.deepStrictEqual(dropped.map((d) => d.page), [1, 2]);
  assert.match(dropped[0].text, /FOR OFFICE USE ONLY Received by clerk/);
  assert.match(dropped[1].text, /Retention note/);
  assert.ok(!dropped.some((d) => /Acme Form 12/.test(d.text)), 'the page header repeats, so it is not a dropped block');

  const accounted = T.findDroppedBlocks(layer, def, [{ page: 1, description: 'FOR OFFICE USE ONLY', reason: 'office-use block' }]);
  assert.deepStrictEqual(accounted.map((d) => d.page), [2], 'the office-use run is accounted for once the model lists it as skipped');
  const content = T.findDroppedBlocks(layer, { components: [...def.components, { type: 'content', key: 'c', html: '<p>Retention note: keep this record for seven years</p>' }] }, [{ page: 1, description: 'FOR OFFICE USE ONLY' }]);
  assert.deepStrictEqual(content, []);
});
