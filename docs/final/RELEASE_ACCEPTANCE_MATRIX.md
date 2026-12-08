# Release and acceptance matrix | Sprint 6

This matrix separates code presence, local simulation, previously observed test evidence, and real integration acceptance. No category is automatically promoted to “passed” because its implementation exists.

| Area | Evidence | Status | Exit criteria |
|---|---|---|---|
| Source/branch lineage | Capstone PRs #1–10; pinned working source imported under `implementation/AIForms/` via PR #9 | Verified source | Grader/sponsor can open authorized links |
| PDF upload and prechecks | Backend source and stub tests | Implemented, mocked | Valid and invalid PDFs exercised through authorized API |
| Model conversion and repair | Helper pipeline, prompt, smoke scripts, fixture | Implemented, limited eval | Historical team report records 18 real model calls, all structurally valid; repeat live run and score representative gold set |
| Human review/builder | `frontend/DEMO.md`; React UI source | Demo documented | Live click-through recorded, including correction and publish |
| Form publishing | Backend handler and SQL schema | Mock coverage | Transaction persists on approved dev DB |
| Pack publishing/version increment | Handler and mock tests | Mock coverage | Database-backed v1/v2 with historical data retained |
| Subscriptions and synchronization | Pack backend, preview and tests | Mock / localStorage demo | Authenticated organization scope, propagate updates correctly |
| Regression stability | Final hardened-release CI completed on main: 79/79 backend tests, 9/9 additional backend evaluation tests, 12/12 isolated evaluation-contract tests | **Current full suite passed** | Retain passing logs; run additional authenticated staging acceptance separately |
| Source syntax | Final fast CI on hardened release: 31/31 JS syntax checks and 21/21 isolated tests | **Passed** | Parse checks do not replace service-level verification |
| Replay evaluation | 1 fictional two-page fixture; 100% recall, 94.7% type acc, 0% option acc, 1/1 valid | Replay only | Representative approved gold set and actual model runs |
| Cost and review time | Historical real-model latency and tokens/page were recorded; no verified price per form or human review time | Unverified | Measured latency, tokens, cost and human-review time |
| Deployment and security | Current-source EVV and logging secrets removed; historical exposures require owner rotation; real SQL/auth checks not staged | **Not production accepted** | Sponsor rotates secrets, approves identities/SQL/Blob and audit |
| Final demo | `docs/final/DEMO_RUNBOOK.md`; slide narrative | Prepared | Record <=5-min demo and check instructor access |

## Historical live-model evidence and updated CI

The teammate's October 30, 2026 report records 18 genuine Azure GPT-4.1 calls over 4 forms, including 3 public state forms. All outputs passed Form.io subset validation; no representative real-PDF accuracy score exists. See [historical evidence](HISTORICAL_LIVE_MODEL_FINDINGS.md). The retained fictional replay has five missing options and two incorrect stored values, discovered by the new [choice audit](OPTION_EXTRACTION_FINDINGS.md). Updated CI runs the full backend suite, frontend demo build, focused scoring tests, and a headless screenshot job, each independently reported.

**Security:** A literal New Relic credential was removed from the capstone copy; the owner must rotate the exposed credential and remediate historical/public copies. The current patch does not erase secrets from Git history.

## Current verified Sprint 6 checks
- [Full release CI](https://github.com/shivangisrivastava013/fieldworker-capstone/actions/runs/47871819000): backend 79/79, additional backend evaluation 9/9, isolated evaluation contract 12/12, frontend demo build and screenshot succeeded.
- [Fast source CI](https://github.com/shivangisrivastava013/fieldworker-capstone/actions/runs/47871818852): 31/31 syntax and 21/21 isolated tests passed.
- See [latest CI summary](../../evaluation/SPRINT6_FINAL_CI.md). The counts are separate executions, not a single additive unique-test metric.

## Immediate acceptance runbook
1. Verify Node 22 and dependency installation in the working repository.
2. Preserve existing passing CI logs; optionally repeat `cd backend && npm test` for local reproducibility.
3. Run `cd frontend && npm run start:demo`; record review, builder, publish, pack version and subscription preview.
4. For approved **dev-only** credentials run `npm run check:env`, `npm run smoke:model`, `npm run eval:forms`, `npm run e2e:import`.
5. Validate database migrations and role boundaries with the sponsor before marking production acceptance.
6. Link those logs/screenshots to the workbook; do not infer acceptance from source presence.

## Source locations
- Imported working code: https://github.com/shivangisrivastava013/fieldworker-capstone/tree/main/implementation/AIForms
- Source provenance and original contributor attribution: [implementation/SOURCE_PROVENANCE.md](https://github.com/shivangisrivastava013/fieldworker-capstone/blob/main/implementation/SOURCE_PROVENANCE.md)
- [Local runner](https://github.com/shivangisrivastava013/fieldworker-capstone/tree/main/implementation/AIForms/RUN_LOCAL.md)
- [Demo](https://github.com/shivangisrivastava013/fieldworker-capstone/tree/main/implementation/AIForms/frontend/DEMO.md)
- [Backend contracts](https://github.com/shivangisrivastava013/fieldworker-capstone/tree/main/implementation/AIForms/backend/FORM_INGESTION.md)
- [Replay evaluation](https://github.com/shivangisrivastava013/fieldworker-capstone/tree/main/implementation/AIForms/backend/eval/results/ff-0.1.0-replay.md)
