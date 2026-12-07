# Historical live-model observations: October 30, 2026

**Provenance:** Team report **"AI Form Ingestion: First Real-Model Results and Findings"**, dated October 30, 2026 and attributed to Santhosh Naik. This page summarizes that report for the final capstone handoff. It is **historical teammate-reported evidence**, not a fresh rerun by the final integration audit.

## What the original report supports
- The team made **18 real Azure OpenAI GPT-4.1 calls across four forms**, including three publicly sourced state forms and one fictional sample.
- Those calls used prompt `ff-0.1.0`, temperature 0, JSON mode with PDF file input; the **18 outputs parsed and passed the project's Form.io subset validator with zero validation errors**.
- Structural validity is **not the same as field recall or semantic correctness**. No representative real-form gold set was scored.
- The team's measured latency on these calls varied by form, roughly **8.1 to 86.7 seconds**, and tokens per page varied approximately **1,644 to 4,280**, as detailed below.
- Repeated real calls were not identical. Indiana reported 53 fields across three compared calls; New Jersey varied from 47 to 51 fields, with label overlap averaging 0.899.

| Form (team-reported) | Pages | Runs | Observed latency | Tokens/page | Generated fields |
|---|---:|---:|---|---|---|
| Fictional ISP sample | 2 | 3 | 8.1–24.0 s | 1,644–1,689 | 19 |
| Texas H1700-3 | 1 | 4 | 27.5–29.7 s | 4,277–4,280 | 15 |
| Indiana 51041 | 3 | 5 | 71.3–86.7 s | 3,114–3,140 | 53 |
| NJ A7UIR | 2 | 6 | 45.6–53.1 s | 3,282–3,519 | 46–51 |

## Notable source-PDF observations
- Indiana: an office-use-only block was omitted across runs examined; write-in blanks and "Yes / Not Applicable" pairs had semantic issues; one run generated an extra "Family" option.
- New Jersey: code legends were returned as plain text instead of select choices; some write-in fields were missing; page-header duplicates varied by run.
- Texas: all 15 inputs were reportedly present in the reviewed run, but repeated generic labels lacked contextual roles; confidence was uniformly high and not discriminative.
- Replay-only regression: the separately committed **fictional captured replay** has seven exact option discrepancies identified by `scripts/audit-option-replay.js`. Its option-set score is not evidence of all 18 live outputs.

## Why the evidence must stay separate
1. **Historical live-model invocation:** 18 Azure calls were reported by a teammate in October. Their raw credentials and services are unavailable for independently reproducing them here.
2. **One fictional real-model evaluation in the original report:** 89.5% recall and precision with 100% type and option accuracy were reported for that particular run, but it is not a representative accuracy benchmark.
3. **Stored fictional replay fixture in source control:** score report shows 100% recall, 94.7% type accuracy, and 0% option-set accuracy. This fixture is different from the earlier result and cannot be conflated with it.
4. **CI/source verification:** tests establish validation and metric behavior, not new Azure calls or real database persistence.

## Outstanding production gates
- Approved development database and migration execution
- Authenticated MIS API integration, Blob storage, cross-company permission controls
- Gold-set evaluation across representative real forms, held-out from prompt tuning
- Review-time and actual per-form model cost
- Long-form ingestion acceptance and end-to-end UI workflow

## Security note
The same historical report identified a hard-coded New Relic logging credential in the working backend and warned that earlier source archives contained environment files with secrets. The capstone copy now reads the New Relic key from `NEW_RELIC_LICENSE_KEY` rather than a literal; **the credential still requires sponsor rotation** and historical/public copies require independent remediation. Do not place any actual key, tenant, or customer document in this report or the submission workbook.
