# AI Form Ingestion — Plan

> **Status note.** This plan was written before the build and is kept as the design record. Sections 1–9 are the plan; **section 10 is the current state** (prompt `ff-0.2.0`, PDF text-layer checks, `skippedRegions`, the section-aware repeated-label flag, the eval/compare/gold scripts). Where this plan and `../backend/FORM_INGESTION.md` differ, the backend document is correct. Demo mode is simulated; the form-packs SQL migration has never been run; real-model results cover three public forms; no gold-based accuracy score is reported.

Project 2: PDF → Form.io definition → reviewed community form → form packs.
Written against the code in `FWAPI` (`helpers/sdr.js`, `helpers/foundryRateLimit.js`, `prompts/`) and the MIS front end in this repo.

## 1. What we are building

A support engineer uploads a blank state PDF in MIS. The model returns a Form.io definition plus a per-field manifest (confidence, notes, source page). The engineer reviews it next to the PDF, fixes it, and publishes. **The model drafts; a human always approves.** Goal: ~2 h/form → ~10 min of review.

## 2. Architecture (recommendation for the week-2 decision)

```
MIS UI ──► FieldworkerMIS  POST /forms/import ──► FWAPI  POST /task_form/import   (LLM code lives here)
              │  (auth, Blob upload, job row)        │  helpers/formIngestion.js
              │                                      └─ runFoundryRequest → Azure OpenAI gpt-4.1
              └──── GET /forms/import/{jobId}  (poll every ~700 ms; 230 s App Service ceiling ⇒ background job)
```

- **LLM code in FWAPI.** `config.js` (FOUNDRY_*), `foundryRateLimit.js` and the `prompts/` catalog are already there. MIS calls FWAPI service-to-service. This avoids duplicating keys and the shared 429 cool-down logic.
- **Background job, not a long request.** Upload returns `jobId` immediately; the job runs the pipeline and stores `{status, stage, result}`. The UI polls. The demo's `getImportJob` already uses exactly this shape.
- **Contract returned to the UI** (what `services/formsApi.js` consumes):
  `{ status: 'running'|'done'|'failed', stage, progress, result: { definition, fields:[{key, sourcePage, confidence, notes}], usage:{model, promptVersion, pages, promptTokens, completionTokens, seconds} } }`

## 3. Pipeline

| # | Stage | Detail |
|---|---|---|
| 1 | Pre-check | Size ≤ 20 MB, pages ≤ 30 (`pdf-lib`/`pdfjs-dist`), **text layer present** (image-only ⇒ reject "unsupported"), **reject PDFs with filled AcroForm values** (privacy: blank forms only). |
| 2 | Store | Original PDF to the restricted Blob container; keep URL for `form_source`. |
| 3 | Model call | Mirror `sdr.js`: system prompt with the output contract, PDF as a base64 `file` part, `temperature: 0`, wrapped in `runFoundryRequest`. Use JSON-schema structured output if the Azure deployment supports it; otherwise JSON-only prompt + the same salvage parser as `sdr.js`. |
| 4 | Parse + validate | Validate against a JSON Schema of the supported subset (same rules as `src/formio/validate.js`, which is the client mirror). |
| 5 | Repair | **Deterministic first:** add `input:true`, de-duplicate/camelCase keys (≤ 64 chars), drop empty options. **Then one model repair pass** with the validator errors if still invalid. If it still fails, return the errors to the reviewer — invalid JSON never reaches the builder. |
| 6 | Manifest | Per-field `sourcePage`, `confidence` (0–1), `notes` from the model, **plus heuristic flags that apply regardless**: label < 3 chars, radio/select with < 2 options, duplicate labels, `required` mismatch with `*` in label. |
| 7 | Log | Prompt version, model, tokens, timing at info level. **Never** log the PDF or full output. |

### Long PDFs
Split into page ranges (~4–6 pages, 1 page overlap). Each chunk gets: the contract, section titles/keys already emitted (to avoid duplicate keys and to continue an open section), and returns components for its pages. Merge in order, one `panel` per section, then run steps 4–6 once on the merged definition. Chunks can run in parallel but must respect the shared Foundry TPM budget — go through `runFoundryRequest`, cap concurrency at 2.

## 4. Prompt design (`prompts/05-form-ingestion.md`, `PROMPT_VERSION` constant)

1. **Role + grounding:** "Extract only what is printed. Do not invent fields, sections or options."
2. **Output contract:** the exact Form.io subset (brief §5.2 table) and the JSON envelope `{definition, fields[]}`.
3. **Mapping rules:** `*`/"required" ⇒ `validate.required`; "check all that apply" ⇒ `selectboxes`, single choice ⇒ `radio`; signature line ⇒ `signature` + paired "Date signed" `datetime`; blank-row tables ⇒ `datagrid` with column headers as child labels; headings ⇒ `panel` in document order; instructions/legal text ⇒ `content`, **verbatim**.
4. **Don'ts:** don't mimic print layout (columns only when it helps), don't summarise, don't merge sections, don't translate.
5. **Confidence rubric:** what 0.9 / 0.6 / 0.3 mean, and when to write a note (ambiguous checkbox group, unreadable label, abbreviation, unclear required flag).
6. **One short worked example** (the sample in the brief).
7. Documented verbatim in `prompts/`, edited in the same commit as the code, **eval re-run on every change** (house rule).

## 5. Evaluation harness (US-7)

`scripts/eval-form-ingestion.js` over `eval/pdfs/*.pdf` + `eval/gold/*.json`:

- **Field recall** — gold fields matched by normalised-label similarity (token Jaccard / Levenshtein ≥ 0.8, greedy one-to-one match).
- **Type accuracy**, **option-set accuracy** (radio/select/selectboxes, order-insensitive), **required-flag accuracy**.
- **Structural validity** — definition passes the validator *and* renders in Form.io (headless `Formio.createForm`).
- **Cost** — prompt/completion tokens per page, wall time.
- Output a Markdown table; commit it next to the prompt version (`eval/results/ff-0.1.0.md`).
- **Targets:** recall ≥ 85 %, type accuracy ≥ 90 %, 100 % render. Gold set: 3 hand-built by week 2 → 10–15 by week 8, mixing single-page, multi-page, table-heavy and dense-checkbox forms.

## 6. Data and integration (already mirrored in the demo UI)

- **Publish** → `POST /forms` with `public_form: 1`, `form_state`, `form_type`; `POST /forms/source` → `form_source` (blob URL, agency, model, prompt version, reviewer). Add `replaces_form_id` to `fw_forms` for revisions (published schemas are immutable once submissions exist).
- **Packs** → `form_pack`, `form_pack_item`, `subscribed_pack`, nullable `subscribed_form.pack_id`. Subscribing materialises rows into `subscribed_form`, so no existing query changes. Unsubscribing deletes only rows tagged with that pack. Pack publish runs `POST /task_form/packs/sync`.
- **Parameterised SQL only** (`mssql` request inputs); company scoping from the authenticated user; Cerbos gating on subscribe.

## 7. Risks and mitigations

| Risk | Mitigation |
|---|---|
| Scanned / image-only PDFs | Text-layer pre-check; reject with a clear message (out of scope this semester). |
| Completed forms with client data | AcroForm-value pre-check + explicit UI copy; blank forms only. |
| Ambiguous checkbox groups, abbreviations | Confidence + note per field; reviewer sees them highlighted (built). |
| Shared gpt-4.1 TPM / 429s | `runFoundryRequest`, concurrency cap, job queue; measure tokens/page early and agree a budget with the mentor. |
| Model drift between prompt edits | Eval gate on every prompt change; results committed per version. |
| Large tables / 30-page forms | Chunk + merge; cap pages; background job. |
| Source-agency reproduction terms | Record `source_agency`; keep instruction text verbatim; mentor to confirm. |

## 8. Timeline (maps to brief §8)

- **Wk 1–2:** gold forms (3), design note, confirm LLM location, trace `sdr.js`.
- **Wk 3–5:** ingestion v1 — single-page forms render; prompt v0.1 + first eval.
- **Wk 6–8:** validate/repair loop, chunking, review UI wired to the real job API, eval ≥ 85 % recall.
- **Wk 9–11:** packs tables, APIs, FieldWorker Form Packs section, sync.
- **Wk 12–14:** real packs on dev (SC·NJ, HH·AZ), feature flags, docs, demo video, final PRs.

## 9. Open questions for the mentor

1. FWAPI vs FieldworkerMIS for the model call (recommended: FWAPI).
2. Does the Azure `gpt-4.1` deployment version support JSON-schema structured output with file inputs?
3. Token budget per form / per page, and the TPM headroom on the shared deployment.
4. Where gold PDFs live (private `eval/` folder vs Blob container) and any redistribution limits.
5. Job storage: new `form_import_job` table vs in-memory + Blob (survives App Service restarts?).

## 10. Status: what exists now

| Piece | State |
|---|---|
| FWAPI ingestion pipeline, job API, publish, pack curation + subscription endpoints, prompt doc, eval harness | **Built** (`../backend/FORM_INGESTION.md`). Offline tests: 120 passing with `MIS_COMPANY_ID=2000` set. Pack, publish and subscribe code is verified against stubs only |
| Prompt `ff-0.2.0` (current); `ff-0.1.0` archived in `prompts/archive/` | **Built.** `ff-0.2.0` adds: no running headers/footers as fields, one datagrid per repeated table, option labels exactly as printed, code legends as selects, a text field per "Other" write-in, `radio` for exclusive choices, and a `skippedRegions` list |
| PDF text-layer checks (`helpers/pdfTextCheck.js`) | **Built.** Labels or options not printed in the PDF, printed blocks the draft neither converted nor listed (heuristic), whole-label matching. No model call |
| Repeated-label flag | **Built.** Flagged only when the same label repeats within the same panel or table, or when no section context exists; signatures and date-time fields stay exempt (team rule) |
| Scripts | `smoke:model` (`--runs`, `--out`, `--prompt`), `compare:prompts`, `eval:forms` (`--set tuning\|holdout\|all`, `--runs`, `--prompt`, `--only`, `--replay`, `--root`), `gold:seed`, `gold:check`, `node scripts/secretScan.js`. Flags are listed in `../backend/FORM_INGESTION.md` and `../backend/eval/README.md` |
| Real-model results | **Three public forms** (NJ A7UIR, Indiana 51041, Texas H1700-3), 3 runs per form per prompt version, recorded in `../backend/eval/results/` (`compare.md` and the per-prompt files). They are flag, stability and check counts, not accuracy scores |
| Gold-based accuracy (recall / type / option / required) | **None reported.** The gold tooling was built, but the real forms' gold files were not completed and reviewed. The only gold file is the fictional demo form |
| MIS front end: Import Form, review, publish, Form Packs | **Built.** Real mode calls the FWAPI routes; **demo mode (`npm run start:demo`) is simulated** (saved drafts and browser storage). The front end does not yet show `skippedRegions` or the text-layer flags |
| `db/mssql/002_form_packs.sql` | **Never run** against any database |
| FieldWorker customer UI (FWApp Form Library "Form Packs" section) | Not built (FWApp is not in the repo set). The `/task_form/packs*` endpoints it needs exist |

### Known gaps
- NJ certification paragraph on A7UIR was neither converted nor listed in `ff-0.2.0` run 1 (`../backend/eval/results/ff-0.2.0/A7UIR.json`).
- One Indiana instruction line on 51041 ("For use in reporting all Supervised Group Living (SGL) circumstances…") was dropped in all 3 `ff-0.2.0` runs.
- The model is not fully deterministic at temperature 0 on dense forms: field counts differ between runs on the same PDF.
- Confidence values carry no information: every field in the recorded runs is 0.95 or 0.98.

### Verified / not verified
- **Verified:** JSON mode with a PDF file part works on the real `gpt-4.1` deployment (18 of 18 runs on three public forms); drafts pass the validator; offline tests, the prompt-doc sync, the flag rule and the secret scan pass.
- **Not verified:** the SQL migration; real SQL, blob storage or MSAL token use; accuracy against reviewed gold; any form beyond the three; the Cerbos rule for subscribe; mentor sign-off on the open decisions.

### Secrets
The old Metabase signing key is still in git history and **must be rotated by FieldWorker**. It is now read from `METABASE_SECRET_KEY` (backend) and `REACT_APP_METABASE_SECRET_KEY` (front end). `REACT_APP_` variables are compiled into the browser bundle and visible to anyone who can load the app, so the signing should move server-side.
