'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { auditOptions } = require('../scripts/audit-option-replay');
const root = path.resolve(__dirname, '..');
const gold = JSON.parse(fs.readFileSync(path.join(root, 'eval/gold/sample-isp-intake.json')));
const replay = JSON.parse(fs.readFileSync(path.join(root, 'eval/replay/sample-isp-intake.json')));
test('option audit detects missing and incorrect choices in captured fictional replay', () => {
  const r = auditOptions(gold, replay.definition);
  assert.equal(r.goldOptionGroups, 2);
  assert.equal(r.generatedOptionGroups, 2);
  assert.equal(r.issues.filter(x => x.issue === 'missing-option').length, 5);
  assert.equal(r.issues.filter(x => x.issue === 'incorrect-value').length, 2);
  assert.equal(r.issues.length, 7);
});
test('option audit returns zero findings on identical form definitions', () => {
  assert.deepEqual(auditOptions(gold, gold).issues, []);
});
test('option audit detects invented and missing option groups', () => {
  const modified = { components: [{ type: 'radio', key: 'newChoice', label: 'New', values: [{ label: 'A', value: 'a' }] }] };
  const issues = auditOptions(gold, modified).issues;
  assert.equal(issues.filter(x => x.issue === 'missing-group').length, 2);
  assert.equal(issues.filter(x => x.issue === 'extra-group').length, 1);
});
