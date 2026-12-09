// Tuning vs holdout split for the eval harness. Pure: no files, no environment.
//
// eval/split.json:  { "tuning": ["h1700-3", "51041", "A7UIR"], "holdout": "*" }
//   tuning  = forms used to iterate on the prompt;   holdout = "*" means every OTHER form that has a PDF and a gold file
//             (a list of names is accepted too). Never tune the prompt on a holdout form: its score is the check on tuning.
const SETS = ['tuning', 'holdout', 'all'];

/**
 * @param {{pdfs: Set<string>|string[], golds: Set<string>|string[]}} have names found in eval/pdfs and eval/gold
 * @param {{tuning?: string[], holdout?: string[]|'*'}|null} split parsed eval/split.json (null when there is none)
 * @param {'tuning'|'holdout'|'all'} set
 * @returns {{ selected: string[], tuning: string[], holdout: string[], unavailable: {name, set, reason}[], problems: string[] }}
 */
const resolveSets = (have, split, set = 'all') => {
  const pdfs = new Set(have.pdfs); const golds = new Set(have.golds);
  const available = [...pdfs].filter((n) => golds.has(n)).sort();
  const problems = [];
  if (!SETS.includes(set)) problems.push(`--set must be one of ${SETS.join(', ')} (got "${set}").`);
  const tuningNames = split && Array.isArray(split.tuning) ? split.tuning : [];
  const holdoutSpec = split && split.holdout !== undefined ? split.holdout : '*';
  if (split && !Array.isArray(split.tuning)) problems.push('eval/split.json needs "tuning": [form names].');
  if (holdoutSpec !== '*' && !Array.isArray(holdoutSpec)) problems.push('eval/split.json "holdout" must be "*" or a list of form names.');
  const overlap = Array.isArray(holdoutSpec) ? holdoutSpec.filter((n) => tuningNames.includes(n)) : [];
  if (overlap.length) problems.push(`In both tuning and holdout: ${overlap.join(', ')}. A form must be in only one.`);

  const holdoutNames = holdoutSpec === '*' ? available.filter((n) => !tuningNames.includes(n)) : (Array.isArray(holdoutSpec) ? holdoutSpec : []);
  const unavailable = [];
  const why = (n) => (!pdfs.has(n) && !golds.has(n) ? 'no PDF and no gold file' : (!pdfs.has(n) ? 'no PDF in eval/pdfs' : 'no gold file in eval/gold'));
  const keep = (names, label) => names.filter((n) => { if (available.includes(n)) return true; unavailable.push({ name: n, set: label, reason: why(n) }); return false; });
  const tuning = keep(tuningNames, 'tuning');
  const holdout = keep(holdoutNames, 'holdout');
  // with no split file every form is simply "all"; the sets stay empty
  const selected = set === 'tuning' ? tuning : set === 'holdout' ? holdout : available;
  const setOf = (n) => (tuning.includes(n) ? 'tuning' : holdout.includes(n) ? 'holdout' : 'unassigned');
  return { selected, tuning, holdout, unavailable, problems, setOf };
};

module.exports = { resolveSets, SETS };
