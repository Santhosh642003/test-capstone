// Before / after table for two prompt versions, from the combined files written by `smoke:model --runs N --out <file>`.
//
//   # same PDF, same code, two prompt versions (each run is N real model calls):
//   npm run smoke:model -- eval/pdfs/A7UIR.pdf --prompt ff-0.1.0 --runs 3 --out eval/results/ff-0.1.0/A7UIR.json
//   npm run smoke:model -- eval/pdfs/A7UIR.pdf --prompt ff-0.2.0 --runs 3 --out eval/results/ff-0.2.0/A7UIR.json
//   node scripts/compare-prompt-versions.js --before eval/results/ff-0.1.0 --after eval/results/ff-0.2.0 [--md eval/results/compare.md]
//
// --before / --after take two files or two folders (files are paired by name). Both versions must be run with the SAME checkout of
// this code, so the deterministic checks and flag rules are identical. Reads files only: no network, no model, no environment.
const fs = require('fs');
const path = require('path');

const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const fmt = (xs, digits = 1) => {
  const v = xs.filter((x) => x !== null && x !== undefined);
  if (!v.length) return 'n/a';
  const m = mean(v); const lo = Math.min(...v); const hi = Math.max(...v);
  return lo === hi ? `${+m.toFixed(digits)}` : `${+m.toFixed(digits)} (${lo}–${hi})`;
};

// metric: [label, extractor(run) -> number|null, direction]. direction: -1 lower is better, 0 reported but not scored.
const METRICS = [
  ['Field count', (r) => r.fieldCount, 0],
  ['Flagged fields', (r) => r.flaggedCount, -1],
  ['Invented options (not in PDF text)', (r) => r.inventedOptions, -1],
  ['Field labels not in PDF text', (r) => r.labelsNotFound, -1],
  ['Repeated-label fields', (r) => r.repeatedLabels, -1],
  ['Dropped blocks (heuristic)', (r) => r.droppedBlocks, -1],
  ['Skipped regions listed', (r) => r.skippedRegions, 0],
];
const COUNT_TOLERANCE = 0.5; // a difference smaller than this (in the means) counts as "same"
const OVERLAP_TOLERANCE = 0.05;

const load = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const okRuns = (doc) => (doc.perRun || []).filter((r) => r.ok);

const compareForm = (before, after) => {
  const rows = [];
  METRICS.forEach(([label, get, dir]) => {
    const b = okRuns(before).map(get); const a = okRuns(after).map(get);
    const mb = mean(b.filter((x) => x !== null && x !== undefined)); const ma = mean(a.filter((x) => x !== null && x !== undefined));
    let verdict = 'not scored';
    if (dir !== 0) {
      if (mb === null || ma === null) verdict = 'n/a';
      else if (Math.abs(ma - mb) < COUNT_TOLERANCE) verdict = 'same';
      else verdict = ma < mb ? 'better' : 'worse';
    }
    rows.push({ label, before: fmt(b), after: fmt(a), verdict });
  });
  const ob = before.labelOverlapJaccard ? before.labelOverlapJaccard.mean : null;
  const oa = after.labelOverlapJaccard ? after.labelOverlapJaccard.mean : null;
  let ov = 'n/a';
  if (ob !== null && oa !== null) ov = Math.abs(oa - ob) < OVERLAP_TOLERANCE ? 'same' : (oa > ob ? 'better' : 'worse');
  rows.splice(1, 0, { label: 'Label overlap between runs (Jaccard, 1 = identical)', before: ob === null ? 'n/a' : ob.toFixed(3), after: oa === null ? 'n/a' : oa.toFixed(3), verdict: ov });
  const better = rows.filter((r) => r.verdict === 'better').length;
  const worse = rows.filter((r) => r.verdict === 'worse').length;
  const overall = better && !worse ? 'improved' : worse && !better ? 'worse' : better && worse ? 'mixed' : 'no change';
  return { rows, better, worse, overall };
};

const pairFiles = (before, after) => {
  const isDir = (p) => fs.existsSync(p) && fs.statSync(p).isDirectory();
  if (isDir(before) && isDir(after)) {
    const names = fs.readdirSync(before).filter((f) => f.endsWith('.json') && fs.existsSync(path.join(after, f)));
    return names.map((f) => ({ name: f.replace(/\.json$/, ''), before: path.join(before, f), after: path.join(after, f) }));
  }
  return [{ name: path.basename(after).replace(/\.json$/, ''), before, after }];
};

const render = (pairs) => {
  const out = [];
  const summary = [];
  pairs.forEach((p) => {
    const b = load(p.before); const a = load(p.after);
    const c = compareForm(b, a);
    summary.push({ name: p.name, ...c });
    out.push(`### ${p.name}  (before ${b.promptVersion}, ${okRuns(b).length}/${b.runsRequested || okRuns(b).length} runs · after ${a.promptVersion}, ${okRuns(a).length}/${a.runsRequested || okRuns(a).length} runs) — **${c.overall}**`);
    out.push('', '| Metric | Before | After | Verdict |', '|---|---:|---:|:-:|');
    c.rows.forEach((r) => out.push(`| ${r.label} | ${r.before} | ${r.after} | ${r.verdict} |`));
    out.push('');
  });
  out.push('## Overall');
  const by = (k) => summary.filter((s) => s.overall === k).map((s) => s.name);
  out.push(`- improved: ${by('improved').join(', ') || 'none'}`);
  out.push(`- worse: ${by('worse').join(', ') || 'none'}`);
  out.push(`- mixed (better on some metrics, worse on others): ${by('mixed').join(', ') || 'none'}`);
  out.push(`- no change: ${by('no change').join(', ') || 'none'}`);
  if ((by('improved').length || by('mixed').length) && (by('worse').length || by('mixed').length)) {
    out.push('', '**The new prompt does not help every form: see the forms listed under worse or mixed.**');
  }
  out.push('', 'Counts are means over the successful runs, with the range in brackets. Invented options, labels not in the PDF text and dropped blocks come from deterministic checks against the PDF text layer (heuristics; see helpers/pdfTextCheck.js). One run set per form is a small sample: treat differences within the range as noise.');
  return out.join('\n');
};

module.exports = { compareForm, pairFiles, render, fmt };

if (require.main === module) {
  const args = process.argv.slice(2);
  const get = (f) => (args.includes(f) ? args[args.indexOf(f) + 1] : null);
  const before = get('--before'); const after = get('--after'); const md = get('--md');
  if (!before || !after) { console.log('usage: node scripts/compare-prompt-versions.js --before <file|dir> --after <file|dir> [--md out.md]'); process.exit(2); }
  const pairs = pairFiles(before, after);
  if (!pairs.length) { console.log('No matching file names in the two folders.'); process.exit(2); }
  const text = render(pairs);
  console.log(text);
  if (md) { fs.mkdirSync(path.dirname(path.resolve(md)), { recursive: true }); fs.writeFileSync(md, `${text}\n`); }
}
