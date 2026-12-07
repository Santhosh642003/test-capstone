# Final architecture and verification map

**Release candidate:** Fall 2026 capstone; source tracked in `implementation/AIForms/`.
**Evidence boundaries:** A reproducible browser replay is distinct from a live Azure invocation. Browser demo publishing is stored locally, not written to a production database.

## Component topology

```mermaid
flowchart LR
  PDF["Blank PDF input"] --> PRE["PDF preflight validation"]
  PRE --> CHUNK["Page chunking (if needed)"]
  CHUNK --> MODEL["Azure OpenAI GPT-4.1 (live only)"]
  REPLAY["Stored demo replay or sample draft"] --> REVIEW
  MODEL --> REPAIR["Parse + deterministic repair + Form.io subset validation"]
  REPAIR --> REVIEW["Human reviewer: PDF, flagged fields, builder, preview"]
  REVIEW --> PUBLISH["Publish community form"]
  PUBLISH --> PACK["Form pack curation and versioning"]
  PACK --> SUB["Company pack subscription + sync"]
  REVIEW -. "demo mode" .-> STORE["Browser-only demo store"]
  PACK -. "demo mode" .-> STORE
  PUBLISH -. "real mode" .-> API["FWAPI endpoints"]
  API --> DB["SQL Server (approved environment)"]
  API --> BLOB["Blob storage (approved environment)"]
```

### Implementation mapping

| Stage | Primary source | Acceptance evidence |
|---|---|---|
| Upload, progress, review, builder and publish UI | `implementation/AIForms/frontend/src/components/ImportForm.js` | Demo runbook; browser walkthrough pending |
| Pack editing and customer preview | `implementation/AIForms/frontend/src/components/FormPacks.js` | Demo mode, browser store; authenticated integration pending |
| PDF ingestion, prompt/model calls, repair | `implementation/AIForms/backend/helpers/formIngestion.js` | Mock-backed ingestion tests and source checks |
| Form.io validation and supported components | `implementation/AIForms/backend/helpers/formioSubset.js` | Existing validation tests plus adversarial evaluation tests |
| Versioning, packs, subscriptions | `implementation/AIForms/backend/helpers/form_packs.js` | Mock-backed handler tests; real DB acceptance pending |
| API routes | `implementation/AIForms/backend/routes/form_import.js`, `routes/task_form.js` | Route implementation available; auth and persistence not verified end-to-end |
| Database migration | `implementation/AIForms/backend/db/migrations/002_form_packs.sql` | SQL migration present; no live migration verified here |
| Evaluation | `implementation/AIForms/backend/scripts/eval-form-ingestion.js`, `scripts/evalMetrics.js` | One fictional replay; not evidence of real-world accuracy |
| Demo setup | `implementation/AIForms/RUN_LOCAL.md`, `frontend/DEMO.md` | Reproducible instructions; live browser recording pending |

## Boundary between three execution modes

1. **Simulated demo:** Browser fixture, no live model or database. Suitable for a deterministic interface walkthrough.
2. **Captured GPT-4.1 replay:** Previously captured output displayed for the bundled fictional sample; **not a new model call**, not accuracy on unseen PDFs.
3. **Local live model:** Dev-only `serve:import` backend, explicit Azure credentials and an authorized blank PDF. Publishing/packs in this demo still use browser state unless the real integrated API is enabled.

## Required acceptance gates

| Gate | Expected evidence | Current status |
|---|---|---|
| Source syntax / isolated tests | Green CI logs | Already checked in preceding source-check CI |
| **Full backend test suite** | All current test files pass with zero failures/cancellations | New CI job added, results pending |
| **Frontend build** | `npm run build:demo` completes with fresh deps | New CI job added, results pending |
| **Browser proof of life** | Screen recording of replay, edit, preview, publish, version, subscribe | Must be captured in browser |
| **Model fidelity** | Approved real PDF gold set, live model results, option accuracy, per-field recall and latency | Not established |
| **DB/auth acceptance** | Approved SQL dev test with authorization, version history, unsubscribe behavior | Not established |
| **Production security** | Secret scanning, disable dev bypass, authorization review, least privilege | Sponsor sign-off required |

## Grading/evidence recommendation

Use the merged code import PR #9 and final handoff PR #8 as proof of source delivery, and link the new full CI run for reproducibility. Do **not** use source presence as proof of running production integration. The one-form evaluation has **0% strict option accuracy** in replay and therefore provides a concrete, measurable future improvement target rather than a success claim.
