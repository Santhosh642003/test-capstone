# eval/

Evaluation inputs and outputs for the form-ingestion pipeline. Read `../FORM_INGESTION.md` first for the current state.

## What is here
- `pdfs/` blank PDFs. `gold/` hand-checked answers with the same base name (compact format or a full Form.io definition). `split.json` says which forms are tuning forms.
- `drafts/` saved model drafts from the first real runs (input for seeding gold files).
- `replay/` saved model replies for `npm run eval:forms -- --replay`. A replay score checks the harness, **not** the model.
- `results/compare.md`, `results/ff-0.1.0/*.json`, `results/ff-0.2.0/*.json`: real-model output of `smoke:model --runs 3 --out` for the three public forms (NJ A7UIR, Indiana 51041, Texas H1700-3) under each prompt version, and the before/after table made from them. `results/<promptVersion>[-<set>][-replay].md` is written by `eval:forms`; `results/ff-0.1.0-replay.md` is the first harness check and must not be overwritten.

## What the results do and do not show
- Real-model results cover **three public forms**, 3 runs each, per prompt version. They count flags, invented options, labels not found in the PDF text, dropped blocks, skipped regions and label stability between runs. They are not accuracy scores.
- **No gold-based accuracy (recall, precision, type, option, required) is reported for any real form.** The gold tooling below exists, but the gold files for the real forms were not completed and reviewed. The only gold file present is the fictional `sample-isp-intake`.
- Seeded gold is the model's own answer until a person has corrected it against the PDF, so scores against an unreviewed seed mostly measure agreement with the model.
- `compare.md` counts for flagged fields and repeated labels were recorded before the section-aware repeated-label rule (a repeated label is flagged only inside the same panel or table, or with no section context); they were not re-recorded.

## Commands (run from `backend/`)
| Command | Purpose and flags |
|---|---|
| `npm run smoke:model -- [pdf]` | Real model calls through the pipeline. `--runs N` (2–10 runs on one PDF, compares labels between runs), `--out <file.json>` (draft, manifest, checks, skipped regions; no secrets), `--prompt <version>` (e.g. `ff-0.1.0`), `--text-only`, `--allow-chunking`. |
| `npm run compare:prompts -- --before <file or dir> --after <file or dir> [--md out.md]` | Before/after table from two sets of `--runs --out` files. Reads files only; run both versions on the same checkout of the code. |
| `npm run eval:forms [-- flags]` | Scores every form that has a PDF and a gold file. `--set tuning\|holdout\|all` (tuning forms are listed in `split.json`; holdout is every other form with a PDF and a gold file; never tune the prompt on holdout), `--runs N` (1–10, cells show mean [min–max]), `--prompt <version>`, `--only <name>`, `--replay`, `--root <dir>` (another eval folder). The results file states prompt version, date, set, number of forms and runs, and whether the gold was reviewed. Per form it reports recall (and recall excluding office-use fields), precision, type, option and required accuracy. |
| `npm run gold:seed -- <draft.json>` | Writes `gold/<name>.json` from a draft. `--name <form>`, `--run <n>` (which run of a combined file), `--gold-dir <dir>`, `--force` (without it an existing file is never overwritten). |
| `npm run gold:check [-- <form>…]` | Validates gold files. `--gold-dir <dir>`, `--require-reviewed` (an unreviewed seed is then an error). |
| `node scripts/secretScan.js` | Lists hardcoded key-like values (file, line, name, length; never the value). The same scan runs in `npm test`. |

## Making a gold file
Seed from a draft, correct every entry against the PDF following `GOLD_CONVENTIONS.md` (role prefixes on repeated labels, code legends as select options, write-ins as an option plus a text field, static text as content blocks, office-use blocks included and flagged, signatures and dates), run `gold:check`, and only then set `source.reviewed` to true. n is small: treat any score from a handful of forms as indicative.
