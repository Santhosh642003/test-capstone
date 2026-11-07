# Sprint 4: AIForms Implementation and Integration Evidence

## Overview

This directory contains a curated snapshot of the AIForms implementation
and supporting evaluation artifacts for the FieldWorker capstone.

The snapshot includes PDF-to-Form.io ingestion logic, schema validation
and repair, evaluation utilities, Form Packs functionality, and relevant
frontend components.

## Directory Structure

- backend/helpers/: Form ingestion, validation, and Form Packs logic
- backend/scripts/: Evaluation scripts and metrics
- backend/test/: Automated tests
- backend/eval/: Sample evaluation fixtures and replay artifacts
- backend/db/mssql/: Form Packs database migration
- backend/prompts/: Form ingestion prompt
- frontend/src/components/: AIForms interface components
- frontend/src/formio/: Client-side Form.io validation
- frontend/src/services/: Form API integration

## Verification

The source snapshot is not a standalone application.

Tests are executed from the separate local AIForms development environment,
which contains the complete application dependencies.

Live Azure OpenAI model evaluation reported by the teammate is separate
from local automated tests and offline replay evaluation.

## Known Limitations

- Live database migration and persistence require environment validation.
- Full MIS UI-to-API integration is not yet independently verified.
- FieldWorker app Form Packs integration is not yet independently verified.
- Production deployment is outside the verified scope of this snapshot.
- This snapshot does not contain application credentials or environment files.

## Security

Configuration files containing potentially sensitive values are excluded.
Secrets must be supplied through approved environment configuration.
Do not commit credentials, access tokens, or production data.

## Source and Attribution

This snapshot incorporates implementation work shared by the capstone team.
The underlying AIForms implementation was primarily supplied by Santhosh.
Evaluation and integration verification are documented separately.

## Next Steps

1. Complete integration verification.
2. Validate Form Packs persistence in a configured development database.
3. Verify the full MIS UI-to-API workflow.
4. Confirm FieldWorker app integration.
5. Document remaining limitations and sponsor feedback.
