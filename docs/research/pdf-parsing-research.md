# PDF Processing Research

## Research Question

Should the FieldWorker AI Form Ingestion pipeline extract PDF content with a dedicated parser before sending it to the language model, or should the existing Azure OpenAI GPT-4.1 native PDF workflow be used directly?

## Option 1 - Native PDF Input to GPT-4.1

FieldWorker already has an implementation pattern that sends PDFs directly to GPT-4.1 through Azure OpenAI.

Azure documentation states that supported vision-capable models process PDF input using both:

- extracted text
- an image representation of each page

### Advantages

- Reuses existing FieldWorker infrastructure
- Preserves visual information
- Avoids adding another service or parsing dependency
- Allows the model to reason about text and layout together
- Simplifies the first implementation
- Reduces integration work during the capstone timeline

### Risks

- PDF inputs can consume substantial model context because both text and page images are included
- Large or complex PDFs may require page chunking
- Model interpretation of complicated tables or controls must be evaluated
- Output still requires validation

### Assessment

This should be the baseline approach.

---

## Option 2 - PyMuPDF

PyMuPDF is a lightweight local PDF processing library.

It supports several extraction modes, including:

- plain text
- text blocks with bounding boxes
- individual words with coordinates
- structured dictionaries
- HTML
- JSON-like representations
- table detection

The positional information is potentially useful when form structure depends on where labels and controls appear.

### Advantages

- Runs locally
- No additional cloud service required
- Fast text extraction
- Provides coordinates
- Supports table detection
- Useful for diagnostics and preprocessing

### Limitations

PDF text is not necessarily stored in natural reading order. PyMuPDF documentation specifically notes that extracted PDF text can contain unexpected ordering and line breaks.

Table detection can also depend on how the table was constructed.

### Potential Role

PyMuPDF is a strong candidate for a parser-assisted fallback or diagnostic tool.

It should be tested against the same representative PDFs used for the native GPT-4.1 baseline.

---

## Option 3 - pdfplumber

pdfplumber provides detailed PDF text and table extraction.

Its table detection uses page lines, word alignment, intersections, and reconstructed cells. It also allows the table extraction strategy to be configured.

### Advantages

- Good control over table extraction
- Useful for line-based government forms
- Provides spatial information
- Local processing
- No additional cloud infrastructure

### Limitations

- Extraction quality depends on the underlying PDF structure
- Complex forms may require custom extraction settings
- It does not perform the semantic conversion from document structure to Form.io components

### Potential Role

pdfplumber should be considered alongside PyMuPDF when table-heavy forms perform poorly with the native PDF pipeline.

---

## Option 4 - Azure AI Document Intelligence

Azure AI Document Intelligence can extract:

- text
- paragraphs
- tables
- selection marks
- document structure
- key-value information

### Advantages

- Strong document-layout capabilities
- Fits the project's existing Azure ecosystem
- Provides structured document information before LLM processing
- Selection-mark and table extraction may help with difficult forms

### Disadvantages

- Adds another Azure service
- Adds configuration, cost, API integration, and failure modes
- May duplicate capabilities already provided by GPT-4.1 native PDF processing
- Would increase the project's implementation scope

### Potential Role

Escalation option if native GPT-4.1 plus lightweight parsing does not meet quality requirements.

---

## Option 5 - Google Document AI Form Parser

Google Document AI Form Parser can extract:

- key-value pairs
- tables
- checkboxes
- text
- layout
- generic entities

It is pre-trained and does not require model training.

### Advantages

- Designed specifically for structured forms
- Strong form-oriented extraction features
- No custom training required for the Form Parser

### Disadvantages

- Introduces Google Cloud into an Azure-based FieldWorker architecture
- Adds credentials, billing, integration, and operational complexity
- Still requires conversion into Form.io JSON

### Potential Role

Useful benchmark or fallback, but not recommended as the first implementation for this project.

---

## Option 6 - Amazon Textract

Amazon Textract AnalyzeDocument can extract:

- text
- form key-value pairs
- tables
- selection elements
- signatures
- document layout
- confidence information

### Advantages

- Strong document-analysis capabilities
- Explicit support for forms, tables, signatures, and selection controls

### Disadvantages

- Introduces AWS into an Azure-based architecture
- Additional service integration and credentials
- Output still needs semantic mapping into Form.io
- Increased project complexity

### Potential Role

Alternative benchmark if the existing architecture fails on important document structures.

---

## Recommended Sprint 2 Comparison

The team should avoid comparing tools based only on marketing claims.

A representative PDF set should be processed through at least:

### Pipeline A - Existing Baseline

PDF
-> Azure OpenAI GPT-4.1
-> structured output
-> Form.io conversion/validation

### Pipeline B - Parser-Assisted

PDF
-> PyMuPDF or pdfplumber
-> structured text/layout representation
-> GPT-4.1
-> Form.io conversion/validation

If Pipeline A meets the project quality requirements, Pipeline B may not be necessary in production.

Document Intelligence services should only be evaluated further if the lightweight approaches fail on important form structures.

## Evaluation Criteria

The comparison should measure:

- field recall
- component type accuracy
- option extraction accuracy
- required-field accuracy
- structural validity
- Form.io render success
- table/repeating-field handling
- checkbox/radio detection
- signature detection
- section/layout preservation
- processing latency
- token usage
- API/service cost
- implementation complexity

## Recommendation

Start with native GPT-4.1 PDF processing.

Use PyMuPDF as the first parser-assisted experiment.

Use pdfplumber as an additional candidate for table-heavy documents.

Do not introduce Azure Document Intelligence, Google Document AI, or Amazon Textract unless testing demonstrates a concrete limitation that justifies the additional infrastructure.

## Important Limitation

No parser accuracy claim should be made until the tools have been evaluated on representative FieldWorker state forms.

The next step is empirical evaluation, not selecting a parser solely from documentation.

## References

- Microsoft. "Use file inputs with Azure OpenAI models." Azure OpenAI documentation. https://learn.microsoft.com/azure/foundry/openai/how-to/responses
- PyMuPDF. "Text Extraction." PyMuPDF documentation. https://pymupdf.readthedocs.io/en/latest/recipes-text.html
- pdfplumber. Project documentation and table extraction documentation. https://github.com/jsvine/pdfplumber
- Microsoft. "Azure AI Document Intelligence - Layout Model." Microsoft Learn. https://learn.microsoft.com/azure/ai-services/document-intelligence/prebuilt/layout
- Google Cloud. "Form Parser." Document AI documentation. https://cloud.google.com/document-ai/docs/form-parser
- Amazon Web Services. "AnalyzeDocument." Amazon Textract API Reference. https://docs.aws.amazon.com/textract/latest/APIReference/API_AnalyzeDocument.html
