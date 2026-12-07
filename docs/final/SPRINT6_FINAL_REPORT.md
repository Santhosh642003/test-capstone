# Sprint 6 | Final Capstone Report

**NJIT YWCC 691 · FieldWorker AIForms · December 6, 2026**

## Executive summary
Across six sprints, the team moved from analyzing the existing PDF/model path and parser alternatives to a prototype for turning PDF forms into reviewable Form.io definitions and organizing reusable forms into subscribable community packs. The final handoff consolidates code references, demonstration instructions, evaluation evidence, QA results, known limitations and the sponsor's next steps.

The final deliverable is best described as a **demonstrable, integration-ready prototype with mocked backend coverage**, not a fully verified production rollout.

## Product workflow
1. An MIS administrator chooses the bundled sample or replays a previously captured model output.
2. Import shows a PDF beside the proposed Form.io fields, confidence/review flags and source-page references.
3. The reviewer edits labels, types and required flags and uses Form.io Builder/Preview.
4. The reviewed form is published with relevant metadata and may be added to a community pack.
5. A published pack can have a new version with change notes. The customer-preview surface illustrates subscribe/unsubscribe and retention of separately subscribed forms.

In pure demo mode, model results are simulated or saved/replayed and form/pack state resides in browser localStorage. Arbitrary uploaded PDFs are rejected rather than silently receiving the sample's fields. The optional live import mode calls a configured Azure model for a dropped PDF, while pack publication remains in the browser demo store.

## Architecture and evidence trail
- Frontend: React MIS UI, PDF viewer, Form.io Builder/Preview, publishing dialog and pack management.
- Backend: Import job API, PDF text-layer and page-count prechecks, chunked model requests, deterministic schema repair and validation, form publishing and pack handlers.
- Data design: SQL Server migration for form packs, pack versions, subscriptions and provenance; migration not evidenced as executed on a sponsor database.
- Evaluation: an executable harness and one fictional gold/replay fixture. A captured model response also supports demo replay, but is not the same as a verified production benchmark.
- Code (in this capstone repository): https://github.com/shivangisrivastava013/fieldworker-capstone/tree/main/implementation/AIForms
- Capstone evidence: https://github.com/shivangisrivastava013/fieldworker-capstone

## Sprint progression
| Sprint | Focus | Traceable handoff |
|---|---|---|
| 1 | Existing pipeline, parser and model survey | PR #1 research/architecture materials |
| 2 | Evaluation contract, schema validator, Form.io conversion prototype | PRs #2-4 |
| 3 | Ingestion and form-pack prototype | PR #5 |
| 4 | Backend/Frontend snapshots and mock-backed verification | PR #6 |
| 5 | Regression results and unresolved acceptance issues | PR #7, merged |
| 6 | Source reconciliation, final QA audit, reproducible demo, report and handoff | Final handoff PR |

## Verified evidence
- 25 selected JavaScript files from the working-source ZIP passed `node --check` on Node v22.16.0 in the Sprint 6 static audit.
- Historical Sprint 4 supplied log: 24/24 mocked backend tests passed, 0 failed.
- Historical Sprint 5 supplied report: 26 tests reported, 24 passed, 0 failed assertions, 2 cancelled test-file executions. This was **not** a clean suite result.
- Replay fixture: **one fictional two-page form**; 100% recall, 100% precision, 94.7% type accuracy, 0% strict option accuracy, 100% required-field accuracy, and 1/1 structurally valid. Replay generated 0 tokens, so its ~0.3s value is replay processing, not live model latency.
- The working repository documents a 41-test stubbed backend suite; this final audit did **not** install dependencies or rerun it, and makes no passing claim for that count.

## Evaluation interpretation
This evidence establishes that the prototype flow, evaluation harness, baseline fixtures and major code paths exist. It does **not** establish representative model quality, cloud infrastructure reliability, actual end-user review time, cost per form or enterprise-grade authenticated integration. The 0% option score is a specific quality gap, not an acceptable hidden metric.

## Risks and next actions
1. Re-run `npm test` on Node 22 in a prepared environment and resolve any cancellations.
2. Run the browser demo end-to-end and record a short screen capture. Use `frontend/DEMO.md` and the final runbook.
3. With sponsor-authorized credentials, perform `check:env`, `smoke:model`, `eval:forms`, and `e2e:import`, recording outputs and model/cost data.
4. Validate SQL migration, permission boundaries, historical form version preservation, and cross-company sync on approved dev infrastructure.
5. Expand the gold dataset to representative documents, with a separate strict-options error analysis and review-time measurement.
6. Obtain sponsor permission and instructor access before sharing code or PDF samples.

## Final assessment
The core engineering value is the **human-in-the-loop form conversion and distribution workflow**, supported by a repeatable demo and source-level implementation. Sprint 6 makes the distinction between demonstrable functionality and production acceptance explicit, leaving the sponsor a concrete, prioritized path to integration.
