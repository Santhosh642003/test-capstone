
# PDF Baseline Experiment

## Purpose

Evaluate the existing FieldWorker GPT-4.1 PDF ingestion approach before introducing additional parsing infrastructure.

## Initial Pipeline

PDF -> GPT-4.1 -> Structured JSON -> Validation -> Form.io

## Planned Implementation

1. Load an approved test PDF.
2. Send it to the existing Azure OpenAI workflow.
3. Save the structured response.
4. Validate the response.
5. Compare it with reference annotations.
6. Record accuracy and latency.
7. Test the resulting form in Form.io.

## Current Status

Experiment design complete. API integration and benchmark execution are pending.

## Dependencies

- Access to an approved Azure OpenAI test environment
- Approved sample PDF forms
- Confirmed Form.io component schema
- Sponsor confirmation of the integration approach

## Security

Do not commit API keys, environment files, customer data, or confidential PDFs.
