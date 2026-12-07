# eval/

- `pdfs/` blank state PDFs, `gold/` hand-built Form.io definitions with the same base name.
- `results/<promptVersion>.md` — committed output of `npm run eval:forms` for that prompt version.
- `replay/` saved model replies used by `npm run eval:forms -- --replay` to test the harness without network. Replay scores are NOT model-quality results.
- Add real state PDFs + gold forms here (private folder or blob container if redistribution is restricted). One gold form (`sample-isp-intake`, the fictional demo form) is included so the harness runs out of the box.
- Each prompt version keeps its own results: `results/<promptVersion>.md` from `eval:forms` (use `-- --prompt ff-0.1.0` for an earlier version), and `results/<promptVersion>/<form>.json` from `smoke:model --runs N --out`, which `npm run compare:prompts` turns into a before/after table. `results/ff-0.1.0-replay.md` is the first version's harness check and must not be overwritten.

## Tuning vs holdout, gold files, and runs
- `split.json` lists the **tuning** forms (`h1700-3`, `51041`, `A7UIR`: iterate the prompt on these) and treats every other form that has both a PDF in `pdfs/` and a gold file in `gold/` as **holdout** (scored, never tuned on). `npm run eval:forms -- --set tuning|holdout|all`; a form listed in the split but missing its PDF or gold is reported with the reason, not skipped silently. Results go to `results/<promptVersion>[-<set>].md`.
- `npm run eval:forms -- --runs 3` calls the model 3 times per form; every metric cell then shows mean [min–max].
- Gold files are compact and hand-editable: `npm run gold:seed -- <draft.json>` writes `gold/<name>.json` from a `smoke:model --out` draft (it never overwrites an existing file without `--force`), you correct it against the PDF following `GOLD_CONVENTIONS.md`, and `npm run gold:check` validates it. Seeded gold is the model's own answer until a person has corrected it (`source.reviewed`), and the results file says so. A full Form.io definition is still accepted as a gold file (`sample-isp-intake.json`).
- `--root <dir>` runs the harness on another eval folder (same layout), which the tests use.

