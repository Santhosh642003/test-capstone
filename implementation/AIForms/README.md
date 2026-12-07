# AI Form Ingestion & Community Form Packs (NJIT Capstone 2026, Project 2)

- `frontend/` — MIS front end: Import Form (PDF → Form.io draft review/publish) and Form Packs. Demo mode needs no backend or login. See `frontend/DEMO.md`, plan in `frontend/AI_PLAN.md`.
- `backend/` — FWAPI additions: ingestion pipeline, import/pack endpoints, SQL migration, prompt doc, eval harness, tests. See `backend/FORM_INGESTION.md`.
- `RUN_LOCAL.md` — how to run everything locally (Node 22), troubleshooting, and what is real vs simulated.

Status: the demo UI and backend (with model/SQL/blob stubs and mock tests) are built. A team report dated October 30, 2026 records 18 real GPT-4.1 calls across four forms (three public state forms plus a fictional sample), with structurally valid Form.io output; that historical evidence does not establish field accuracy on a representative gold set. Live SQL/Blob, authenticated MIS integration, and production deployment are still unverified. See ../../docs/final/HISTORICAL_LIVE_MODEL_FINDINGS.md.

No secrets are committed; copy `.env.example` to `.env` in each folder and fill in your own values.
