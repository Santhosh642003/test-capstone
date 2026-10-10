
# Sprint 2 - PDF Form Ingestion Evaluation Plan

## Objective

Evaluate how accurately FieldWorker's existing Azure OpenAI GPT-4.1 workflow converts PDF state forms into structured, Form.io-compatible representations.

## Approaches

### Baseline A - Native PDF Processing
PDF -> Azure OpenAI GPT-4.1 -> Structured JSON -> Validation -> Form.io

### Experimental B - Parser-Assisted Processing
PDF -> PyMuPDF -> GPT-4.1 -> Structured JSON -> Validation -> Form.io

## Test Dataset

Start with 3-5 approved, representative state forms.

Include:
- Simple text-based forms
- Forms containing checkboxes and radio buttons
- Forms with tables or repeating sections
- Multi-page forms

Use only approved, non-sensitive PDFs.

## Evaluation Metrics

### Field Recall
Correctly identified fields / Total expected fields

Target: >= 85%

### Component Type Accuracy
Correctly mapped component types / Evaluated matched fields

Target: >= 90%

### JSON Validity
Percentage of generated outputs passing structural validation.

### Render Success
Percentage of generated forms that render successfully in Form.io.

Target: 100% of accepted drafts

### Review Time
Time required for a human to correct a generated form.

Target: <= 10 minutes for a typical 2-4 page form

## Procedure

1. Select approved test PDFs.
2. Manually identify expected fields and their types.
3. Create reference JSON annotations.
4. Run each PDF through the baseline.
5. Validate generated JSON.
6. Compare generated fields against reference annotations.
7. Record errors and processing time.
8. Repeat with parser-assisted processing.
9. Compare results using identical test PDFs.

## Deliverables

- Test dataset inventory
- Reference annotations
- Generated outputs
- Evaluation scripts
- Metrics report
- Architecture recommendation

## Current Status

Planning complete. No model benchmark results have been collected yet.
