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
- **Latest successful CI on hardened release commit `2cfacda300f7cab0f197ebcfbd0254d941235148`**: 31/31 JavaScript syntax checks, 21/21 isolated source checks, 79/79 dependency-installed backend tests, 9/9 additional backend evaluation-step tests, and 12/12 isolated evaluation-contract tests, with 0 failures or cancellations. The frontend demo build and automated headless screenshot capture also passed. See [SPRINT6_FINAL_CI.md](../../evaluation/SPRINT6_FINAL_CI.md) and [GitHub Actions](https://github.com/shivangisrivastava013/fieldworker-capstone/actions/runs/47871819000). Separate test commands may overlap; do not add them into one unique test count.
- **Historical Sprint 4 supplied log**: 24/24 mocked tests passed. **Historical Sprint 5 supplied report**: 24 passed, 2 cancelled; its original test run was not clean. The earlier Sprint 6 audit checked 25/25 JavaScript syntax files but did not rerun the backend suite, later superseded by the CI results above.
- **Historical teammate real-model report (October 30)**: 18 genuine Azure GPT-4.1 requests across four PDFs, with 0 Form.io structural validation failures reported. This is not a representative field-accuracy assessment or authenticated database test.
- **Fictional replay fixture**: one two-page form with 100% field recall, 100% precision, 94.7% type accuracy, **0% strict option accuracy**, 100% required-field accuracy and structural validity 1/1. The option audit identified 5 omitted choice labels and 2 wrong stored values. Replay generated zero model tokens and its processing time is not live inference latency.
- **Course demonstration**: timed localStorage/replay script and a passing automated browser screenshot are available; **a narrated five-minute human walkthrough has not been supplied**.


## Evaluation interpretation
This evidence establishes that the prototype flow, evaluation harness, baseline fixtures and major code paths exist. It does **not** establish representative model quality, cloud infrastructure reliability, actual end-user review time, cost per form or enterprise-grade authenticated integration. The 0% option score is a specific quality gap, not an acceptable hidden metric.

## Risks and next actions
1. Preserve the **already passed** final backend and frontend CI logs, and link the [verified results](../../evaluation/SPRINT6_FINAL_CI.md) from the workbook.
2. Run the browser demo end-to-end and record a short screen capture. Use `frontend/DEMO.md` and the final runbook.
3. With sponsor-authorized credentials, perform `check:env`, `smoke:model`, `eval:forms`, and `e2e:import`, recording outputs and model/cost data.
4. Validate SQL migration, permission boundaries, historical form version preservation, and cross-company sync on approved dev infrastructure.
5. Expand the gold dataset to representative documents, with a separate strict-options error analysis and review-time measurement.
6. Obtain sponsor permission and instructor access before sharing code or PDF samples.

## Sprint 6 submission status
The software implementation and automated verification are complete for the documented prototype scope. Before instructor submission, confirm the team's real hours, backlog statuses and contributions in the workbook; record a <=5-minute browser walkthrough; share the recording and private repository with the instructor; and ensure submission files contain no secrets or restricted customer data. The official FieldWorker-repository transfer and live staging acceptance belong to a later sponsor handoff, not this Sprint 6 submission.

## Final assessment
The core engineering value is the **human-in-the-loop form conversion and distribution workflow**, supported by a repeatable demo and source-level implementation. Sprint 6 makes the distinction between demonstrable functionality and production acceptance explicit, leaving the sponsor a concrete, prioritized path to integration.
