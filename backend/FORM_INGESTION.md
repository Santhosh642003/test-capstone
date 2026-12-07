# AI form ingestion + form packs — backend (FWAPI)

Implements project 05 on the server: PDF → Form.io definition (Azure OpenAI `gpt-4.1`), reviewed and published as a community form, bundled into subscribable packs. The MIS front end (`FieldworkerMISFrontEnd`) calls these routes; with `REACT_APP_DEMO` unset it talks to them for real.

## Setup
1. **SQL** — run `db/mssql/002_form_packs.sql` against the dev APIDB (idempotent). Adds `form_pack`, `form_pack_item`, `form_pack_version`, `subscribed_pack`, `form_source`, plus `fw_forms.replaces_form_id` and `subscribed_form.pack_id` (and `form_state`/`form_sponsor` if missing). Copy it into the DB Schema project when merging.
2. **Dependencies** — `npm install` (adds `ajv`, `pdf-lib`, `pdfjs-dist`).
3. **Config** (environment / Azure app settings — never in git):

| Variable | Purpose |
|---|---|
| `FOUNDRY_API_KEY`, `FOUNDRY_LLM_MODEL` | already used by `sdr.js`; the model call fails cleanly if the key is missing |
| `BLOB_KEY` | existing storage key |
| `FORM_IMPORT_CONTAINER_NAME` | **new** — dedicated, access-restricted container for uploaded source PDFs. If unset, imports still work but the PDF is not stored (`form_source.source_blob_url` is NULL) and a warning is logged |
| `MIS_COMPANY_ID` | company whose employees count as MIS administrators (default `2000`, ANALYTIQ — same rule as the MIS front end) |
| `FW_LOGGING_METHOD` | optional override of the logger (default `blob`, unchanged). The scripts and tests set `console` so running them never uploads or deletes log files in the blob container |
| `METABASE_SECRET_KEY` | **moved out of source.** Signing key for embedded Metabase dashboards (`helpers/metabase.js`, `helpers/report_schedule.js`). Not used by form import. Unset: dashboard embedding fails and a warning is printed at start |
| `NEW_RELIC_API_KEY` | **moved out of source.** New Relic log shipping key (`logger.js`). Unset: nothing is sent to New Relic. Set it in the deployed app settings, or the existing production logging to New Relic stops |
| `DEV_AUTH_BYPASS` | local testing only, see below. Refused when `NODE_ENV=production` or `FW_ENV=prod` |

The front end has one matching variable, `REACT_APP_METABASE_SECRET_KEY` (see `frontend/.env.example`); it is compiled into the JS bundle, so signing on the server is the safer long-term fix.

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
pre-check → (split into 5-page ranges when longer) → model call (`temperature 0`, JSON mode, PDF as `file` part, via `runFoundryRequest`) → parse with salvage → deterministic repair (aliases like `email`→`textfield`, `input:true`, unique camelCase keys ≤ 64) → validate (JSON Schema via `ajv` + option/duplicate checks) → **one** model repair pass if still invalid → manifest (model confidence/notes/page + heuristic flags). Output that cannot be repaired is returned with `problems` for the reviewer; the draft is never thrown away.
Prompt: `prompts/05-form-ingestion.md` (generated from the code by `node scripts/gen-prompt-doc.js`, which needs no credentials; a test fails if they drift). Bump `PROMPT_VERSION` (now `ff-0.2.0`; `ff-0.1.0` is kept, see below) and re-run the eval on every prompt change.

**Manifest rules.** Every input component gets a manifest entry with the model's confidence, note and source page plus heuristic flags (very short label, single-option choice, duplicate label, label ending in `*` but not required). Components nested in a datagrid that the model did not list **inherit the nearest datagrid's resolved source page and confidence** (their entry shows `inheritedFrom`, and they are not marked "Model did not report this field"); columns the model did report keep their own values, and a table the model itself omitted is still marked unreported, so its columns inherit that unknown state (confidence 0.5, no page). Every deterministic repair is recorded and returned as `repairLog` (type alias, `input` flag set, key renamed, empty options dropped, and the model repair pass if used).

## Prompt versions, PDF-text checks and the before/after comparison

**Versions.** `PROMPT_VERSION` is now `ff-0.2.0`. `ff-0.1.0` is frozen and still runnable (`smoke:model --prompt ff-0.1.0`, `eval:forms -- --prompt ff-0.1.0`, `runIngestion({ promptVersion })`); its text is in `helpers/formIngestionPrompts.js` and in `prompts/archive/05-form-ingestion.ff-0.1.0.md`, and a test fails if either changes. The ff-0.1.0 results file `eval/results/ff-0.1.0-replay.md` is untouched; each version writes its own results file name. Never edit a released version: add a new one.

**What ff-0.2.0 adds** (full text in `prompts/05-form-ingestion.md`): no running headers or footers as fields; one datagrid, the same way every time, for any repeated list of names or titles; option labels copied exactly as printed and none added; printed code legends become `select` options; every "Other:" or write-in blank gets its own text field next to the option; `radio`, not `selectboxes`, for mutually exclusive choices; and a new `skippedRegions` list (page, description, reason) for anything intentionally left out, such as office-use-only blocks. `skippedRegions` is returned in the result next to the manifest (and written by `smoke:model --out`); ff-0.1.0 never produces it.

**Deterministic checks (no model; `helpers/pdfTextCheck.js`)** run on every draft, for every prompt version, using the text layer pdf.js already reads in the pre-check:
- Every **field label** and **option label** must appear in the PDF text as a run of whole label units. A unit is a whitespace-separated word with surrounding `. , : ; * ( ) [ ] " ' ? ! _` removed and case ignored, so `Family` is not accepted because only `Family-Guardian` is printed, and `A` is not accepted because only `A+` is printed. A label that is missing gets the manifest flag `Label not found in PDF text`; an option gets `Option "X" not found in PDF text`. Options flagged this way are what the reports call **invented options**.
- **Every repeated field label** is flagged `Duplicate label` (signatures and dates included, ignoring case, spacing and punctuation), and a field with two identical option labels gets `Duplicate option label`.
- **Dropped blocks** (a heuristic): runs of printed lines that no label, option, panel title or content text accounts for, ignoring running headers and footers (lines that repeat at the top or bottom of other pages, page numbers aside) and any run that starts at a heading the model listed in `skippedRegions`.
- These are signals for a reviewer, not proof: a multi-column layout can scramble reading order, so a real label can be reported as not found. If pdf.js cannot read the file the checks are skipped (`checks: null`).

**Before / after on your forms (needs the Azure key; each command is N real model calls).** Put the PDFs in `eval/pdfs/`, then for each form, with the same checkout of this code:
```
npm run smoke:model -- eval/pdfs/A7UIR.pdf --prompt ff-0.1.0 --runs 3 --out eval/results/ff-0.1.0/A7UIR.json
npm run smoke:model -- eval/pdfs/A7UIR.pdf --prompt ff-0.2.0 --runs 3 --out eval/results/ff-0.2.0/A7UIR.json
npm run compare:prompts -- --before eval/results/ff-0.1.0 --after eval/results/ff-0.2.0 --md eval/results/compare-ff-0.1.0-vs-ff-0.2.0.md
```
(repeat the first two for `51041.pdf` and `h1700-3.pdf`). The table gives, per form, mean (range) field count, label overlap between runs (Jaccard), flagged count, invented options, labels not in the PDF text, repeated-label fields, dropped blocks and skipped regions, with a better / worse / same verdict per metric and an overall improved, worse, mixed or no-change per form. A more complete draft can raise "flagged fields" because the checks flag more fields (for example a second "Date Signed"), so read the table as a whole. As of this writing **this comparison has not been run on real forms**: the three PDFs and the Azure key were not available when the checks were built, and the tooling was only exercised against a local stand-in server.

## Tests and eval
- `npm test` — 79 tests, no network, database or `.env` needed (model, SQL and blob stubbed or a local stand-in server): pipeline, repair, chunking, pre-checks, datagrid manifest inheritance, import job flow, publish transaction, pack rules (subscribe/unsubscribe/sync), prompt document equals the code, Azure caller (JSON-mode fallback, 401/403/404/429 classification, key never in an error), dev auth bypass, `check:env`, `smoke:model --out` and `--runs`, and `noHardcodedSecrets` (fails if any tracked source file hardcodes a key-like value; see `scripts/secretScan.js`).
- `npm run eval:forms` — runs the real model over `eval/pdfs` against `eval/gold`, writes `eval/results/<promptVersion>.md`. `npm run eval:forms -- --replay` checks the harness itself with a saved reply (not a model result). See `eval/README.md`.

## Known limits / decisions to confirm
- **What has and has not run on real services is listed in the next section.** Short version: one real model call on one small fictional form; nothing against SQL Server, blob storage, real MSAL tokens or real state PDFs.
- **Auth audience:** `msalAuth.js` accepts tokens for *its own* environment's app registration, while the MIS UI signs in against the prod registration. Calling dev/test FWAPI from MIS needs a token issued for that environment's scope (or MIS signing in per environment).
- **Where this lives:** the brief proposes pack curation in `FieldworkerMIS` and the model call in `FWAPI`. Everything is in FWAPI here so MIS needs no new API; moving the admin routes to `FieldworkerMIS` is a copy of `helpers/form_packs.js` (curation half) + the SQL.
- Jobs are in memory (a restart fails in-flight imports; the engineer re-uploads). Move to a table if that matters.
- Text-layer detection counts extractable characters (< 40 per page ⇒ "scan"); if pdf.js cannot open the file the check is skipped rather than blocking.
- Chunks run sequentially (each call is told the keys already used); a 30-page form is ~6 calls.
- Token cost/page is unmeasured until the first real eval run — agree a budget with the mentor then.

## What has and has not run on real services

| Run on the real Azure OpenAI `gpt-4.1` deployment | Evidence kept in the repo |
|---|---|
| `npm run smoke:model -- --out draft.json` on `eval/pdfs/sample-isp-intake.pdf` (2026-10-30, by the team): success, JSON mode accepted together with the PDF file part, 1 call, 24.0 s, 1,351 prompt + 1,937 completion tokens, output parsed, 0 validator errors, 19 fields, 0 auto-repairs | Only the model's response and usage, embedded in `frontend/src/demo/realDraft.js`. The terminal output and `draft.json` were not committed |
| Scoring that draft against the gold form (hand run): field recall 89.5% (17 of 19; the checkbox group and the table came back with empty labels), type, option and required accuracy 100% | Not saved as a results file |
| Live conversion of a different PDF (the A7UIR incident report) through `serve:import` and the front end's `start:live`, on a team member's machine | Reported by the team; no output saved |

| Never run on a real service | Status |
|---|---|
| `npm run eval:forms` | Only a `--replay` results file is committed; there is no real results file |
| `npm run e2e:import`, `smoke:model --runs N`, multi-page chunking, the model repair pass, the 429 back-off, the JSON-mode text fallback (the deployment accepted JSON mode, so it never fired) | Exercised only against a local stand-in server and unit tests |
| SQL Server: the migration `002_form_packs.sql`, publish, packs, subscribe, unsubscribe, sync | Never run; stubbed database in tests only |
| Blob storage: source-PDF upload to `FORM_IMPORT_CONTAINER_NAME` | Never run |
| Real MSAL tokens against the import and pack routes | Never run; local runs use the dev auth bypass |
| Real state PDFs and a real gold set | None exist; the only gold form is the fictional sample, so no accuracy claim can be made |

## First real run (against Azure OpenAI)

Steps 1 and 2 below have been run once on the real deployment (see above); steps 3 and 4 have not. Do these in order and stop at the first failure.

0. **Set up `.env`** — `cp .env.example .env`, fill in the placeholders (never commit `.env`; it is git-ignored). For steps 1–3 you only need `FOUNDRY_API_KEY` and `FOUNDRY_URL` (the base ending in `/openai/v1`); optionally `FOUNDRY_LLM_MODEL` = your **deployment** name (default `gpt-4.1`). For step 4 also set `FW_ENV=dev`. Scripts never use SQL, and they set `FW_LOGGING_METHOD=console` so they cannot upload or delete anything in the log blob container.

| # | Command | What it does | Success looks like |
|---|---|---|---|
| 1 | `npm run check:env` | Lists each variable as set / missing / placeholder (never the value); no network or DB connection | `Model smoke test / eval: READY` (full API may say NOT READY: that is fine for steps 2–4). Also prints the migration command and target database **without running it** |
| 2 | `npm run smoke:model` | ONE real call through the pipeline (same prompt, same PDF file part, `runFoundryRequest`) on `eval/pdfs/sample-isp-intake.pdf`, or `-- path/to/blank.pdf` (≤ 5 pages) | `RESULT: SUCCESS`, `Mode that worked: JSON mode …` (or `text mode` + the recorded reason JSON mode was rejected, which is also fine), `Output parsed as JSON: yes`, `Passes Form.io subset: yes (0 validator errors)`, ~19 fields, token counts and latency. Exit code 0 |
| 3 | `npm run eval:forms` | Runs the sample through the pipeline and scores it against the gold form; writes `eval/results/ff-0.1.0.md` | Table with recall/type/option/required/valid, file header states date, deployment name, JSON mode, 1 form and that the gold set is a single fictional form. **Do not quote these as accuracy.** Commit the results file with the prompt version |
| 4 | `npm run e2e:import` | Serves only the import routes in-process (dev auth bypass), uploads the PDF to `POST /import`, polls `GET /import/:jobId` | `POST /import -> HTTP 202`, stages `running … done`, `RESULT: SUCCESS`, fields in draft, 0 validator errors. It lists what was skipped (blob upload unless `--with-blob`; SQL; publish) |

`e2e:import -- --url https://<host>/api/fieldworker/task_form/import --token <MSAL access token>` calls a running API instead (the token must be for that API's environment).

### Other `smoke:model` options
- `npm run smoke:model -- path/to/blank.pdf` uses your own PDF (up to 5 pages for a single call; `--allow-chunking` permits more, one call per 5 pages). `--text-only` skips JSON mode.
- `--out file.json` also writes the draft Form.io definition, the per-field manifest (type, label, section, source page, confidence, notes, flags, `inheritedFrom`) and the list of auto-repairs applied. It contains no key, URL or headers (the text is also scrubbed for the key before writing), and refuses a path whose file name starts with `.env`.
- `--runs N` (2 to 10) calls the model N times on the same PDF and prints per run: field count, flagged count, tokens, latency and JSON mode; then the labels that appear in some runs but not all, and the Jaccard overlap of the label sets between runs (pairwise matrix, mean, min, max). With `--out` it writes the combined result (every run's draft plus the comparison). It stops early after a 401, 403 or 404, since further calls cannot succeed. Each run costs a full call.

### Live import API for demos: `npm run serve:import`
Serves only the import routes (`POST /import`, `GET /import/:jobId`) on `127.0.0.1:4000` (`IMPORT_PORT` changes the port) so the MIS front end can send a real PDF to the real model: start it, then run `npm run start:live` in `frontend/`. Needs `FOUNDRY_API_KEY`, `FOUNDRY_URL` and `FW_ENV=dev`. It uses the dev auth bypass for that process only (refused under `NODE_ENV=production` or when `FW_ENV` is `prod` or unset), accepts browser calls only from `localhost:3000`, uses no SQL, does not store the PDF, and does not serve publish. It has no automated test of its own; it was checked by hand against a local stand-in server and reported working by the team on real Azure.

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
