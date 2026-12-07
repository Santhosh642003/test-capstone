# Option extraction failure analysis | December 2026

## Executive finding
A captured response for the **fictional** `sample-isp-intake` PDF contains two choice groups. A source-to-gold audit finds **7 discrete discrepancies**: **5 missing option labels and 2 incorrect stored option values**. These are errors in the *saved replay artifact*, not measured performance across real documents.

The existing score file recorded strict option-set accuracy **0%**, while field recall was **100%** and type accuracy **94.7%**. These numbers are from a single fictional replay only and must not be generalized.

## Reproducible command
From `implementation/AIForms/backend`:
```bash
node scripts/audit-option-replay.js
node --test test/optionAudit.test.js
```

## Exact mismatches in the saved fixture

| Group | Problem | Gold/reference | Captured replay |
|---|---|---|---|
| Living Arrangement | Missing choice | Group home / `groupHome` | Not present |
| Support Needs | Incorrect stored value | Mobility assistance / `mobilityAssistance` | `m` |
| Support Needs | Missing choice | Communication support / `communicationSupport` | Not present |
| Support Needs | Missing choice | Medication administration / `medicationAdministration` | Not present |
| Support Needs | Missing choice | Behavioral support / `behavioralSupport` | Not present |
| Support Needs | Incorrect stored value | Personal care / `personalCare` | `p` |
| Support Needs | Missing choice | Transportation / `transportation` | Not present |

## Actual engineering change
The evaluation function `scripts/evalMetrics.js` previously checked option **labels only**. Matching labels could conceal an incorrect Form.io **stored value**, which would corrupt downstream answers. The updated option comparison evaluates both **(label, value)** pairs.

A new adversarial test suite checks: missing gold fields, invented fields, incorrect choice labels and values, required-field errors, and unsupported component types. It does not fabricate model runs.

## Remediation recommendations
1. Human reviewers must inspect every radio, checkbox group and select list before publication; a plausible label is insufficient if the stored value is wrong.
2. Add a *source-PDF option checklist* to the review stage when the source is readable; compare expected count, label and value, with manual confirmation for uncertain sources.
3. Obtain permission to create a multi-agency evaluation dataset, stratified by tables, choice controls, scanned PDFs and multi-page forms.
4. Report macro and per-form option fidelity with denominators, confidence intervals when appropriate, and clear separation between **live-model** and **replay** modes.
5. Re-run the approved gold set after any prompt or model change; only report measured data with raw logs.

## Acceptance and limitations
- The audit can prove seven issues exist in the **captured sample replay**. It cannot prove a live-model correction.
- The code fix improves **measurement integrity**, not model generation quality.
- Full backend CI, React demo build and live Azure integration are independent release gates.
