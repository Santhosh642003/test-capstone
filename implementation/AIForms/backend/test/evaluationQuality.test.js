// Adversarial evaluation cases: verify that quality scores reveal model mistakes.
// Uses synthetic mutations of the existing fictional gold form, not real-model inference.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { scoreForm } = require('../scripts/evalMetrics');

const gold = JSON.parse(fs.readFileSync(path.join(__dirname, '../eval/gold/sample-isp-intake.json'), 'utf8'));
const clone = () => JSON.parse(JSON.stringify(gold));
const walk = (components, fn) => {
  for (const c of components || []) {
    fn(c);
    walk(c.components, fn);
    for (const col of c.columns || []) walk(col.components, fn);
  }
};
const findField = (form, predicate) => {
  let found;
  walk(form.components, (c) => { if (!found && predicate(c)) found = c; });
  assert.ok(found, 'synthetic test fixture must contain target field');
  return found;
};

test('identical definition scores perfectly, including options', () => {
  const s = scoreForm(gold, gold);
  assert.equal(s.recall, 1);
  assert.equal(s.precision, 1);
  assert.equal(s.typeAccuracy, 1);
  assert.equal(s.optionAccuracy, 1);
  assert.equal(s.requiredAccuracy, 1);
  assert.equal(s.structurallyValid, true);
});

test('dropping a gold input lowers recall and identifies its label', () => {
  const generated = clone();
  let removed;
  const removeOne = (arr) => {
    for (let i = 0; i < arr.length; i++) {
      if (arr[i].type === 'textfield') {
        removed = arr[i];
        arr.splice(i, 1);
        return true;
      }
      if (Array.isArray(arr[i].components) && removeOne(arr[i].components)) return true;
    }
    return false;
  };
  assert.ok(removeOne(generated.components));
  const s = scoreForm(generated, gold);
  assert.ok(s.recall < 1);
  assert.ok(s.missing.includes(removed.label));
});

test('adding an invented field lowers precision without inflating recall', () => {
  const generated = clone();
  generated.components.push({ type: 'textfield', key: 'madeUpField', label: 'Completely Invented New Field', input: true });
  const s = scoreForm(generated, gold);
  assert.equal(s.recall, 1);
  assert.ok(s.precision < 1);
});

test('option-label corruption is detected independently of field recall', () => {
  const generated = clone();
  const f = findField(generated, (c) => Array.isArray(c.values) && c.values.length > 0);
  f.values[0].label = 'Fabricated choice';
  const s = scoreForm(generated, gold);
  assert.equal(s.recall, 1);
  assert.ok(s.optionAccuracy < 1);
});

test('required-field corruption lowers required accuracy', () => {
  const generated = clone();
  const f = findField(generated, (c) => c.input === true && c.validate && typeof c.validate.required === 'boolean');
  f.validate.required = !f.validate.required;
  const s = scoreForm(generated, gold);
  assert.ok(s.requiredAccuracy < 1);
});

test('unsupported component type fails structural validity', () => {
  const generated = clone();
  const f = findField(generated, (c) => c.type === 'textfield');
  f.type = 'invented-control-type';
  const s = scoreForm(generated, gold);
  assert.equal(s.structurallyValid, false);
});

test('an incorrect stored option value fails option accuracy even if labels match', () => {
  const generated = clone();
  const f = findField(generated, (c) => Array.isArray(c.values) && c.values.length > 0);
  f.values[0].value = 'wrongInternalValue';
  const s = scoreForm(generated, gold);
  assert.equal(s.recall, 1);
  assert.ok(s.optionAccuracy < 1, 'the option value is part of the form semantics');
});


test('duplicate stored option values fail structural validity even if every label matches', () => {
  const generated = clone();
  const choice = findField(generated, (c) => Array.isArray(c.values) && c.values.length >= 2);
  choice.values[1].value = choice.values[0].value;
  const scored = scoreForm(generated, gold);
  assert.equal(scored.structurallyValid, false);
});

test('abbreviated stored choice values are flagged for human inspection', () => {
  const { heuristicFlags } = require('../helpers/formioSubset');
  const field = { type: 'radio', key: 'needs', label: 'Support Needs',
    values: [{label: 'Mobility assistance', value: 'm'}, {label:'Personal care',value:'personalCare'}] };
  assert.ok(heuristicFlags(field, [field]).some((f) => /one-character stored value/.test(f)));
});
