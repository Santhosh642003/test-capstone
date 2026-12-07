# Production-hardening increment | December 7, 2026

**Scope:** This increment strengthens validation and developer evidence. It is **not** approval to deploy real FieldWorker patient or customer data.

## Implemented code controls

| Control | Source | Verification |
|---|---|---|
| Import polling requires **both** verified employee and company identity | `implementation/AIForms/backend/helpers/form_import.js` | `test/formHandlers.test.js`: deny same employee number in a foreign company and missing identity |
| Choice controls reject duplicate visible labels and duplicate stored values | `implementation/AIForms/backend/helpers/formioSubset.js` | `test/formIngestion.test.js`: radio and select duplicate detection |
| Unusually abbreviated stored option values trigger **human review**, not automatic rejection | `implementation/AIForms/backend/helpers/formioSubset.js` | `test/formIngestion.test.js`: long label with 1-character value |
| EVV API secrets are sourced from environment configuration, not the code | `implementation/AIForms/backend/config.js`, `backend/.env.example` | `test/sourceHygiene.test.js`: credential-regression check |
| Reliability, latency, tokens and optional cost can be summarized from **sanitized** measured records | `implementation/AIForms/backend/scripts/ingestion-metrics.js` | `test/ingestionMetrics.test.js`: quantiles, failures, input validation, price assumptions |

## Actual release gates

### Critical: rotate exposed credentials
- The previously embedded **EVV_API_CLIENT_SECRET_PROD** and **EVV_API_CLIENT_SECRET_DEV** values, and the already identified New Relic logging key, must be revoked/rotated by the authorized owner.
- Updating the current working tree does **not** remove these secrets from earlier Git history, archives, forks or the upstream public repository.
- The owner must review credential use and logs, and coordinate remediation with the sponsor. Do not paste credentials into issues, PR comments or course files.
- `EVV_API_CLIENT_SECRET_PROD` and `EVV_API_CLIENT_SECRET_DEV` must be supplied through the approved deployment secret store before any EVV integration is enabled.
- **Do not merge to sponsor deployment just because unit tests pass.**

### Staging: authorized integration testing
1. Provision an isolated SQL test database and Blob container with **synthetic non-customer fixtures**; apply documented migrations.
2. Disable dev auth bypass, use real Azure AD access tokens, and check MIS administrator authorization as well as company identity.
3. Exercise PDF import, polling, manual correction, publishing, pack edit/versioning, subscribing, synchronization, unsubscribing, and preservation of individually subscribed forms.
4. Inject expected faults: model timeout/429, invalid JSON, oversized PDF, duplicate submission, failed SQL transaction, and storage errors.
5. Confirm that a foreign company or employee cannot view jobs, private forms or subscription records.
6. Verify no PDF content, access token, credentials or personally identifiable data appear in logs or traces.
7. Repeat after restarting the service; current in-memory import jobs are intentionally **not durable**. Document any data-loss limitations.

### AI evaluation and human review
1. Acquire a sponsor-approved, diverse gold set; stratify by page count, checkboxes, data grids, states/agencies and form style.
2. Measure per-form field recall/precision, type accuracy, option-set accuracy (both label and stored value), required-field accuracy and structural validity.
3. Record human corrections and minutes per form. Separate **historical live** runs from replay fixtures and new measured runs.
4. Evaluate option coverage against source evidence; manual verification remains required because a generated form can be structurally valid yet omit a choice.
5. Replay the existing fictional sample to demonstrate the five missing choices and two incorrect stored values. Do not substitute that one fixture for general model accuracy.

### Performance metrics workflow

Sanitized input JSONL (each line is one real, measured ingestion attempt):
```json
{"success":true,"latencyMs":15320,"promptTokens":1840,"completionTokens":420}
{"success":false,"latencyMs":30000,"promptTokens":0,"completionTokens":0}
```
These example numbers are **illustrative inputs**, not project benchmark results. Run:
```bash
cd implementation/AIForms/backend
node scripts/ingestion-metrics.js path/to/sanitized-measurements.jsonl
# Cost only when you supply known USD rates per million prompt/completion tokens:
node scripts/ingestion-metrics.js path/to/sanitized-measurements.jsonl <prompt-rate> <completion-rate>
```
Output includes observed total/success/fail counts, median/p95 latency, token totals and optional **assumption-based** model cost; no real latency, savings or pricing figures are fabricated.

### Reproducible code checks
```bash
cd implementation/AIForms/backend
npm ci --legacy-peer-deps --no-audit --no-fund
npm test
node --test test/ingestionMetrics.test.js test/sourceHygiene.test.js
cd ../frontend
npm ci --legacy-peer-deps --no-audit --no-fund
npm run build:demo
```
A green build, test suite or automated screenshot is not sufficient for a **recorded human walkthrough** or a production security sign-off.

## Operational backlog for sponsor acceptance

| Status | Gate | Required evidence |
|---|---|---|
| **Owner action required** | Credential rotation and upstream/history remediation | Revocation confirmations and sponsor security review |
| **Staging access required** | Real SQL/Blob/MIS authorization and tenant isolation | Authenticated test reports and sanitized logs |
| **Not accepted** | End-to-end error recovery and durable ingestion jobs | Restart/failure-injection tests |
| **Not established** | Real-world model accuracy and review-time savings | Gold-set benchmark, human-review measurements |
| **Implemented in code** | Cross-company job polling, option duplication checks, metric summarizer | Current CI pass on the merged revision |

**Deployment decision:** Not production-ready until all critical gates have passed and the sponsor signs off.
