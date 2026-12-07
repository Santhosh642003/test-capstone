# Technical handoff and reproducibility

## Ownership and boundaries
- Capstone evidence repository: `shivangisrivastava013/fieldworker-capstone` (private).
- Working implementation: `implementation/AIForms/` in this private capstone repository. Source attribution is recorded in `implementation/SOURCE_PROVENANCE.md`.
- Sprint roles: Santhosh (backend/pack synchronization), Ashwitha (frontend/QA), Shivangi (research, evaluation, verification, documentation and delivery). Attribution is a project workstream summary, not an inferred time log.

## Working implementation layout (under `implementation/AIForms/`)
```
backend/
  helpers/formIngestion*.js   # ingestion, prompts, repair/validation
  helpers/form_packs.js      # pack publish/sync and subscriptions
  db/mssql/002_form_packs.sql
  scripts/{check-env,smoke-model,eval-form-ingestion,e2e-import,serve-import}.js
  test/*.test.js
  eval/{gold,pdfs,replay,results}/
frontend/
  src/...                    # MIS Import Form, Form Packs
  DEMO.md
RUN_LOCAL.md
```

## Demo setup (Windows PowerShell)
```powershell
git clone https://github.com/shivangisrivastava013/fieldworker-capstone.git
cd fieldworker-capstone/implementation/AIForms/frontend
npm install --legacy-peer-deps
npm run start:demo
```
Open http://localhost:3000. This mode needs no company login, no SQL migration and no Azure credentials. Do not test arbitrary PDFs in demo mode expecting real extraction.

## Backend tests
```powershell
cd ..\backend
$env:PUPPETEER_SKIP_DOWNLOAD="1"
npm install
npm test
```
Save the full output with process exit code. The current scripts document a 41-test suite but this Sprint 6 handoff only ran a **dependency-free syntax check**, not the full suite.

## Source limitations / technical debt
- Job state is in memory and does not survive service restarts.
- Direct customer-app integration is not completed, only a customer preview exists.
- SQL migration, live Azure Blob and enterprise authorization integration require sponsor dev environment.
- `DEV_AUTH_BYPASS` must never be enabled in production; code documents safeguards, but deployment needs a configuration review.
- Strict option accuracy on the fictional replay is 0%; investigate group/choice extraction.
- A wider gold set and real token, latency, cost and review-time measurements are necessary.
- Form.io styling depends on a CDN in the demo. Prepare a recorded fallback.

## Handoff artifacts
Final report, demo runbook, acceptance matrix and Sprint 6 verification are in this repository. The Excel workbook and narrated slide deck are packaged as downloadable submission artifacts in the capstone conversation.

## Sponsor next decisions
Decide whether to integrate into sponsor MIS and customer applications; approve database migration and source PDF retention policy; confirm enterprise identity/scopes; supply dev-only model/database/blob credentials; set target accuracy, review time and cost thresholds; sign off after real E2E/role-based testing.
