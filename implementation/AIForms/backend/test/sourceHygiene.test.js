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


test('EVV API client secrets are injected through environment variables', () => {
  const configSource = fs.readFileSync(path.join(__dirname, '..', 'config.js'), 'utf8');
  assert.match(configSource, /process\.env\.EVV_API_CLIENT_SECRET_PROD/);
  assert.match(configSource, /process\.env\.EVV_API_CLIENT_SECRET_DEV/);
  // Only inspect this variable's assignment, stopping at its semicolon. Never echo config values in assertion output.
  const declaration = configSource.match(/var EVV_API_CLIENT_SECRET\s*=\s*[^;]*;/)?.[0] || '';
  assert.ok(declaration.includes('process.env.EVV_API_CLIENT_SECRET_PROD'));
  assert.ok(declaration.includes('process.env.EVV_API_CLIENT_SECRET_DEV'));
  assert.equal(/['"][A-Za-z0-9+\/=_-]{16,}['"]/.test(declaration), false, 'Literal credentials are forbidden');
});
