# Technical Decisions

This document records major technical decisions made during the FieldWorker capstone project.

## Decision 001 - Initial Architecture

**Status:** Pending sponsor confirmation

### Question

What PDF processing and AI architecture should be used for AI Form Ingestion?

### Options Being Evaluated

- Existing FieldWorker Azure OpenAI GPT-4.1 workflow
- GPT-4.1 with additional PDF preprocessing
- Dedicated PDF parsing library + GPT-4.1
- Alternative document understanding APIs/models

### Decision

Pending Sprint 1 research review and discussion with FieldWorker.

### Rationale

The team will first evaluate the capabilities already available in FieldWorker before introducing additional infrastructure.