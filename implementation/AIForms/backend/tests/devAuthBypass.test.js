
// DEV_AUTH_BYPASS: works in local dev, is REFUSED in production,
// and never replaces the real authentication check when it is off.

process.env.FW_LOGGING_METHOD = 'console';
process.env.FW_ENV = 'dev';
// Synthetic MIS company ID for isolated unit tests only.
process.env.MIS_COMPANY_ID = '2000';

const test = require('node:test');
const assert = require('node:assert');
const Module = require('module');
const path = require('path');

const FORM_IMPORT = require.resolve('../helpers/form_import');
const HELPERS_DIR = path.resolve(__dirname, '../helpers');

const origLoad = Module._load;
let msalCalls = 0;

// Mock only FieldWorker's logger.
// This prevents unit tests from initializing Azure Blob Storage.
const mockLogger = {
  trace() {},
  debug() {},
  info() {},
  warn() {},
  error() {},
  fatal() {},
};

Module._load = function (request, parent, ...rest) {
  const parentFile = parent?.filename || '';

  // Only intercept imports originating from FieldWorker's helpers.
  // Do not interfere with logger.js files inside node_modules.
  const isFieldworkerHelper =
    parentFile.startsWith(HELPERS_DIR + path.sep);

  // FieldWorker application logger
  if (isFieldworkerHelper && request === '../logger') {
    return {
      defaultLogger: mockLogger,
    };
  }

  // FieldWorker request-context logger
  if (isFieldworkerHelper && request === '../loggerContext') {
    return {
      getCurrentRequestLogger: () => mockLogger,
    };
  }

  // Mock MSAL authentication.
  // Verify that the normal authentication middleware is called
  // when development bypass is disabled.
  if (
    /helpers[/\\]msalAuth(\.js)?$/.test(request) ||
    /^\.\/msalAuth(\.js)?$/.test(request)
  ) {
    return {
      requireMsalIdentity: (req, res, next) => {
        msalCalls += 1;
        next();
      },
    };
  }

  // Import endpoints should not initialize SQL during these tests.
  if (/models[/\\]indexSQL(\.js)?$/.test(request)) {
    throw new Error(
      'SQL layer must not be loaded by the import path'
    );
  }

  return origLoad.call(this, request, parent, ...rest);
};

// Reload the import helper with controlled environment settings.
const loadFresh = (env) => {
  const saved = {};

  Object.keys(env).forEach((key) => {
    saved[key] = process.env[key];

    if (env[key] === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = env[key];
    }
  });

  delete require.cache[FORM_IMPORT];

  try {
    return require('../helpers/form_import');
  } finally {
    Object.keys(saved).forEach((key) => {
      if (saved[key] === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = saved[key];
      }
    });
  }
};

// Minimal Express response mock.
const mkRes = () => {
  const response = {
    headers: {},
    set(key, value) {
      response.headers[key] = value;
      return response;
    },
  };

  return response;
};

// TEST 1: Development bypass must use the fixed MIS identity,
// set the bypass header, and avoid calling real MSAL authentication.
test(
  'bypass ON in dev: fixed MIS-admin identity, flagged response header, real token check not called',
  () => {
    const m = loadFresh({
      DEV_AUTH_BYPASS: 'true',
      NODE_ENV: undefined,
    });

    assert.strictEqual(m.DEV_AUTH_BYPASS, true);

    const req = {};
    const res = mkRes();
    let nexted = false;

    m.requireMisIdentity(req, res, () => {
      nexted = true;
    });

    assert.ok(nexted);
    assert.strictEqual(req.callerIdentity.companyId, 2000);
    assert.ok(req.callerIdentity.employeeId > 0);

    assert.strictEqual(
      res.headers['X-Dev-Auth-Bypass'],
      'true'
    );

    assert.strictEqual(msalCalls, 0);

    // A caller from a different company must still be rejected.
    const denied = {
      code: 200,

      status(code) {
        denied.code = code;
        return denied;
      },

      json() {
        return denied;
      },
    };

    m.requireMisAdmin(
      {
        callerIdentity: {
          companyId: 55,
          employeeId: 1,
        },
      },
      denied,
      () => assert.fail('must not pass')
    );

    assert.strictEqual(denied.code, 403);
  }
);

// TEST 2: Development authentication bypass must be refused
// when the application runs in production mode.
test(
  'bypass is REFUSED when NODE_ENV=production',
  () => {
    assert.throws(
      () =>
        loadFresh({
          DEV_AUTH_BYPASS: 'true',
          NODE_ENV: 'production',
        }),
      /DEV_AUTH_BYPASS=true is not allowed/
    );
  }
);

// TEST 3: With development bypass disabled,
// the real MSAL middleware must be invoked.
test(
  'bypass OFF (or any value other than "true"): the real MSAL check is used and no identity is invented',
  () => {
    for (const value of [
      undefined,
      'false',
      '1',
      'yes',
    ]) {
      const m = loadFresh({
        DEV_AUTH_BYPASS: value,
        NODE_ENV: undefined,
      });

      assert.strictEqual(m.DEV_AUTH_BYPASS, false);

      const before = msalCalls;
      const req = {};

      m.requireMisIdentity(req, mkRes(), () => {});

      assert.strictEqual(msalCalls, before + 1);
      assert.strictEqual(req.callerIdentity, undefined);
    }
  }
);

// Restore Node's normal module loader after these tests.
test.after(() => {
  Module._load = origLoad;
});
test('MIS access is denied when the caller company ID is missing or invalid', () => {
  const m = loadFresh({
    DEV_AUTH_BYPASS: 'false',
    NODE_ENV: undefined,
  });

  const invalidCompanyIds = [
    undefined,
    null,
    '',
    0,
    -1,
    'invalid',
  ];

  for (const companyId of invalidCompanyIds) {
    const req = {
      callerIdentity: { companyId },
    };

    const res = {
      code: 200,
      status(code) {
        this.code = code;
        return this;
      },
      json(body) {
        this.body = body;
        return this;
      },
    };

    let authorized = false;

    m.requireMisAdmin(req, res, () => {
      authorized = true;
    });

    assert.strictEqual(authorized, false);
    assert.strictEqual(res.code, 403);
  }
});