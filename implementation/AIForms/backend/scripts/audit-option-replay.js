'use strict';
// Audits the fixed fictional evaluation fixture. No credentials or model calls.
const fs = require('node:fs');
const path = require('node:path');
const OPTION_TYPES = new Set(['radio', 'selectboxes', 'select']);
function collectOptions(form) {
  const result = new Map();
  function walk(components) {
    for (const c of components || []) {
      if (OPTION_TYPES.has(c.type)) {
        const values = c.type === 'select' ? (c.data?.values || []) : (c.values || []);
        result.set(c.key, { label: c.label || '', values });
      }
      walk(c.components);
      for (const col of c.columns || []) walk(col.components);
    }
  }
  walk(form.components);
  return result;
}
function auditOptions(gold, generated) {
  const g = collectOptions(gold), p = collectOptions(generated);
  const errors = [];
  for (const [key, gf] of g) {
    const pf = p.get(key);
    if (!pf) { errors.push({ key, issue: 'missing-group' }); continue; }
    const expected = new Map(gf.values.map(v => [String(v.label), String(v.value)]));
    const actual = new Map(pf.values.map(v => [String(v.label), String(v.value)]));
    for (const [label, value] of expected) {
      if (!actual.has(label)) errors.push({ key, issue: 'missing-option', label, expectedValue: value });
      else if (actual.get(label) !== value) errors.push({ key, issue: 'incorrect-value', label, expectedValue: value, actualValue: actual.get(label) });
    }
    for (const [label, value] of actual) if (!expected.has(label)) errors.push({ key, issue: 'extra-option', label, actualValue: value });
  }
  for (const key of p.keys()) if (!g.has(key)) errors.push({ key, issue: 'extra-group' });
  return { goldOptionGroups: g.size, generatedOptionGroups: p.size, issues: errors };
}
if (require.main === module) {
  const root = path.resolve(__dirname, '..');
  const gold = JSON.parse(fs.readFileSync(path.join(root, 'eval/gold/sample-isp-intake.json'), 'utf8'));
  const replay = JSON.parse(fs.readFileSync(path.join(root, 'eval/replay/sample-isp-intake.json'), 'utf8'));
  const result = auditOptions(gold, replay.definition || replay);
  console.log('# Fictional evaluation replay: option integrity audit');
  console.log('This is a saved replay, not a real-model benchmark.');
  console.log(`Option groups: ${result.generatedOptionGroups} generated vs ${result.goldOptionGroups} gold`);
  console.log(`Detected option issues: ${result.issues.length}`);
  for (const issue of result.issues) console.log(`- ${issue.key}: ${issue.issue} ${issue.label || ''} ${issue.actualValue === undefined ? '' : `(actual value: ${issue.actualValue}, expected: ${issue.expectedValue})`}`.trim());
}
module.exports = { collectOptions, auditOptions };
