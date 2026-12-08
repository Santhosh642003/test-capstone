# Sprint 6 | Final verified continuous-integration evidence

**Evidence date:** December 7, 2026.  
**Verified hardened release commit:** `2cfacda300f7cab0f197ebcfbd0254d941235148`.  
**Latest submission documentation commit:** PR #15 changed only submission-facing links afterward. These numerical test results come from the hardened release commit, not from a new run on later documentation-only commits.

## CI runs and observed outcomes

| Check/job | Evidence run | Result |
|---|---|---|
| JavaScript source syntax | [Source Checks 47871818852](https://github.com/shivangisrivastava013/fieldworker-capstone/actions/runs/47871818852) | **31/31 passed** |
| Isolated Node source/option/credential/metrics checks | same run | **21/21 passed**, 0 failed, 0 cancelled |
| Dependency-installed backend `npm test` | [Full Release Verification 47871819000](https://github.com/shivangisrivastava013/fieldworker-capstone/actions/runs/47871819000) | **79/79 passed**, 0 failed, 0 cancelled |
| Additional backend evaluation step | same full run | **9/9 passed**, 0 failed, 0 cancelled |
| Isolated AJV evaluation contract checks | same full run, separate job | **12/12 passed**, 0 failed, 0 cancelled |
| Frontend `npm run build:demo` | same full run | **Succeeded** |
| Automated headless browser screenshot artifact | same full run | **Uploaded** (`aiforms-demo-build-and-screenshot`) |

The 79, 9, 12 and 21 results are separate test invocations and can overlap. They are not presented as 121 unique tests. The screenshot artifact is proof of a browser rendering check, **not** a narrated click-through or complete interactive UX acceptance.

## Comparison with earlier reports
- Initial Sprint 6 audit: 25/25 `node --check` syntax passes and no dependency-installed rerun. Historical snapshot, not the final CI.
- Previous hardened intermediate release: 29/29 syntax, 15/15 isolated tests, earlier 56/56 backend test step. Superseded by the complete **31/21 and 79/9/12** outcomes above.
- Sprint 5 historical 24 passed, 2 cancelled. Do not silently rewrite historical failures. The new hardened release is clean and separately evidenced.

## What CI does not establish
- Fresh Azure OpenAI inference accuracy on a representative approved form corpus.
- Actual authentication/authorization with the sponsor's tenant and identity policy.
- SQL Server migration, publishing transactions or Azure Blob Storage integration on authorized staging.
- Production security signoff, credential rotation, data retention or service restart recovery.
- A recorded five-minute human-led end-to-end demonstration.

## Reproduce with Node 22
```powershell
cd implementation/AIForms/backend
npm ci --legacy-peer-deps --no-audit --no-fund
npm test
node --test test/ingestionMetrics.test.js test/sourceHygiene.test.js
cd ../frontend
npm ci --legacy-peer-deps --no-audit --no-fund
npm run build:demo
```

## Submission references
- [Sprint 6 acceptance](../docs/final/submission/SPRINT6_ACCEPTANCE.md)
- [UI demo evidence checklist](../docs/final/DEMO_EVIDENCE_CHECKLIST.md)
- [Original source provenance](../implementation/SOURCE_PROVENANCE.md)
