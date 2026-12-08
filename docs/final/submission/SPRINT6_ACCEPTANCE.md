# Sprint 6 acceptance and evidence | academic scope

**As of December 7, 2026.** Statuses distinguish implemented functionality, simulated demonstration, automatically tested behavior, and real service integration. The original five-part grading rubric is retained in the Excel workbook.

| Rubric / requirement | Current evidence | Status | Remaining instructor-facing action |
|---|---|---|---|
| Backlog management (20%) | Master Sprint Backlog and Sprint 6 Retrospective in editable workbook, 8 documented workstreams | **Prepared, needs team confirmation** | Confirm owners, final statuses, MoSCoW/task granularity, and actual hours. Estimates must not be labeled timesheets |
| Technical velocity (30%) | Merged PRs #1–#12 and #15, working implementation under `implementation/AIForms/`, runnable replay mode | **Source delivered** | Verify each Must-Have is aligned to actual scope, not future production integration |
| Code quality and DevOps (20%) | Final CI run 47871819000 passes; fast source checks 47871818852 pass; source provenance documented | **Automated verification passed** | Link evidence in final workbook, review PR discussions for peer review; passing CI does not prove peer review |
| Critical reflection (15%) | Sprint 6 Retrospective and technical risk documents describe option errors, simulated vs live boundaries, credential rotation, SQL/auth gaps | **Draft complete** | Validate factual team learning, Start/Stop/Continue and effort before final |
| Demo and evidence (15%) | React demo build, headless screenshot artifact, timed runbook, saved GPT-4.1 replay | **Automated proof only; narrated video pending** | Record and share a <=5-minute real browser walkthrough; identify replay/localStorage clearly |
| PDF prechecks and chunked AI pipeline | Imported backend and passing mock tests | **Implemented and tested with stubs** | Live Azure and service acceptance is outside Sprint 6 |
| Form.io editor, review and publish workflow | React source, demo build and script | **Simulated browser workflow prepared** | Capture browser review/correction and publish in recording |
| Pack versioning and subscription preview | Source and mocked tests | **Implemented/mock-backed** | Capture version notes, subscribe/unsubscribe in recording |
| Evaluation | Fictional replay, historical team report, option audit, adversarial scoring tests | **Evidence captured; quality gap remains** | Report 0% strict option accuracy prominently; do not call the replay a live benchmark |
| Private repository accessibility | GitHub source and docs exist | **Needs manual permissions check** | Grant grader authorized access; verify video access |
| Security and real deployment | Security code patches merged; issues #13 and #14 open | **Not production accepted** | Sponsor-owned rotation and staging review after course submission |

## Evidence that can be marked passed
- **Node syntax:** 31/31 checks on merged hardening commit, zero failures.
- **Isolated backend checks:** 21/21, zero failures or cancellations.
- **Backend `npm test`:** 79/79, zero failures or cancellations.
- **Additional backend evaluation step:** 9/9, zero failures or cancellations.
- **Isolated evaluation-contract suite:** 12/12, zero failures or cancellations.
- **Frontend:** demo build succeeded, automated headless screenshot artifact uploaded.
- Exact evidence is linked in [SPRINT6_FINAL_CI.md](SPRINT6_FINAL_CI.md). Counts from distinct suites are **not combined into one unique-test total**.

## Known limitations
1. In `start:demo`, the browser uses a saved real-model response **replayed**, not a fresh Azure invocation, and localStorage, not SQL persistence.
2. Replay metrics came from **one fictional two-page fixture**: 100% field recall, 94.7% type accuracy, **0% strict option accuracy**. Seven option discrepancies were audited (five omitted choices and two incorrect stored values).
3. A teammate's historical Oct 30 report documents 18 real Azure GPT-4.1 calls on four forms and 0 Form.io subset validation failures. This does not establish representative semantic accuracy or any live SQL/Blob deployment.
4. Real identity/tenant isolation, database transactions, Blob persistence, failure recovery, model cost, human correction time, and production permission boundaries were not accepted on sponsor infrastructure.
5. Authorized sponsor must rotate historically exposed EVV and New Relic credentials. Current-source patches do not revoke credentials in old commits.
6. The final narrated software recording, actual personal hours, teammate name confirmation and instructor access require human action.

## Explicit out-of-scope
Pushing to sponsor-managed GitHub repositories, executing SQL migrations, production deployment, and resolving sponsor-owned cloud/credential issues are **not required to close the Sprint 6 academic software delivery** unless separately mandated by the professor.
