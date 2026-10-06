# Existing FieldWorker AI Form Processing Pipeline

## Purpose

This document summarizes the existing FieldWorker capabilities relevant to the AI Form Ingestion project and identifies components that can potentially be reused rather than rebuilt.

## Current Architecture

Based on the FieldWorker project specification, the existing system is divided across four main applications:

- FieldworkerMISFrontEnd - internal support/admin interface
- FieldworkerMIS - backend for MIS/admin functionality
- FWApp - customer-facing FieldWorker application
- FWAPI - customer-facing API and existing Azure OpenAI integration

Forms are already represented using Form.io JSON and stored within the existing FieldWorker database.

The project therefore does not need to design a new form representation from scratch. The AI-generated output ultimately needs to produce Form.io-compatible JSON that can be rendered and edited using FieldWorker's existing Form.io tooling.

## Existing AI Capability

FieldWorker already has an Azure OpenAI integration in FWAPI.

The project brief identifies an existing helper, `helpers/sdr.js`, that currently:

1. Accepts a PDF.
2. Encodes the PDF as Base64.
3. Sends the PDF to GPT-4.1 through Azure OpenAI.
4. Uses temperature 0 for deterministic generation.
5. Requests structured JSON output.
6. Parses the returned JSON.
7. Attempts to salvage the result when necessary.

The project brief also identifies `helpers/foundryRateLimit.js`, including the `runFoundryRequest` helper used for handling Azure OpenAI rate limiting and 429 retry behavior.

This means the capstone project already has an established pattern for sending PDFs to GPT-4.1.

## Native PDF Processing

Current Azure OpenAI documentation confirms that supported vision-capable models can receive PDF files directly.

When a PDF is provided, the service places both extracted text and an image of each page into the model context.

This is significant for the FieldWorker project because form interpretation depends on more than plain text. Spatial layout, tables, checkboxes, section boundaries, labels, and other visual relationships can affect how a form should be reconstructed.

Therefore, an external PDF-to-text parser should not automatically be placed in front of GPT-4.1.

## Form.io Output

FieldWorker already uses Form.io for form creation and rendering.

Form.io forms are JSON-driven. Relevant component properties include:

- type
- key
- label
- input
- validation configuration
- option/value configuration
- nested components

The FieldWorker project specification defines the expected mappings for common form elements, including:

- short text -> textfield
- multiline text -> textarea
- numbers -> number or currency
- date/time -> datetime
- yes/no or single choice -> radio
- multiple choice -> selectboxes
- long option lists -> select
- agreement -> checkbox
- signature -> signature
- repeating tables -> datagrid
- headings/sections -> panel or fieldset
- instructions/legal text -> content or htmlelement

## Existing Workflow That Can Be Reused

A reasonable initial architecture is therefore:

PDF
  |
  v
Existing FieldWorker PDF validation
  |
  v
Azure OpenAI GPT-4.1
  |
  v
Structured form representation
  |
  v
Form.io JSON validation
  |
  v
Form.io rendering
  |
  v
Human review
  |
  v
Community Form publication

This approach reuses the existing FieldWorker infrastructure instead of introducing another document-processing service before it has been demonstrated to be necessary.

## Potential Improvement: Structured Outputs

The current project specification describes a JSON-only prompt followed by JSON parsing/salvage.

Azure OpenAI now supports Structured Outputs for GPT-4.1.

Structured Outputs allow the application to provide a JSON Schema that constrains the model response.

This could potentially reduce:

- malformed JSON
- missing required properties
- unexpected output structures
- parsing/salvage logic
- downstream Form.io validation failures

This should be investigated during Sprint 2.

It does not eliminate the need for Form.io-specific validation because syntactically valid structured output may still represent an incorrect form.

## Recommendation

Use FieldWorker's existing GPT-4.1 PDF pipeline as the Sprint 2 baseline.

Do not replace it with a separate PDF parser before measuring its performance.

The first experiment should determine whether the existing pipeline can correctly identify:

- field labels
- field types
- required fields
- option lists
- checkboxes/radio groups
- signatures
- sections
- tables/repeating structures
- instructional text

If weaknesses are observed, parser-assisted or document-intelligence approaches can then be tested against the same PDFs.

## Questions for Sprint 2

1. Does the current GPT-4.1 deployment support the desired Structured Outputs configuration?
2. What exact Form.io schema subset should the model be constrained to generate?
3. How accurately does native PDF input handle tables and selection controls?
4. How should confidence be calculated?
5. At what document complexity should page chunking begin?
6. Which validation failures should be repaired deterministically versus sent back to the model?
7. Where should the final ingestion implementation live - FWAPI or a shared helper/service?

## Current Conclusion

The existing FieldWorker infrastructure appears sufficient to build the first AI Form Ingestion prototype without training a new model or immediately introducing a separate PDF extraction service.

This conclusion should be validated experimentally using representative state forms during Sprint 2.

## References

- FieldWorker. *AI Form Ingestion & Community Form Packs - Project Specification.* Internal project documentation.
- Microsoft. "Use file inputs with Azure OpenAI models." Azure OpenAI documentation. https://learn.microsoft.com/azure/foundry/openai/how-to/responses
- Microsoft. "Structured outputs with Azure OpenAI." Azure OpenAI documentation. https://learn.microsoft.com/azure/ai-services/openai/how-to/structured-outputs
- Form.io. "Components JSON Schema." Form.io documentation. https://github.com/formio/formio.js/wiki/Components-JSON-Schema
