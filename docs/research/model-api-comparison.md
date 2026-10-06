# Model and API Comparison for AI Form Ingestion

## Objective

Evaluate whether FieldWorker should continue using its existing Azure OpenAI GPT-4.1 workflow or introduce another model/document-processing API for PDF-to-Form.io generation.

## Requirements

The selected approach should support the project's need to identify:

- labels
- input fields
- field types
- required fields
- radio options
- checkbox options
- select options
- dates
- signatures
- sections
- instructional text
- repeating/tabular structures

The final result must be convertible into valid Form.io JSON.

## Option 1 - Azure OpenAI GPT-4.1

### Existing Fit

FieldWorker already uses GPT-4.1 through Azure OpenAI.

The existing application has:

- Azure OpenAI configuration
- PDF submission logic
- JSON-oriented prompting
- response parsing
- rate-limit handling

This significantly reduces implementation risk.

### PDF Capability

Azure OpenAI supports direct PDF input for compatible vision models.

PDF processing provides the model with extracted text and page images, allowing the model to reason about both content and visual structure.

### Structured Output Opportunity

Azure OpenAI supports Structured Outputs with GPT-4.1.

A JSON Schema can be supplied to constrain the response structure.

This is particularly relevant because the target representation is Form.io JSON.

### Advantages

- Already integrated with FieldWorker
- Minimal new infrastructure
- Native PDF understanding
- Multimodal document interpretation
- Structured output support
- Existing rate-limit/error handling can be reused
- Fits the semester timeline

### Risks

- Model output can still be semantically wrong even if schema-valid
- Complex documents may require chunking
- Token usage may increase with PDF pages
- Form.io-specific validation is still required

### Assessment

Recommended primary model/API for the MVP.

---

## Option 2 - Azure AI Document Intelligence + GPT-4.1

Architecture:

PDF
-> Azure Document Intelligence
-> structured document representation
-> GPT-4.1
-> Form.io JSON

Document Intelligence can extract document layout, text, tables, and selection marks.

### Advantages

- Strong document preprocessing
- Remains within Azure
- Could improve deterministic extraction of difficult structures

### Disadvantages

- Adds another service
- More code and configuration
- Additional cost and latency
- May duplicate GPT-4.1 PDF capabilities

### Assessment

Useful fallback if native GPT-4.1 struggles with layout-sensitive forms.

Not recommended for the first MVP without evidence that it is necessary.

---

## Option 3 - Google Document AI Form Parser + LLM

Google's Form Parser extracts key-value pairs, tables, checkboxes, text, and layout.

### Advantages

- Purpose-built form extraction
- No training required for the pre-trained Form Parser
- Structured document output

### Disadvantages

- Introduces a second cloud provider
- New credentials and infrastructure
- Additional conversion layer
- Does not directly produce FieldWorker Form.io schemas

### Assessment

Technically relevant but poor architectural fit compared with the existing Azure stack.

---

## Option 4 - Amazon Textract + LLM

Amazon Textract supports forms, tables, signatures, selection elements, layout, and confidence information.

### Advantages

- Strong document extraction
- Form-oriented features
- Explicit confidence values

### Disadvantages

- Introduces AWS into the architecture
- Additional operational complexity
- Requires another transformation step before Form.io generation

### Assessment

Technically capable but not recommended as the default FieldWorker architecture.

---

## Training or Fine-Tuning

The current problem does not provide a strong reason to begin with model training or fine-tuning.

The project is primarily a structured document-understanding and generation problem.

The first engineering sequence should be:

1. Establish the existing GPT-4.1 baseline.
2. Improve the prompt and output contract.
3. Use Structured Outputs if compatible with the chosen API path.
4. Add deterministic validation.
5. Add one repair pass when validation fails.
6. Measure performance against gold forms.
7. Identify systematic failure modes.
8. Only then determine whether a different model or training approach is justified.

Without a sufficiently large labeled dataset, training or fine-tuning would also be difficult to evaluate rigorously.

## Recommended Architecture

For the initial MVP:

PDF
-> existing FieldWorker/Azure OpenAI ingestion
-> GPT-4.1
-> constrained structured representation
-> Form.io-specific validation
-> repair if necessary
-> render
-> human review

## Recommended Output Strategy

Instead of asking the model for unrestricted JSON, investigate a constrained schema containing fields such as:

- component type
- key
- label
- required
- options
- source page
- confidence
- notes
- nested components where required

The application can then transform or validate this representation against the supported Form.io component subset.

An alternative is generating Form.io JSON directly under a constrained schema.

Both approaches should be evaluated for maintainability and accuracy.

## Decision

Use Azure OpenAI GPT-4.1 as the Sprint 2 baseline.

Do not train or fine-tune a new model during the initial implementation.

Do not add a second cloud document-processing API unless evaluation demonstrates that the existing architecture cannot meet the project's quality requirements.

## Sprint 2 Experiment

Process representative forms using the existing GPT-4.1 workflow and measure:

- field recall
- type accuracy
- option accuracy
- required-field accuracy
- structural validity
- render success
- latency
- token/cost information

Record failure categories.

Only introduce parser-assisted or document-intelligence alternatives where they address observed failure categories.

## References

- FieldWorker. *AI Form Ingestion & Community Form Packs - Project Specification.* Internal project documentation.
- Microsoft. "Use file inputs with Azure OpenAI models." Azure OpenAI documentation. https://learn.microsoft.com/azure/foundry/openai/how-to/responses
- Microsoft. "Structured outputs with Azure OpenAI." Azure OpenAI documentation. https://learn.microsoft.com/azure/ai-services/openai/how-to/structured-outputs
- Microsoft. "Azure AI Document Intelligence - Layout Model." Microsoft Learn. https://learn.microsoft.com/azure/ai-services/document-intelligence/prebuilt/layout
- Google Cloud. "Form Parser." Document AI documentation. https://cloud.google.com/document-ai/docs/form-parser
- Amazon Web Services. "AnalyzeDocument." Amazon Textract API Reference. https://docs.aws.amazon.com/textract/latest/APIReference/API_AnalyzeDocument.html
- Form.io. "Components JSON Schema." Form.io documentation. https://github.com/formio/formio.js/wiki/Components-JSON-Schema
