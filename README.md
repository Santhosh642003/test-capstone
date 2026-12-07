# FieldWorker AIForms | NJIT YWCC 691 Capstone (Fall 2026)

**Project:** AI Form Ingestion and Community Form Packs  
**Team:** Shivangi Srivastava, Santhosh, Ashwitha  
**Final phase:** Sprint 6, December 2026

## Project outcome
A source-backed prototype demonstrates a PDF-to-Form.io review workflow, a browser-based form editor and preview, community form publishing, pack curation/versioning, and subscription behaviors. The team also produced backend ingestion/pack handlers, mocked tests, a prompt/evaluation harness, and a documented local demonstration mode.

**Two distinct repositories serve different purposes:**
1. **This private capstone repository** contains sprint research, validation, evidence and final handoff documents. Historic prototype snapshots are under `src/`.
2. **[Working code repository](https://github.com/Santhosh642003/test-capstone/tree/capstone/form-ingestion)** contains the runnable MIS front end, backend additions, tests, SQL migration, local setup, and the replay demonstration. Branch: `capstone/form-ingestion`. It is not a production deployment.

## Final deliverables
- [Sprint 6 executive report](docs/final/SPRINT6_FINAL_REPORT.md)
- [Final demonstration runbook](docs/final/DEMO_RUNBOOK.md)
- [Acceptance and evidence matrix](docs/final/RELEASE_ACCEPTANCE_MATRIX.md)
- [Technical handoff](docs/final/TECHNICAL_HANDOFF.md)
- [Sprint 6 verification record](evaluation/SPRINT6_VERIFICATION.md)
- [Previous Sprint 5 verification](evaluation/SPRINT5_VERIFICATION.md)

## Evidence and boundaries
The published one-form evaluation is **replay-only**, based on a fictional sample: field recall 100%, field-type accuracy 94.7%, strict option accuracy 0%, and 1/1 structurally valid. These are **not** live-model or real-world accuracy results.

The working-code documentation includes a replay of a captured GPT-4.1 response and an optional live mode that requires authorized credentials. Demo publication and packs use browser localStorage. Backend tests use stubs/mocks. Live Azure SQL/Blob, authenticated organization integration, and production deployment are **not** established by the supplied evidence.

### GitHub trail
Sprint 1 PR #1; Sprint 2 PRs #2-4; Sprint 3 PR #5; Sprint 4 PR #6; Sprint 5 PR #7 (merged December 6, 2026); Sprint 6 final handoff PR (this submission).

## Reproduce
Use the [working repository's RUN_LOCAL.md](https://github.com/Santhosh642003/test-capstone/tree/capstone/form-ingestion/RUN_LOCAL.md), Node 22, and `frontend/DEMO.md`. Never commit secrets or enable the development auth bypass in production.

**Submission note:** Before giving the grader links, confirm private repository permissions and sponsor confidentiality requirements.
