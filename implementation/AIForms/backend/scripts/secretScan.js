// Finds hardcoded credentials in source files. Pure functions plus a file walker; used by test/noHardcodedSecrets.test.js
// and runnable on its own:  node scripts/secretScan.js   (exit 1 if anything is found). Never prints a value: only file, line,
// variable name, rule and length.
//
// Rule A: an identifier whose name contains KEY, SECRET, TOKEN or PWD assigned (= or :) a quoted, key-like literal.
// Rule B: any quoted 32+ character letters-and-digits literal with no separators (hex or base64 shaped), whatever it is
//         assigned to or passed into, because a key handed straight to a constructor has no telling variable name.
// Key-like = at least 20 characters with at least one letter and one digit. Not flagged: UUIDs (identifiers, not secrets),
// URLs, <placeholders>, environment reads, and fake test keys that say so by containing "not-real".
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const SOURCE_EXT = new Set(['.js', '.jsx', '.ts', '.tsx', '.mjs', '.cjs', '.sh', '.yml', '.yaml', '.sql', '.json', '.md', '.html', '.example']);
const SKIP_FILES = new Set(['package-lock.json']);
const SKIP_DIRS = new Set(['node_modules', 'build', 'dist', '.git', 'logs', 'coverage']);

const NAME_RE = /(KEY|SECRET|TOKEN|PWD)/i;
const RULE_A = /([A-Za-z_][A-Za-z0-9_]*)['"]?\s*[:=]\s*(['"`])([A-Za-z0-9+/=_.-]{20,})\2/g;
const RULE_B = /(['"`])([A-Za-z0-9+/=]{32,})\1/g;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const keyLike = (v) => /[A-Za-z]/.test(v) && /[0-9]/.test(v) && !UUID.test(v) && !v.includes('://') && !/not-real/i.test(v);

/** Findings for one file's text: [{ file, line, rule, name, length }] (no values). */
const scanText = (text, file = '(text)') => {
  const out = [];
  text.split('\n').forEach((line, i) => {
    const seen = new Set();
    for (const m of line.matchAll(RULE_A)) {
      if (NAME_RE.test(m[1]) && keyLike(m[3])) { out.push({ file, line: i + 1, rule: 'A', name: m[1], length: m[3].length }); seen.add(m[3]); }
    }
    for (const m of line.matchAll(RULE_B)) {
      if (!seen.has(m[2]) && keyLike(m[2])) out.push({ file, line: i + 1, rule: 'B', name: '(literal)', length: m[2].length });
    }
  });
  return out;
};

const isSource = (f) => !SKIP_FILES.has(path.basename(f)) && (SOURCE_EXT.has(path.extname(f)) || path.basename(f).endsWith('.env.example'));

/** Tracked files when in a git checkout (so ignored files such as .env are never read); otherwise a directory walk. */
const listFiles = (root) => {
  try {
    const out = execFileSync('git', ['ls-files', '-z'], { cwd: root, stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 * 1024 * 1024 }).toString();
    const files = out.split('\0').filter(Boolean);
    if (files.length) return files.filter(isSource);
  } catch (e) { /* not a git checkout: walk below */ }
  const found = [];
  const walk = (dir) => {
    fs.readdirSync(dir, { withFileTypes: true }).forEach((d) => {
      if (d.isDirectory()) { if (!SKIP_DIRS.has(d.name)) walk(path.join(dir, d.name)); } else {
        const rel = path.relative(root, path.join(dir, d.name));
        if (isSource(rel)) found.push(rel);
      }
    });
  };
  walk(root);
  return found;
};

/** The folder to scan: the folder holding backend/ and frontend/ when they sit side by side (the project's own tree, even when it is
 * a sub-folder of a larger repository, so unrelated documents elsewhere in that repository are not scanned); otherwise the git
 * repo root, otherwise backend itself. */
const projectRoot = (backendDir) => {
  const parent = path.dirname(backendDir);
  if (fs.existsSync(path.join(parent, 'frontend'))) return parent;
  try { return execFileSync('git', ['rev-parse', '--show-toplevel'], { cwd: backendDir, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch (e) { /* not git */ }
  return backendDir;
};

const scanTree = (root) => listFiles(root).flatMap((rel) => {
  let text;
  try { text = fs.readFileSync(path.join(root, rel), 'utf8'); } catch (e) { return []; }
  return scanText(text, rel.split(path.sep).join('/'));
});

module.exports = { scanText, scanTree, listFiles, projectRoot, keyLike };

if (require.main === module) {
  const root = projectRoot(path.join(__dirname, '..'));
  const findings = scanTree(root);
  findings.forEach((f) => console.log(`${f.file}:${f.line}  rule ${f.rule}  ${f.name}  (${f.length} characters)`));
  console.log(findings.length ? `\n${findings.length} credential-looking value(s). Values are not printed.` : 'No credential-looking values found.');
  process.exit(findings.length ? 1 : 0);
}
