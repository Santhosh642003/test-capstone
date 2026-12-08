# Sprint 6 | Instructor submission index

**Course:** NJIT YWCC 691, Fall 2026  
**Project:** FieldWorker AI Form Ingestion and Community Form Packs  
**Scope:** Sprint 6 academic submission, not sponsor production deployment  
**Team:** Shivangi Srivastava, Santhosh Naik, Ashwitha (surname confirmation pending)

## Start here
1. **Backlog, sprint retrospective, rubric and engineering journal:** the original-format Excel workbook, submitted separately and linked in this repository after instructor-approved upload. Do not substitute an exported PDF for the workbook.
2. **Working implementation:** [AIForms source](../../../implementation/AIForms/) and [local setup](../../../implementation/AIForms/RUN_LOCAL.md), with Node 22.
3. **Sprint 6 final report:** [SPRINT6_FINAL_REPORT.md](../SPRINT6_FINAL_REPORT.md).
4. **Final acceptance and evidence matrix:** [SPRINT6_ACCEPTANCE.md](SPRINT6_ACCEPTANCE.md).
5. **Latest CI/test evidence:** [SPRINT6_FINAL_CI.md](SPRINT6_FINAL_CI.md).
6. **Five-minute UI demonstration:** [DEMO_RUNBOOK.md](../DEMO_RUNBOOK.md) and [DEMO_EVIDENCE_CHECKLIST.md](../DEMO_EVIDENCE_CHECKLIST.md).
7. **Technical handoff and risk boundaries:** [TECHNICAL_HANDOFF.md](../TECHNICAL_HANDOFF.md), [RELEASE_ACCEPTANCE_MATRIX.md](../RELEASE_ACCEPTANCE_MATRIX.md).

## Video and optional slide deck
- **Video:** [Sprint 6 five-minute software demonstration](https://drive.google.com/file/d/1qi5XdW56s1nFcAQ2UssvsZJCa06hzmb-/view?usp=sharing). Instructor access to this Drive file must be verified.
- **Presentation slides:** A supporting slide deck has been prepared; it is **not a substitute for the rubric's software demonstration**. Whether a separate PPTX upload is required depends on course instructions. The rubric in the workbook emphasizes the concise functional video.
- **Excel workbook:** Prepared locally as an editable .xlsx. Actual team hours and one teammate surname must be confirmed before final submission. Add an instructor-accessible file/reference here after uploading it.
- **Submission platform:** Instructor/Course LMS submission is a separate manual step.

## Reproduce the demo
```powershell
git clone https://github.com/shivangisrivastava013/fieldworker-capstone.git
cd fieldworker-capstone/implementation/AIForms/frontend
npm ci --legacy-peer-deps
npm run start:demo
```
Open http://localhost:3000. The demo uses saved replay/simulated data and browser localStorage; it does not make a new Azure model call or publish to a live SQL database.

## Source and verification
- [Merged working source](../../../implementation/AIForms/), [source attribution](../../../implementation/SOURCE_PROVENANCE.md), and repository history (PRs #1–#12 and #15).
- [Main full CI (passed)](https://github.com/shivangisrivastava013/fieldworker-capstone/actions/runs/47871819000): 79/79 backend tests, 9/9 additional backend regression/evaluation step tests, 12/12 isolated evaluation contract tests, successful frontend demo build and screenshot artifact.
- [Main fast source checks (passed)](https://github.com/shivangisrivastava013/fieldworker-capstone/actions/runs/47871818852): 31/31 syntax checks, 21/21 isolated tests.
- **Accuracy boundary:** fictional two-page replay: field recall 100%, type accuracy 94.7%, strict option accuracy **0%**, not representative live-model accuracy. Historical report of 18 Azure calls is separate and reports structural validation only.

## Privacy and ownership
The repository is private. The instructor must be given access by an authorized maintainer, and any sponsor confidentiality restrictions remain in force. Never submit credentials, raw customer data, or production artifacts. Software transfer to official FieldWorker repositories and production acceptance are explicitly outside the Sprint 6 course-submission work.
