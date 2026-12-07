'use strict';
// Guards against reintroducing the logging credential in tracked source.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '..', 'logger.js'), 'utf8');
test('New Relic ingestion credential comes from environment, not a literal', () => {
  assert.match(source, /process\.env\.NEW_RELIC_LICENSE_KEY/);
  assert.doesNotMatch(source, /new NewRelicLogger\(\s*['"][^'"]+['"]\s*\)/);
});
test('external logging transport is disabled if credential is missing', () => {
  assert.match(source, /addLog:\s*\(\)\s*=>\s*\{\}/);
  assert.match(source, /flushLogs:\s*async\s*\(\)\s*=>\s*\{\}/);
});
