# Gold conventions

A gold file says what a correct draft of one form contains. The eval scores a model draft against it, so every entry must be what the **PDF prints**, not what the model produced. Gold is seeded from a model draft (`npm run gold:seed -- draft.json`), then **corrected by hand against the PDF**, then checked (`npm run gold:check -- <form>`). One file per form: `eval/gold/<pdf name>.json`, one field per line:

`{ "label": "…", "type": "…", "required": true|false, "options": [..], "page": 1 }` (plus `role`, `writeIn`, `officeUse` below). Fields are in reading order. Set `source.reviewed` to `true` and delete `todo` only when you have compared every entry with the PDF.

## The basics
- **Label** exactly as printed, without the trailing colon or the required `*`. **Options** exactly as printed, in printed order; never add one the form does not print (no "Other", "N/A", "None" unless printed).
- **Type:** `textfield`, `textarea`, `number`, `currency`, `datetime`, `radio`, `selectboxes`, `select`, `checkbox`, `signature`, `datagrid`. `radio` when choices exclude each other (Yes / No, Yes / Not Applicable); `selectboxes` only for "check all that apply".
- **required** is `true` only when the form marks it (`*` or the word "required"); otherwise `false`. **page** is the PDF page, counted from 1.
- A **table** of blank rows is one `datagrid` entry whose `columns` are the column headers in printed order, however many rows are printed. Running headers and footers are not fields and are not listed.

## Repeated labels get a role prefix
When the same printed label appears more than once ("Date Signed", "Name", "Phone"), give **each** a `role` saying who or what it belongs to (`"Guardian"`, `"Support Coordinator"`, `"Witness 1"`). `label` stays as printed, because the eval matches on the printed label; the role keeps the entries apart for people, and `gold:check` refuses a repeated label without distinct roles.

## Code legends become select options
A printed legend ("Codes for Role: AP = Alleged Perpetrator, VS = Victim/Subject") is not a content block: it is the options of the field it codes, a `select` whose options are the legend items exactly as printed (`"AP = Alleged Perpetrator"`). If the coded field is a table column, the column is the `select`.

## Write-ins are an option plus a text field
For "Other: ______" keep the printed `Other` option in the choice's `options`, and add a separate `textfield` directly after the choice, labelled as printed, with `"writeIn": true`. Do this for every write-in blank.

## Static legal and instruction text is a content block
Printed instructions, consent wording and notes the person must read are `{ "type": "content", "text": "…verbatim…", "page": n }`. Copy them word for word. Content entries are not scored as fields; they record that the text must survive.

## Office-use blocks are included and flagged
Blocks marked "for office use only" or similar are **included** in the gold, with `"officeUse": true` on each of their fields, so the file is a complete picture of the form. The eval counts them in field recall and also reports **recall excluding office-use**, because a prompt may skip them on purpose (and say so in `skippedRegions`).

## Signatures and dates
Each signature line is its own `signature` entry; the date beside it is a separate `datetime` entry directly after it ("Date Signed"), and a printed name or title line is a separate `textfield`. A form with two signers has two of each, so the repeated "Signature" and "Date Signed" labels get role prefixes. Signatures and signature dates are `required: true` only if the form marks them. Dates of birth and other dates are `datetime`, never `textfield`.
