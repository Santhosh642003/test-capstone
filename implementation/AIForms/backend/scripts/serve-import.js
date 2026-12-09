// LOCAL DEV SERVER for the demo UI's "live import" mode: serves ONLY the import routes (POST / and GET /:jobId under
// /api/fieldworker/task_form/import) so the front end can send a real PDF to the real Azure OpenAI model without sign-in and
// without a database.
//   npm run serve:import          # then, in frontend/:  npm run start:live
// Needs FOUNDRY_API_KEY + FOUNDRY_URL (+ optional FOUNDRY_LLM_MODEL) and FW_ENV=dev (or test) in .env.
// Safety: binds to 127.0.0.1 only; default port 4100 (PORT overrides); browser calls allowed only from http://localhost:3000 and
// http://127.0.0.1:3000 (a request from any other Origin is refused); uses the dev-only auth bypass for THIS process only and
// refuses to start when NODE_ENV=production or FW_ENV=prod/unset; publish and pack routes are not mounted; no SQL and no blob
// storage (the PDF is never stored). Never prints the key.
process.env.FW_LOGGING_METHOD = 'console'; // never upload/delete anything in the log container
const path = require('path');
const http = require('http');

const ALLOWED_ORIGINS = ['http://localhost:3000', 'http://127.0.0.1:3000'];
const DEFAULT_PORT = 4100;
const HOST = '127.0.0.1';
const BASE_PATH = '/api/fieldworker/task_form/import';
const BANNER = 'LOCAL DEV SERVER: the import API is running with the AUTH BYPASS ON, bound to 127.0.0.1 only, with no SQL and no stored PDFs. Never run it in a shared or deployed environment.';

/** null when it is safe to start, otherwise the reason it must not. */
const refusalReason = (env = process.env) => (
  env.NODE_ENV === 'production' || !env.FW_ENV || env.FW_ENV === 'prod'
    ? 'the dev auth bypass is refused when NODE_ENV=production or FW_ENV is prod/unset. Set FW_ENV=dev in .env.'
    : null
);

const parsePort = (value) => {
  if (value === undefined || value === '') return DEFAULT_PORT;
  const n = Number(value);
  if (!Number.isInteger(n) || n < 0 || n > 65535) throw new Error(`PORT must be an integer from 0 to 65535 (got "${value}").`);
  return n;
};

/**
 * Builds the express app and starts it on 127.0.0.1. Resolves { server, port }. Rejects (and starts nothing) in production.
 * options.callModel replaces the Azure call (tests); options.port overrides PORT.
 */
const startLiveImportServer = async (options = {}) => {
  const why = refusalReason();
  if (why) throw new Error(`NOT STARTED: ${why}`);
  const port = parsePort(options.port !== undefined ? options.port : process.env.PORT);
  // This local process only. Must be set before the handlers are loaded. The bypass identity is a fixed MIS administrator: with no
  // MIS_COMPANY_ID configured it would never match the MIS-admin check, so this process (and only this one) defaults it.
  process.env.DEV_AUTH_BYPASS = 'true';
  if (!process.env.MIS_COMPANY_ID) process.env.MIS_COMPANY_ID = '2000';

  const express = require('express'); // eslint-disable-line global-require
  const cors = require('cors'); // eslint-disable-line global-require
  const multer = require('multer'); // eslint-disable-line global-require
  const importHelpers = require('../helpers/form_import'); // eslint-disable-line global-require

  importHelpers.deps.uploadSource = async () => null; // never write the PDF to blob storage
  if (options.callModel) importHelpers.deps.callModel = options.callModel;

  const upload = multer({ limits: { fileSize: 20 * 1024 * 1024 } }).single('file');
  const uploadFile = (req, res, next) => upload(req, res, (err) => (err ? res.status(413).json({ message: 'File is larger than 20 MB.' }) : next()));
  const misOnly = [importHelpers.requireMisIdentity, importHelpers.requireMisAdmin];

  // Only these two routes exist. There is deliberately no publish, no pack route and no health route.
  const router = express.Router();
  router.route('/').post(misOnly, uploadFile, importHelpers.postImport);
  router.route('/:jobId').get(misOnly, importHelpers.getImportJob);

  const app = express();
  app.disable('x-powered-by');
  // A browser page on any other origin must not be able to start imports (a multipart POST is a "simple" request the server would
  // otherwise run even if the page cannot read the answer). Requests with no Origin (curl, scripts) are allowed.
  app.use((req, res, next) => (req.headers.origin && !ALLOWED_ORIGINS.includes(req.headers.origin)
    ? res.status(403).json({ message: 'Origin not allowed. This local server only accepts http://localhost:3000 and http://127.0.0.1:3000.' })
    : next()));
  app.use(cors({ origin: ALLOWED_ORIGINS }));
  app.use(BASE_PATH, router);

  const server = http.createServer(app);
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, HOST, resolve);
  });
  return { server, port: server.address().port, app };
};

module.exports = { startLiveImportServer, refusalReason, parsePort, ALLOWED_ORIGINS, DEFAULT_PORT, HOST, BASE_PATH, BANNER };

if (require.main === module) {
  require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
  const why = refusalReason();
  if (why) { console.log(`NOT STARTED: ${why}`); process.exit(2); }
  const missing = ['FOUNDRY_API_KEY', 'FOUNDRY_URL'].filter((n) => !process.env[n] || /^<.*>$/.test(process.env[n]));
  if (missing.length) { console.log(`NOT STARTED: missing ${missing.join(', ')}. Run "npm run check:env".`); process.exit(2); }
  startLiveImportServer().then(({ port }) => {
    let host = '(unknown)';
    try { host = new URL(process.env.FOUNDRY_URL).host; } catch (e) { /* keep placeholder */ }
    console.log(BANNER);
    console.log(`  http://${HOST}:${port}${BASE_PATH}  (model deployment ${process.env.FOUNDRY_LLM_MODEL || 'gpt-4.1'} at ${host}). Ctrl+C to stop.`);
  }).catch((e) => {
    console.log(e.code === 'EADDRINUSE'
      ? `NOT STARTED: port ${process.env.PORT || DEFAULT_PORT} is already in use. Stop the other process or set PORT=<free port> (and REACT_APP_LIVE_IMPORT_URL to match).`
      : (/^NOT STARTED/.test(e.message) ? e.message : `NOT STARTED: ${e.message}`));
    process.exit(1);
  });
}
