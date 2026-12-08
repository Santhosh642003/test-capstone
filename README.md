# FieldWorker AIForms | NJIT YWCC 691 Capstone, Fall 2026

**Project:** AI Form Ingestion and Community Form Packs  
**Team:** Shivangi Srivastava, Santhosh, Ashwitha  
**Final submission:** Sprint 6, December 2026

## Project outcome

A source-backed prototype for converting PDF forms into reviewable Form.io drafts, editing and previewing forms, publishing community forms, and curating, versioning and subscribing to form packs. The repository includes the full working-code **snapshot**, sprint research and evidence, reproducible demo instructions, evaluation harnesses, and final technical handoff documentation.

## Code and reproducibility

**The complete working-code snapshot is now included in this repository:**

- [AIForms implementation](implementation/AIForms/), including `backend/`, `frontend/` and the pinned package lockfiles.
- [Run locally](implementation/AIForms/RUN_LOCAL.md), with Node.js 22.
- [Demo runbook](implementation/AIForms/frontend/DEMO.md).
- [Backend integration instructions](implementation/AIForms/backend/FORM_INGESTION.md).
- [Source revision and attribution](implementation/SOURCE_PROVENANCE.md).

The working-code snapshot retains attribution to Santhosh's original development work in the [source provenance record](implementation/SOURCE_PROVENANCE.md). It is pinned to source commit `8ddb05b62401afd38ee0ff4a91e521e450dbe46e`, through merged [PR #9](https://github.com/shivangisrivastava013/fieldworker-capstone/pull/9). Existing sprint snapshots remain in `src/`. The imported source omits unrelated `backend/files/` documents/logs and does not contain generated `node_modules` or local secrets.

### Quick demo

```bash
cd implementation/AIForms/frontend
npm ci --legacy-peer-deps
npm run start:demo
```

Open `http://localhost:3000`. Demo mode runs without a backend login and supports sample/replay workflows. It is **not** a live model call. To use the optional live ingestion path, follow the environment and authorization guidance in `RUN_LOCAL.md`.

### Automated checks

Final verified hardened-release evidence, on commit `2cfacda300f7cab0f197ebcfbd0254d941235148`:
- [Fast Source Checks](https://github.com/shivangisrivastava013/fieldworker-capstone/actions/runs/47871818852): **31 syntax checks** and **21 isolated tests** passed.
- [Full Release Verification](https://github.com/shivangisrivastava013/fieldworker-capstone/actions/runs/47871819000): **79 backend tests**, **9 additional backend evaluation-step tests**, **12 isolated evaluation contract tests**, and frontend demo build/screenshot job passed.
- Separate suites are **not** summed as unique tests. These are code and demo-build checks, not proof of sponsor SQL, Blob or identity integration.

[Complete Sprint 6 CI record](evaluation/SPRINT6_FINAL_CI.md). Use Node 22 to reproduce the tests and demo.


## Final project documents

- **[Sprint 6 submission index](docs/final/submission/README.md)** (recommended starting point)
- [Sprint 6 acceptance and rubric evidence](docs/final/submission/SPRINT6_ACCEPTANCE.md)
- [Latest verified CI evidence](evaluation/SPRINT6_FINAL_CI.md)

- [Sprint 6 final report](docs/final/SPRINT6_FINAL_REPORT.md)
- [Five-minute demo runbook](docs/final/DEMO_RUNBOOK.md)
- [Technical handoff](docs/final/TECHNICAL_HANDOFF.md)
- [Release acceptance matrix](docs/final/RELEASE_ACCEPTANCE_MATRIX.md)
- [Sprint 6 fresh-test verification](evaluation/SPRINT6_FRESH_TEST_RUN.md)
- [Sprint 6 verification summary](evaluation/SPRINT6_VERIFICATION.md)
- [Sprint 5 verification](evaluation/SPRINT5_VERIFICATION.md)

## Evidence boundaries

- **Verified:** Imported working source and final merged PRs #1–#12 and #15; 31 source syntax checks, 21 isolated checks, 79 backend tests, 9 additional backend evaluation tests, 12 isolated evaluation contract tests, and a successful frontend demo build and screenshot artifact on hardened release commit.
- **Documented but not fully accepted:** Backend handlers for ingestion, publishing, subscriptions and pack versioning; mock-backed browser/replay workflow, with narrated click-through recording pending.
- **Not demonstrated as production-ready:** Authorized Azure OpenAI/SQL/Blob integration, full current end-to-end tests, deployment, and representative real-world model accuracy.

The one-form replay benchmark used a **fictional sample**, not real-world test coverage (100% field recall, 94.7% field-type accuracy, 0% strict option accuracy for that one sample). Do not use these numbers as live-model accuracy claims.

**Access and confidentiality:** The capstone repository is private. Provide graders authorized access, and confirm the sponsor permits any sharing of implementation or sample material.

## Security follow-up
The current capstone source no longer embeds the previously identified New Relic and EVV client secrets, but the authorized sponsor must rotate/revoke exposed credentials and review historical/public copies ([Issue #13](https://github.com/shivangisrivastava013/fieldworker-capstone/issues/13)). Sponsor staging acceptance remains separate ([Issue #14](https://github.com/shivangisrivastava013/fieldworker-capstone/issues/14)). Do not use real customer data or production credentials in the course demonstration.
