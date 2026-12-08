# Final five-minute demo and evidence capture

This runbook gives the professor a **reproducible browser demonstration** with observable acceptance checkpoints. The presenter must execute it on a working computer. No screenshot or video is claimed until it has actually been recorded.

## Evidence already captured
- Final full CI passed: [run 47871819000](https://github.com/shivangisrivastava013/fieldworker-capstone/actions/runs/47871819000), including the frontend demo build and an automated screenshot artifact.
- Fast syntax/isolated checks passed: [run 47871818852](https://github.com/shivangisrivastava013/fieldworker-capstone/actions/runs/47871818852).
- **Not yet captured:** narrated five-minute browser walkthrough, human-reviewed screenshots of complete interactive flow and an instructor-accessible video URL.
- See [CI evidence summary](../../evaluation/SPRINT6_FINAL_CI.md).

## Prerequisites
- Node.js 22; Chrome or Edge; internet access for the Form.io CDN.
- `cd implementation/AIForms/frontend`
- `npm ci --legacy-peer-deps`
- `npm run start:demo`
- Open http://localhost:3000. Browser mode is **simulation/replay**, not a live model invocation or production DB.
- Recording at 1080p, 16:9; hide personal notifications and developer secrets.

## Timeline and success criteria

| Timeline | Presenter action | Visual proof to capture |
|---|---|---|
| 0:00–0:30 | Open **Admin Tools → Import Form**, explain blank PDF to editable Form.io | Import interface, project goal, no real client data |
| 0:30–1:15 | Click **Replay real GPT-4.1 result** for bundled fictional PDF | Clearly visible **replay** label, progression into review |
| 1:15–2:15 | Review PDF side by side with field manifest; select *Needs review*, correct a short/ambiguous label | Before/after field-label change; flagged state changes |
| 2:15–2:45 | Open **Builder** and **Preview**, confirm corrected definition renders | Field and preview render without crash |
| 2:45–3:20 | Open **Publish**, enter safe fictional metadata, publish | New item in community form list; demo store only |
| 3:20–4:10 | Open **Form Packs**, add/reorder item, publish a new version with change notes | Version increment and visible pack composition |
| 4:10–4:45 | Open **Customer view (preview)**, subscribe and unsubscribe | Pack-tagged items appear; individually subscribed items remain |
| 4:45–5:00 | Summarize verified source/test gates and honest limitations | CI status, replay-only benchmark, final GitHub source |

## Evidence manifest

When recording, save files outside the Git repository (or in an instructor-approved restricted location), with these names:
- `demo-final-5min.mp4`: recorded walkthrough with visible replay/simulation labels.
- `01-import.png`, `02-review-before-after.png`, `03-builder-preview.png`, `04-publish.png`, `05-pack-version.png`, `06-subscribe.png`.
- `backend-test-log.txt`: complete `npm test` output with exit code.
- `frontend-build-log.txt`: complete `npm run build:demo` output with exit code.
- `ci-run-link.txt`: GitHub Actions run URL for the release candidate.

## Failure fallback
1. If live credentials are unavailable, **use the captured replay** and identify it transparently.
2. If the frontend dependencies fail to install, show repository code, architecture, and test evidence, explicitly noting that a functional browser demo was not verified. Do not substitute a staged slide for a recorded running app.
3. If the model yields empty/ambiguous options, show the issue and manual review. **Option-set accuracy is a known limitation**.
4. If the customer preview differs from authenticated real mode, identify the demo-only localStorage behavior.
5. Do not upload sponsor secrets, client PDFs, or proprietary DB data to Canvas.

## Presentation close
> The six-sprint result is a reproducible AI-assisted form-ingestion prototype, with review-before-publish and community-pack workflows. Source and isolated quality checks are documented. The remaining production acceptance gates are real Azure/SQL integration, a representative evaluation dataset, and authenticated end-to-end tests.

## Final proof checklist
- [ ] Demo recording actually captured and reviewed, at most five minutes
- [ ] Backend test log actually captured
- [ ] Frontend build green, link attached
- [ ] CI job results included, failed jobs disclosed
- [ ] Reviewer can open repository/video
- [ ] No private credentials or client data in submission
