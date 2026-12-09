# AI form ingestion + form packs — backend (FWAPI)

Implements project 05 on the server: PDF → Form.io definition (Azure OpenAI `gpt-4.1`), reviewed and published as a community form, bundled into subscribable packs. The MIS front end (`FieldworkerMISFrontEnd`) calls these routes; with `REACT_APP_DEMO` unset it talks to them for real.

## Current state (read this first)
- **Prompt `ff-0.2.0` is current.** `ff-0.1.0` is frozen and archived (`prompts/archive/05-form-ingestion.ff-0.1.0.md`; selectable with `--prompt ff-0.1.0`). See [Prompt versions](#prompt-versions).
- **The real model has been run on three public forms only** (New Jersey DDD incident report `A7UIR`, Indiana BDDS incident report `51041`, Texas HHS form `H1700-3`), 3 runs per form per prompt version. The numbers are in [Real-model results](#real-model-results) and come only from `eval/results/`.
- **No gold-based accuracy score is reported.** Gold-scoring tooling exists (`gold:seed`, `gold:check`, `eval:forms`), but the gold files for these three forms were not completed and reviewed, so there is no recall / precision / type / option / required accuracy for any real form. The only gold file in `eval/gold` is the fictional demo form `sample-isp-intake`; its replay score is a harness check, not a model result.
- **Demo mode is simulated.** `npm run start:demo` on the front end replays saved drafts and browser storage; it is not the real model, API or database.
- **`db/mssql/002_form_packs.sql` has never been run** against any database. Pack, publish and subscribe code is tested against stubs only.

## Setup
1. **SQL** — run `db/mssql/002_form_packs.sql` against the dev APIDB (idempotent). Adds `form_pack`, `form_pack_item`, `form_pack_version`, `subscribed_pack`, `form_source`, plus `fw_forms.replaces_form_id` and `subscribed_form.pack_id` (and `form_state`/`form_sponsor` if missing). Copy it into the DB Schema project when merging.
2. **Dependencies** — `npm install` (adds `ajv`, `pdf-lib`, `pdfjs-dist`).
3. **Config** (environment / Azure app settings — never in git):

| Variable | Purpose |
|---|---|
| `FOUNDRY_API_KEY`, `FOUNDRY_LLM_MODEL` | already used by `sdr.js`; the model call fails cleanly if the key is missing |
| `BLOB_KEY` | existing storage key |
| `FORM_IMPORT_CONTAINER_NAME` | **new** — dedicated, access-restricted container for uploaded source PDFs. If unset, imports still work but the PDF is not stored (`form_source.source_blob_url` is NULL) and a warning is logged |
| `MIS_COMPANY_ID` | Required positive integer identifying the MIS company. No default is provided. If missing or invalid, MIS-only endpoints deny access. FieldWorker must confirm the correct value before enabling these endpoints.
## Endpoints (all under `/api/fieldworker/task_form`, `Authorization: Bearer <MSAL token>`)

MIS administrators only (`requireMsalIdentity` + `requireMisAdmin`):

| Method + path | Purpose |
|---|---|
| `POST /import` (multipart field `file`) | Pre-check, store PDF, start background job → `202 {jobId}`. Refusals: 413 too large, 415 not a PDF, 422 >30 pages / image-only / pre-filled fields, 429 too many running |
| `GET /import/:jobId` | `{status:'running', stage, progress}` · `{status:'done', result:{definition, fields[], problems[], usage}}` · `{status:'failed', error}`. Only the uploader can read a job |
| `POST /import/publish` | One transaction: `fw_forms` (community form, `form_state`, `form_sponsor`, `replaces_form_id`) + `form_source` (blob URL, agency, model, prompt version, company types, reviewer). Re-validates the definition server-side |
| `GET /packs/admin`, `GET /packs/admin/forms` | Packs (with items + version history) and community forms (without `json_schema`) |
| `POST /packs/admin`, `PUT /packs/admin/:id` | Create / edit; exactly one state or `null` = all states; ≥ 1 community form |
| `POST /packs/admin/:id/publish` `{notes}` | v1 on first publish; later publishes bump the version, require change notes, record `form_pack_version`, and sync subscribers in the same transaction |
| `POST /packs/admin/:id/retire`, `POST /packs/sync {pack_id}` | Hide a pack (subscribers keep their forms) / re-apply a pack to subscribers |

Company admins (`requireMsalIdentity`; the company comes from the verified token, never from the request body):

| Method + path | Purpose |
|---|---|
| `GET /packs` | Published packs, matching the company's type (`settings.feature_value='primaryBusinessType'`, 101–106) and state (`feature_id 99`) first, with `subscribed` status |
| `POST /packs/subscribed {pack_id}` | Materialises the pack's forms into `subscribed_form` (tagged `pack_id`); forms the company already holds individually are left untouched |
| `DELETE /packs/subscribed {pack_id}` | Removes only rows tagged with that pack, so individual subscriptions survive |

Subscribe/unsubscribe require `employee.emp_is_admin` to be true. **TODO:** confirm this matches the Cerbos rule the existing subscribe buttons use (FWApp) and switch to Cerbos if they differ.

Existing endpoints (`/subscribed`, `/forms`, `/form`, task-form assignment) are unchanged and keep working because pack subscriptions live in `subscribed_form`.

## Pipeline (`helpers/formIngestion.js`)
pre-check (size, PDF header, 30-page cap, refuses filled AcroForm fields, reads the PDF text layer with pdf.js; < 40 characters per page ⇒ scan) → (split into 5-page ranges when longer) → model call (`temperature 0`, JSON mode, PDF as `file` part, via `runFoundryRequest`) → parse with salvage → deterministic repair (aliases like `email`→`textfield`, `input:true`, unique camelCase keys ≤ 64) → validate (JSON Schema via `ajv` + option/duplicate checks) → **one** model repair pass if still invalid → **PDF-text checks** → manifest (model confidence/notes/page + heuristic flags). Output that cannot be repaired is returned with `problems` for the reviewer; the draft is never thrown away.

### PDF text-layer checks (`helpers/pdfTextCheck.js`, no model call)
The text pdf.js reads from the PDF is compared with the draft. Matching is by whole label unit, so "Family" does not match "Family-Guardian" and "A" does not match "A+". The result is returned as `checks` and, per field, as flags in the manifest:
- **Label not found in PDF text**: a field label that is not printed in the PDF.
- **Option not found in PDF text** (an "invented option"): an option label that is not printed in the PDF.
- **Dropped blocks (heuristic)**: printed text that the draft neither converted nor listed in `skippedRegions`. Running headers and footers (text repeated across pages) are ignored. It is a heuristic, so each hit needs a human judgement.
- **Repeated labels**: see the flag rule below.
If pdf.js cannot read the file, `checks` is `null` and the checks are skipped (never failed).

### `skippedRegions`
Prompt `ff-0.2.0` also returns `skippedRegions: [{ page, description, reason }]`: everything the model intentionally left out (running headers and footers, office-use-only blocks, decoration). They are carried through chunk merges and the repair pass and returned in the result (`ff-0.1.0` does not emit them, so the list is empty for it). The front end does not display them yet.

### Manifest flags
Heuristic flags are added whatever the model says: label shorter than 3 characters, choice with a single option, dropdown with fewer than two options, a one-character stored option value for a long label, a label ending in `*` on a non-required field, the text-layer flags above, and **Duplicate label**. Table columns the model did not list inherit the table's page and confidence.

**Repeated-label rule (section-aware).** A label is flagged "Duplicate label" only when the same label appears more than once inside the same panel or table, or when no section context separates the copies (top-level fields). The same label in two different panels, for example "Name" in the consumer section and the reporter section, is not flagged. A field's section is its nearest ancestor panel or table that has a title or label (`sectionContexts()` in `helpers/formioSubset.js`). The team's earlier exemptions stay: signature fields never count towards a duplicate, and date-time fields are never flagged.
Prompt: `prompts/05-form-ingestion.md` (generated from the code by `node scripts/gen-prompt-doc.js`; a test fails if they drift).

### Prompt versions
`helpers/formIngestionPrompts.js` keeps each version side by side and `runIngestion({ promptVersion })` selects one. `ff-0.1.0` is exactly the text behind the first real result and must never be edited. `ff-0.2.0` (current) adds: running headers and footers are not fields (listed in `skippedRegions`), one datagrid per repeated table, option labels exactly as printed with none added, code legends as `select` options, a separate text field for each "Other" write-in, `radio` for exclusive choices, and the `skippedRegions` list. Change any wording ⇒ new version, regenerate the doc, re-run the comparison.

## Tests, scripts and flags
- `npm test`: no network or database (model, SQL and blob stubbed). The suite needs `MIS_COMPANY_ID=2000` in the environment (there is no default company id; without it two MIS-admin tests fail). Run it as `MIS_COMPANY_ID=2000 FW_LOGGING_METHOD=console FW_ENV=test npm test`; at the time of writing it ran 120 tests, 120 passing. Covers the pipeline, repair, chunking, pre-checks, import jobs, publish, pack rules, prompt-doc sync, prompt versions, PDF-text checks, gold tooling, prompt comparison, and the secret scan.
- `npm run smoke:model -- [pdf] [flags]`: real model calls through the same pipeline. Flags: `--runs N` (2–10 calls on the same PDF, compares labels across runs), `--out <file.json>` (writes the draft, manifest, checks and skipped regions; never a key, URL or raw model text), `--prompt <version>` (e.g. `ff-0.1.0`), `--text-only`, `--allow-chunking`.
- `npm run compare:prompts -- --before <file|dir> --after <file|dir> [--md out.md]`: before/after table of two prompt versions from the `--runs --out` files. Reads files only.
- `npm run eval:forms [-- flags]`: runs the pipeline on `eval/pdfs` forms that have a gold file and scores them. Flags: `--set tuning|holdout|all`, `--runs N` (1–10; cells show mean [min–max]), `--prompt <version>`, `--only <name>`, `--replay` (saved reply, harness check only), `--root <dir>`. Writes `eval/results/<promptVersion>[-<set>][-replay].md`. See `eval/README.md`.
- `npm run gold:seed -- <draft.json> [--name <form>] [--run <n>] [--gold-dir <dir>] [--force]`: writes a compact, hand-editable gold file from a draft (it is the model's answer until corrected). `npm run gold:check [-- <form>…] [--gold-dir <dir>] [--require-reviewed]`: validates gold files. Rules in `eval/GOLD_CONVENTIONS.md`.
- `node scripts/secretScan.js` (and `test/noHardcodedSecrets.test.js`): fails on key-like literals in source under `implementation/AIForms`; it prints file, line, variable name and length, never the value.

## Real-model results
Everything in this section is copied from `eval/results/` (`compare.md` and the per-prompt files `ff-0.1.0/*.json`, `ff-0.2.0/*.json`). Deployment `gpt-4.1`, JSON mode accepted in every run, 3 runs per form per version, runs made 2026-12-07. In all 18 runs the draft passed the validator (0 validator errors) and one model call was made.

| Form | Pages | Fields per run, `ff-0.1.0` → `ff-0.2.0` | Total tokens per run, 0.1.0 → 0.2.0 | Seconds per run, 0.1.0 → 0.2.0 |
|---|---:|---|---|---|
| A7UIR (NJ) | 2 | 50, 50, 55 → 48, 48, 48 | 7,077–7,399 → 7,837–7,972 | 46–52 → 48–49 |
| 51041 (IN) | 3 | 53, 55, 55 → 56, 56, 54 | 9,357–9,495 → 10,446–10,512 | 69–70 → 73–76 |
| H1700-3 (TX) | 1 | 15, 15, 15 → 15, 15, 15 | 4,274 → 5,076–5,077 | 25–26 → 26–27 |

Before/after from `eval/results/compare.md` (means over 3 runs, range in brackets; "after" is `ff-0.2.0`):

| Form | Verdict | Flagged fields | Label overlap between runs (Jaccard) | Skipped regions listed | Dropped blocks (heuristic) |
|---|---|---|---|---|---|
| A7UIR | improved | 17.3 (17–18) → 9 | 0.939 → 1.000 | 0 → 5 | 3 → 3.3 (3–4) |
| 51041 | no change | 26.3 (25–27) → 26.3 (25–27) | 0.941 → 0.953 | 0 → 7.7 (7–8) | 0.7 (0–1) → 1 |
| H1700-3 | no change | 9 → 9 | 1.000 → 1.000 | 0 → 1 | 1 → 1 |

Invented options were 0 in every run of both versions. Field labels not found in the PDF text: A7UIR 3.3 (3–4) → 3, 51041 1 → 1, H1700-3 0 → 0. **Caveat:** the flagged-field and repeated-label counts in `compare.md` were recorded under the earlier rule that flagged every repeat; they were not re-recorded after the section-aware rule above, so they are not figures for the current rule. One run set per form is a small sample: differences inside the ranges are noise.

## Known gaps
- **NJ certification paragraph:** in `ff-0.2.0` run 1 on A7UIR the certification text ("The information contained herein is, to the best of my knowledge, a true and accurate repr…", page 2) was neither converted nor listed in `skippedRegions`. It is reported as a dropped block in that run only (runs 2 and 3 do not report it). Source: `eval/results/ff-0.2.0/A7UIR.json`.
- **Indiana instruction line:** on 51041 the line beginning "For use in reporting all Supervised Group Living (SGL) circumstances…" (page 1) was dropped in all 3 `ff-0.2.0` runs. Source: `eval/results/ff-0.2.0/51041.json`.
- **Not fully deterministic at temperature 0 on dense forms:** the call sets `temperature: 0`, yet field counts differed between runs on the same PDF (A7UIR `ff-0.1.0`: 50, 50, 55; 51041 `ff-0.2.0`: 56, 56, 54). Source: the `perRun` data in the result files.
- **Confidence values carry no information:** across all 18 runs every field's confidence is 0.95 or 0.98, no field is below 0.85, and the "flagged" fields in `compare.md` are therefore flagged by the code's heuristics, not by model confidence. Source: manifests in the result files.
- **No gold-based accuracy** (see Current state): recall, precision, type, option and required accuracy are not reported for any real form.
- Other open items: the front end does not show `skippedRegions` or the text-layer flags; H1700-3 and 51041 each still report one dropped block in `ff-0.2.0` (the footer line `Form H1700-3 September 2025`, and the 51041 line above); the FWApp "Form Packs" customer UI is not built.

## Verified / not verified
**Verified**
- Real `gpt-4.1` accepts JSON mode together with a PDF file part (all 18 runs), and the drafts passed the validator, on three public forms. Source: `eval/results/`.
- `ff-0.2.0` listed running headers/footers and office-use blocks as skipped on those forms, and its A7UIR label sets were identical across runs (Jaccard 1.000) where `ff-0.1.0`'s were not (0.939). Source: `compare.md`.
- Unit and stub tests (120 with `MIS_COMPANY_ID=2000`), the prompt-doc sync test, the section-aware flag rule, the gold tooling and the secret scan, all offline.
- The model call (`runFoundryRequest`, back-off, text-mode fallback) is exercised against stubs and a local stand-in server.

**Not verified**
- `002_form_packs.sql` has never been run; no real SQL, blob storage or MSAL token has been used with these routes.
- Accuracy against hand-checked gold for any real form; results on forms other than the three above.
- Whether the text-mode fallback ever fires on the real deployment (never observed).
- That the subscribe/unsubscribe admin check matches the Cerbos rule, the auth-audience question below, and any mentor sign-off on the decisions below (all proposals).
- Demo mode is simulated and is not evidence about the real model.

## Secrets
The Metabase signing key that used to be hardcoded in `helpers/metabase.js`, `helpers/report_schedule.js` and the front end is now read from `METABASE_SECRET_KEY` (backend) and `REACT_APP_METABASE_SECRET_KEY` (front end). **The old value is still in git history and must be rotated by FieldWorker.** `REACT_APP_` variables are compiled into the browser bundle and visible to anyone who can load the app, so the signing should move server-side (`helpers/metabase.js` already signs on the server). `logger.js` reads `NEW_RELIC_LICENSE_KEY` and ships nothing when it is unset. Variable names, never values, live in `.env.example`; `scripts/secretScan.js` guards against new hardcoded keys.

## Known limits / decisions to confirm
- **Real model: three public forms only** (see Real-model results). **Database and blob storage: never run**, only stubs. Still to do: one import through MIS on dev against real SQL.
- **Auth audience:** `msalAuth.js` accepts tokens for *its own* environment's app registration, while the MIS UI signs in against the prod registration. Calling dev/test FWAPI from MIS needs a token issued for that environment's scope (or MIS signing in per environment).
- **Where this lives:** the brief proposes pack curation in `FieldworkerMIS` and the model call in `FWAPI`. Everything is in FWAPI here so MIS needs no new API; moving the admin routes to `FieldworkerMIS` is a copy of `helpers/form_packs.js` (curation half) + the SQL.
- Jobs are in memory (a restart fails in-flight imports; the engineer re-uploads). Move to a table if that matters.
- Text-layer detection counts extractable characters (< 40 per page ⇒ "scan"); if pdf.js cannot open the file the check is skipped rather than blocking.
- Chunks run sequentially (each call is told the keys already used); a 30-page form is ~6 calls.
- Token use per form is recorded in `eval/results` (about 4,300–5,100 tokens for the 1-page form and 7,100–10,500 for the 2–3 page forms across both versions); agree a budget with the mentor.

## First real run (against Azure OpenAI)

The real deployment has been used for `smoke:model` on three public forms (see Real-model results); the steps below are the runbook for a fresh setup. `npm test` itself uses stubs. Do these in order and stop at the first failure.

0. **Set up `.env`** — `cp .env.example .env`, fill in the placeholders (never commit `.env`; it is git-ignored). For steps 1–3 you only need `FOUNDRY_API_KEY` and `FOUNDRY_URL` (the base ending in `/openai/v1`); optionally `FOUNDRY_LLM_MODEL` = your **deployment** name (default `gpt-4.1`). For step 4 also set `FW_ENV=dev`. Scripts never use SQL, and they set `FW_LOGGING_METHOD=console` so they cannot upload or delete anything in the log blob container.

| # | Command | What it does | Success looks like |
|---|---|---|---|
| 1 | `npm run check:env` | Lists each variable as set / missing / placeholder (never the value); no network or DB connection | `Model smoke test / eval: READY` (full API may say NOT READY: that is fine for steps 2–4). Also prints the migration command and target database **without running it** |
| 2 | `npm run smoke:model` | ONE real call through the pipeline (same prompt, same PDF file part, `runFoundryRequest`) on `eval/pdfs/sample-isp-intake.pdf`, or `-- path/to/blank.pdf` (≤ 5 pages) | `RESULT: SUCCESS`, `Mode that worked: JSON mode …` (or `text mode` + the recorded reason JSON mode was rejected, which is also fine), `Output parsed as JSON: yes`, `Passes Form.io subset: yes (0 validator errors)`, ~19 fields, token counts and latency. Exit code 0 |
| 3 | `npm run eval:forms` | Runs the sample through the pipeline and scores it against the gold form; writes `eval/results/<promptVersion>.md` | Table with recall/type/option/required/valid, file header states date, deployment name, JSON mode, 1 form and that the gold set is a single fictional form. **Do not quote these as accuracy.** Commit the results file with the prompt version |
| 4 | `npm run e2e:import` | Serves only the import routes in-process (dev auth bypass), uploads the PDF to `POST /import`, polls `GET /import/:jobId` | `POST /import -> HTTP 202`, stages `running … done`, `RESULT: SUCCESS`, fields in draft, 0 validator errors. It lists what was skipped (blob upload unless `--with-blob`; SQL; publish) |

`e2e:import -- --url https://<host>/api/fieldworker/task_form/import --token <MSAL access token>` calls a running API instead (the token must be for that API's environment).

**Database migration is never run by any script.** `npm run check:env` prints the exact `sqlcmd` command and the target server/database (from your `.env`, `FW_ENV`) for you to review and run yourself.

### Dev-only auth bypass (`DEV_AUTH_BYPASS`)
`DEV_AUTH_BYPASS=true` replaces the Azure AD token check on the **MIS-only** import and pack-curation routes with a fixed MIS-admin identity (company `MIS_COMPANY_ID`, employee `DEV_AUTH_BYPASS_EMP_ID` or 1). It exists so the import endpoints can be exercised locally without SQL or a token. Safeguards: the module **throws on load** (the API will not start) if it is set while `NODE_ENV=production` or `FW_ENV=prod` (an unset `FW_ENV` counts as prod); every bypassed request is logged as a warning and returns an `X-Dev-Auth-Bypass: true` header; customer-side pack routes never use it; any value other than `true` leaves real auth in force. `e2e:import` enables it for its own process only. Do not put it in a shared or deployed environment.

### Top 5 failure messages and fixes
| Message (smoke:model / eval) | Meaning and fix |
|---|---|
| `NOT RUN: missing FOUNDRY_API_KEY, FOUNDRY_URL` | `.env` not found or values still `<placeholders>`. Run `npm run check:env`. Variables exported in your shell win over `.env`. |
| `AuthenticationError … HTTP 401` | Wrong or expired key, or a key from a different resource than `FOUNDRY_URL`. Re-copy the key from the same Azure OpenAI resource. |
| `PermissionDenied … HTTP 403` | Key accepted but access denied: usually the resource firewall / allowed networks (your IP or VPN) or a key for another resource. |
| `NotFound … HTTP 404` | `FOUNDRY_LLM_MODEL` is not an existing **deployment** name, or `FOUNDRY_URL` is wrong. It must be the base ending `/openai/v1` (the code appends `/chat/completions`; do not paste the full URL). |
| `RateLimit … HTTP 429` / `NetworkError` | 429: the shared deployment is out of tokens-per-minute; wait a minute and retry (the pipeline already backs off once). NetworkError: wrong host in `FOUNDRY_URL`, or VPN/proxy. |

Also: `Mode that worked: text mode … JSON mode fallback rejected with HTTP 400` is **not** a failure — the deployment does not accept `response_format` together with a PDF part, so the pipeline asks for JSON in the prompt only (and the salvage parser handles stray prose). If the draft then has validator errors, paste the `Validator errors` list to the team: that is prompt-tuning work, not plumbing.
