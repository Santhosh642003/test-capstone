// Fails if any tracked source file hardcodes a key-like value. Failures name file, line, variable and length, never the value.
// No allowlist: a real finding is fixed (read it from an environment variable) or, for a deliberately fake test key, made to
// contain "not-real". See scripts/secretScan.js for the exact rules.
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { scanText, scanTree, listFiles, projectRoot } = require('../scripts/secretScan');

// built at run time so this file does not itself contain a key-like literal (the scan would flag it once tracked)
const HEX64 = 'a1b2c3d4e5f60718'.repeat(4);

test('no tracked source file hardcodes a key-like value', () => {
  const root = projectRoot(path.join(__dirname, '..'));
  assert.ok(listFiles(root).length > 50, 'the scan must actually see the source tree');
  const findings = scanTree(root);
  const report = findings.map((f) => `${f.file}:${f.line}  rule ${f.rule}  ${f.name}  (${f.length} characters)`).join('\n');
  assert.deepStrictEqual(findings, [], `Hardcoded credential-looking values (read them from environment variables instead):\n${report}`);
});

test('scanner: flags a long literal assigned to a KEY / SECRET / TOKEN / PWD variable', () => {
  const hits = (code) => scanText(code, 'x.js');
  assert.strictEqual(hits(`const METABASE_SECRET_KEY = "${HEX64}";`).length >= 1, true);
  assert.strictEqual(hits(`const apiToken = '${HEX64.slice(0, 40)}'`)[0].name, 'apiToken');
  assert.strictEqual(hits(`db_PWD: "${HEX64.slice(0, 24)}",`)[0].rule, 'A');
  assert.strictEqual(hits(`{ "accessKey": "${HEX64.slice(0, 30)}" }`)[0].name, 'accessKey'); // JSON property
  assert.strictEqual(hits(`const client = new NewRelicLogger('${HEX64.slice(0, 40)}');`)[0].rule, 'B'); // no telling variable name
});

test('scanner: never reports the value, only file, line, variable and length', () => {
  const [f] = scanText(`\n\nconst SECRET_KEY = '${HEX64}';`, 'a/b.js');
  assert.deepStrictEqual(Object.keys(f).sort(), ['file', 'length', 'line', 'name', 'rule']);
  assert.strictEqual(f.line, 3); assert.strictEqual(f.length, 64);
  assert.ok(!JSON.stringify(f).includes(HEX64.slice(0, 12)));
});

test('scanner: leaves alone placeholders, env reads, UUIDs, URLs, fake test keys and ordinary words', () => {
  const clean = [
    'const KEY = process.env.SOME_KEY;',
    "const TOKEN = '<your-token-here>';",
    "const CLIENT_KEY = '3f2a9c1e-5b7d-4e8a-9c21-7d4e5f6a8b90';", // a UUID is an identifier
    "const KEY_URL = 'https://example.com/path/with/a/long/segment12345';",
    "const KEY = 'unit-test-key-0123456789abcdef-not-real';", // deliberately fake, says so
    "const apiKey = 'additionalNotesAboutSupportNeeds';", // long but letters only
    "key: 'sectionAIndividualInformation',",
    "const sql = 'SELECT * FROM customers WHERE company_id = @companyId';",
    "const GUID = '3f2a9c1e-5b7d-4e8a-9c21-7d4e5f6a8b90';",
    "const label = 'a_long_snake_case_identifier_with_numbers_2024';",
  ].join('\n');
  assert.deepStrictEqual(scanText(clean, 'ok.js'), []);
});
