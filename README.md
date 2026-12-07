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

The source snapshot was copied from [Santhosh642003/test-capstone, `capstone/form-ingestion`](https://github.com/Santhosh642003/test-capstone/tree/capstone/form-ingestion), pinned to commit `8ddb05b62401afd38ee0ff4a91e521e450dbe46e`, through merged [PR #9](https://github.com/shivangisrivastava013/fieldworker-capstone/pull/9). Existing sprint snapshots remain in `src/`. The imported source omits unrelated `backend/files/` documents/logs and does not contain generated `node_modules` or local secrets.

### Quick demo

```bash
cd implementation/AIForms/frontend
npm ci --legacy-peer-deps
npm run start:demo
```

Open `http://localhost:3000`. Demo mode runs without a backend login and supports sample/replay workflows. It is **not** a live model call. To use the optional live ingestion path, follow the environment and authorization guidance in `RUN_LOCAL.md`.

### Automated checks

A GitHub Actions workflow, [AIForms Source Checks](.github/workflows/aiforms-source-checks.yml), runs Node.js syntax checks and **10 dependency-free backend tests** for environment/configuration and prompt generation. It deliberately does **not** claim that full backend tests, frontend browser tests or external service integration passed.

For the complete backend suite, install backend dependencies on Node 22 and run `npm test`. An earlier offline verification environment could not install its complete dependency tree.

## Final project documents

- [Sprint 6 final report](docs/final/SPRINT6_FINAL_REPORT.md)
- [Five-minute demo runbook](docs/final/DEMO_RUNBOOK.md)
- [Technical handoff](docs/final/TECHNICAL_HANDOFF.md)
- [Release acceptance matrix](docs/final/RELEASE_ACCEPTANCE_MATRIX.md)
- [Sprint 6 fresh-test verification](evaluation/SPRINT6_FRESH_TEST_RUN.md)
- [Sprint 6 verification summary](evaluation/SPRINT6_VERIFICATION.md)
- [Sprint 5 verification](evaluation/SPRINT5_VERIFICATION.md)

## Evidence boundaries

- **Verified:** Code snapshot, final PRs #7–#9 merged, selected Node.js syntax checks and dependency-free unit tests.
- **Documented but not fully accepted:** Backend handlers for ingestion, publishing, subscriptions and pack versioning; browser demo workflow; mocked regression test coverage.
- **Not demonstrated as production-ready:** Authorized Azure OpenAI/SQL/Blob integration, full current end-to-end tests, deployment, and representative real-world model accuracy.

The one-form replay benchmark used a **fictional sample**, not real-world test coverage (100% field recall, 94.7% field-type accuracy, 0% strict option accuracy for that one sample). Do not use these numbers as live-model accuracy claims.

**Access and confidentiality:** The capstone repository is private. Provide graders authorized access, and confirm the sponsor permits any sharing of implementation or sample material.

## Security follow-up
The imported upstream source previously included a hard-coded third-party logging key. The current capstone patch replaces it with an environment variable, but **the exposed credential must be rotated by the authorized owner** and historical/public copies require review. Never use production credentials in a course demonstration.
