# Final Sprint 6 | Five-minute software demonstration

**Source:** https://github.com/shivangisrivastava013/fieldworker-capstone/tree/main/implementation/AIForms  
**Primary entry point:** `implementation/AIForms/frontend/DEMO.md` and `implementation/AIForms/RUN_LOCAL.md` in this capstone repository.  
**Setup:** Node 22; in `implementation/AIForms/frontend/`, run `npm install --legacy-peer-deps` and `npm run start:demo`; open http://localhost:3000. Requires a browser and internet for Form.io CDN styling. The UI is the visual proof of life.

## Presenter script and timings
| Time | Screen / action | Suggested narration |
|---|---|---|
| 0:00-0:30 | Title, problem | “Organizations receive paper/PDF form designs that must be reconstructed in a digital form system. We built a review-first ingestion and community-pack workflow.” |
| 0:30-1:20 | Import Form; click **Replay real GPT-4.1 result** | “This is a saved result captured earlier for our fictional sample PDF, not a live model call. The system pairs the PDF with structured candidate fields and highlights uncertain elements.” |
| 1:20-2:20 | Fields tab; Needs review only; rename Dx; inspect source page | “The reviewer sees confidence indicators, can locate source pages, correct labels and required flags, and explicitly controls what is published.” |
| 2:20-3:00 | Builder, then Preview; Publish dialog | “Validated fields become a Form.io definition. Here is the editable builder and the renderable form. Publishing attaches metadata and creates a reusable community form in demo storage.” |
| 3:00-4:05 | Form Packs; edit/create a pack, new version with change notes | “Administrators group forms by business type and state, publish pack versions and record change notes.” |
| 4:05-4:35 | Customer view (preview); subscribe and unsubscribe | “The customer preview simulates pack enrollment. Individually subscribed forms remain after unsubscribing from a pack.” |
| 4:35-5:00 | Evaluation and next steps | “Our stubbed backend supports the workflow; the single-form replay demonstrated the evaluation harness, not real-world accuracy. Next are live database/API acceptance, broader evaluation and deployment hardening.” |

## Critical demonstration integrity
- **`npm run start:demo` is simulated and localStorage-backed.** Do not say published forms reached a live database.
- Use **Replay real GPT-4.1 result** only to show a previously captured response. Do not say it called a live model during the presentation.
- Demo mode intentionally rejects arbitrary uploaded PDFs. For a live PDF, the optional `serve:import` and `start:live` path requires approved Azure credentials; it has separate data limits and is not needed for the classroom demonstration.
- The customer view is a preview, not a built FieldWorker customer application.
- The replay option accuracy was 0%. Do not mask that metric.

## Fallbacks
- If builder/preview styles are missing, confirm the browser can load cdn.form.io.
- If local port 3000 is busy, use a different `PORT`.
- If the presentation environment is unreliable, show a **recorded five-minute local walkthrough** captured in advance. The deck is narration support, not a substitute for proof of the software.
- Never show secrets, customer records, real credentials or confidential sponsor data.

## Instructor evidence checklist
- Screen recording (5 min or less), link with accessible permissions.
- Working source branch and exact commit SHA.
- Source/evaluation evidence: `implementation/AIForms/backend/eval/results/ff-0.1.0-replay.md`.
- Final Sprint 6 workbook and technical report.
