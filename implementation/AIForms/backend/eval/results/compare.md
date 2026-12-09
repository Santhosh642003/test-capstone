### 51041  (before ff-0.1.0, 3/3 runs · after ff-0.2.0, 3/3 runs) — **no change**

| Metric | Before | After | Verdict |
|---|---:|---:|:-:|
| Field count | 54.3 (53–55) | 55.3 (54–56) | not scored |
| Label overlap between runs (Jaccard, 1 = identical) | 0.941 | 0.953 | same |
| Flagged fields | 26.3 (25–27) | 26.3 (25–27) | same |
| Invented options (not in PDF text) | 0 | 0 | same |
| Field labels not in PDF text | 1 | 1 | same |
| Repeated-label fields | 23.3 (22–24) | 23.3 (22–24) | same |
| Dropped blocks (heuristic) | 0.7 (0–1) | 1 | same |
| Skipped regions listed | 0 | 7.7 (7–8) | not scored |

### A7UIR  (before ff-0.1.0, 3/3 runs · after ff-0.2.0, 3/3 runs) — **improved**

| Metric | Before | After | Verdict |
|---|---:|---:|:-:|
| Field count | 51.7 (50–55) | 48 | not scored |
| Label overlap between runs (Jaccard, 1 = identical) | 0.939 | 1.000 | better |
| Flagged fields | 17.3 (17–18) | 9 | better |
| Invented options (not in PDF text) | 0 | 0 | same |
| Field labels not in PDF text | 3.3 (3–4) | 3 | same |
| Repeated-label fields | 14 | 6 | better |
| Dropped blocks (heuristic) | 3 | 3.3 (3–4) | same |
| Skipped regions listed | 0 | 5 | not scored |

### h1700-3  (before ff-0.1.0, 3/3 runs · after ff-0.2.0, 3/3 runs) — **no change**

| Metric | Before | After | Verdict |
|---|---:|---:|:-:|
| Field count | 15 | 15 | not scored |
| Label overlap between runs (Jaccard, 1 = identical) | 1.000 | 1.000 | same |
| Flagged fields | 9 | 9 | same |
| Invented options (not in PDF text) | 0 | 0 | same |
| Field labels not in PDF text | 0 | 0 | same |
| Repeated-label fields | 9 | 9 | same |
| Dropped blocks (heuristic) | 1 | 1 | same |
| Skipped regions listed | 0 | 1 | not scored |

## Overall
- improved: A7UIR
- worse: none
- mixed (better on some metrics, worse on others): none
- no change: 51041, h1700-3

Counts are means over the successful runs, with the range in brackets. Invented options, labels not in the PDF text and dropped blocks come from deterministic checks against the PDF text layer (heuristics; see helpers/pdfTextCheck.js). One run set per form is a small sample: treat differences within the range as noise.
