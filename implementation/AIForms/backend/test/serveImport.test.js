// scripts/serve-import.js: the local live-import server. Model stubbed: no network, no SQL, no blob storage.
process.env.FW_LOGGING_METHOD = 'console';
process.env.FW_ENV = 'dev';
delete process.env.NODE_ENV;
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const serve = require('../scripts/serve-import');

const SAMPLE_PDF = fs.readFileSync(path.join(__dirname, '..', 'eval', 'pdfs', 'sample-isp-intake.pdf'));
const IMPORT = serve.BASE_PATH;
const stubModel = async () => ({
  content: JSON.stringify({
    definition: { display: 'form', components: [{ type: 'textfield', key: 'name', label: 'Name of Individual', input: true }] },
    fields: [{ key: 'name', sourcePage: 1, confidence: 0.98, notes: '' }],
  }),
  usage: { prompt_tokens: 10, completion_tokens: 5 },
  mode: 'json',
});

let started;
const base = () => `http://127.0.0.1:${started.port}`;
const upload = (origin) => {
  const form = new FormData();
  form.append('file', new Blob([SAMPLE_PDF], { type: 'application/pdf' }), 'sample.pdf');
  return fetch(`${base()}${IMPORT}`, { method: 'POST', body: form, headers: origin ? { Origin: origin } : {} });
};

test.before(async () => { started = await serve.startLiveImportServer({ callModel: stubModel, port: 0 }); });
test.after(() => new Promise((resolve) => started.server.close(resolve)));

test('binds to 127.0.0.1 only, default port is 4100, PORT overrides', () => {
  assert.strictEqual(started.server.address().address, '127.0.0.1');
  assert.strictEqual(serve.HOST, '127.0.0.1');
  assert.strictEqual(serve.DEFAULT_PORT, 4100);
  assert.strictEqual(serve.parsePort(undefined), 4100);
  assert.strictEqual(serve.parsePort('4555'), 4555);
  assert.throws(() => serve.parsePort('abc'), /PORT must be an integer/);
  assert.throws(() => serve.parsePort('70000'), /PORT must be an integer/);
});

test('import works end to end with no sign-in (auth bypass) and a stubbed model: POST then poll', async () => {
  const res = await upload();
  assert.strictEqual(res.status, 202);
  assert.strictEqual(res.headers.get('x-dev-auth-bypass'), 'true');
  const { jobId } = await res.json();
  assert.ok(jobId);
  let job;
  for (let i = 0; i < 100; i += 1) {
    job = await (await fetch(`${base()}${IMPORT}/${jobId}`)).json();
    if (job.status !== 'running') break;
    await new Promise((r) => setTimeout(r, 100));
  }
  assert.strictEqual(job.status, 'done');
  assert.strictEqual(job.result.definition.components[0].label, 'Name of Individual');
  assert.strictEqual(job.result.fields[0].key, 'name');
});

test('only the import routes exist: publish, packs and anything else are 404', async () => {
  const hit = (method, p) => fetch(`${base()}${p}`, { method }).then((r) => r.status);
  assert.strictEqual(await hit('POST', `${IMPORT}/publish`), 404);
  assert.strictEqual(await hit('PUT', `${IMPORT}/publish`), 404);
  assert.strictEqual(await hit('GET', '/api/fieldworker/task_form/packs/admin'), 404);
  assert.strictEqual(await hit('GET', '/api/fieldworker/task_form/packs'), 404);
  assert.strictEqual(await hit('POST', '/api/fieldworker/task_form/packs/subscribed'), 404);
  assert.strictEqual(await hit('GET', '/api/fieldworker/task_form/forms'), 404);
  assert.strictEqual(await hit('GET', '/health'), 404);
  assert.strictEqual(await hit('DELETE', `${IMPORT}/abc`), 404);
  // the two real routes answer: an unknown job is a JSON 404 from the handler, an empty POST is refused by the handler
  const unknown = await fetch(`${base()}${IMPORT}/does-not-exist`);
  assert.strictEqual(unknown.status, 404);
  const router = started.app._router.stack.find((l) => l.name === 'router');
  const routes = router.handle.stack.map((l) => `${Object.keys(l.route.methods).join(',')} ${l.route.path}`).sort();
  assert.deepStrictEqual(routes, ['get /:jobId', 'post /']);
});

test('CORS: only http://localhost:3000 and http://127.0.0.1:3000 are allowed; any other browser origin is refused', async () => {
  for (const origin of ['http://localhost:3000', 'http://127.0.0.1:3000']) {
    const pre = await fetch(`${base()}${IMPORT}`, { method: 'OPTIONS', headers: { Origin: origin, 'Access-Control-Request-Method': 'POST' } });
    assert.ok(pre.status < 300, `preflight from ${origin}`);
    assert.strictEqual(pre.headers.get('access-control-allow-origin'), origin);
    const ok = await upload(origin);
    assert.strictEqual(ok.status, 202);
    assert.strictEqual(ok.headers.get('access-control-allow-origin'), origin);
  }
  for (const origin of ['http://evil.example', 'http://localhost:3001', 'https://localhost:3000', 'http://127.0.0.1:4100', 'null']) {
    const pre = await fetch(`${base()}${IMPORT}`, { method: 'OPTIONS', headers: { Origin: origin, 'Access-Control-Request-Method': 'POST' } });
    assert.strictEqual(pre.status, 403, `preflight from ${origin}`);
    assert.strictEqual(pre.headers.get('access-control-allow-origin'), null);
    const post = await upload(origin);
    assert.strictEqual(post.status, 403, `a page on ${origin} must not be able to start an import`);
    assert.strictEqual(post.headers.get('access-control-allow-origin'), null);
  }
});

test('production refusal: NODE_ENV=production, FW_ENV=prod or FW_ENV unset never start the server', async () => {
  assert.match(serve.refusalReason({ NODE_ENV: 'production', FW_ENV: 'dev' }), /refused/);
  assert.match(serve.refusalReason({ FW_ENV: 'prod' }), /refused/);
  assert.match(serve.refusalReason({}), /refused/);
  assert.strictEqual(serve.refusalReason({ FW_ENV: 'dev' }), null);
  assert.strictEqual(serve.refusalReason({ FW_ENV: 'test' }), null);
  const saved = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';
  try { await assert.rejects(serve.startLiveImportServer({ callModel: stubModel, port: 0 }), /NOT STARTED/); } finally { if (saved === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = saved; }
  // and the script itself exits non-zero with the reason, before it looks at any key or opens a port
  const run = (extra) => spawnSync(process.execPath, [path.join(__dirname, '..', 'scripts', 'serve-import.js')], {
    env: { PATH: process.env.PATH, FOUNDRY_API_KEY: 'unit-test-key-not-real', FOUNDRY_URL: 'http://127.0.0.1:9/openai/v1', PORT: '0', ...extra }, encoding: 'utf8', timeout: 30000,
  });
  for (const extra of [{ NODE_ENV: 'production', FW_ENV: 'dev' }, { FW_ENV: 'prod' }]) {
    const r = run(extra);
    assert.strictEqual(r.status, 2, JSON.stringify(extra));
    assert.match(r.stdout, /NOT STARTED: the dev auth bypass is refused/);
  }
});

test('the script prints one clear local-dev, auth-bypass banner line', () => {
  assert.match(serve.BANNER, /LOCAL DEV SERVER/);
  assert.match(serve.BANNER, /AUTH BYPASS ON/);
  assert.match(serve.BANNER, /127\.0\.0\.1/);
  assert.ok(!/\n/.test(serve.BANNER));
});

test('it never touches SQL or blob storage', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'scripts', 'serve-import.js'), 'utf8');
  assert.ok(!/indexSQL|form_packs|routes\/task_form|postPublish/.test(src.replace(/\/\/.*$/gm, '')), 'no SQL, pack or publish code is referenced');
  assert.ok(Object.keys(require.cache).every((k) => !/models[\\/]indexSQL/.test(k)), 'the SQL layer was never loaded');
});
