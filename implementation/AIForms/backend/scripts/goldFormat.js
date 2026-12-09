// Gold forms in a compact, hand-editable format ("gold-compact-1"), plus seeding from a model draft and validation.
//
// A compact gold file is JSON with one field per line:
//   { "format": "gold-compact-1", "name": "A7UIR", "source": { ... }, "todo": [ ... ], "fields": [
//     { "label": "Name of Individual", "type": "textfield", "required": true, "page": 1 },
//     { "label": "Relationship", "type": "radio", "required": false, "options": ["Family", "Friend"], "page": 1 },
//     { "type": "datagrid", "label": "Persons Involved", "page": 1, "columns": [ { "label": "Name", "type": "textfield", "required": false } ] },
//     { "type": "content", "text": "Printed legal text, verbatim", "page": 2 },
//     { "role": "Guardian", "label": "Date Signed", "type": "datetime", "required": true, "page": 2 },
//     { "label": "Other", "type": "textfield", "required": false, "writeIn": true, "page": 1 },
//     { "label": "Received by", "type": "textfield", "required": false, "officeUse": true, "page": 1 } ] }
// Conventions: eval/GOLD_CONVENTIONS.md. The eval harness also still accepts a full Form.io definition as a gold file.
// Pure functions plus small file helpers; no environment, no network.
const fs = require('fs');
const path = require('path');
const { flattenFields, OPTION_TYPES } = require('../helpers/formioSubset');
const { labelUnits } = require('../helpers/pdfTextCheck');

const FORMAT = 'gold-compact-1';
const FIELD_TYPES = ['textfield', 'textarea', 'number', 'currency', 'datetime', 'radio', 'selectboxes', 'select', 'checkbox', 'signature'];
const CHOICE_TYPES = new Set(['radio', 'selectboxes', 'select']);
const KNOWN = new Set([...FIELD_TYPES, 'datagrid', 'content']);
const TODO = 'TODO';

const labelKey = (s) => labelUnits(s).join(' ');
const optionsOfComponent = (c) => (c.type === 'select' ? (c.data && c.data.values) || [] : (OPTION_TYPES.has(c.type) ? c.values || [] : [])).map((o) => String(o.label));
const stripTags = (html) => String(html || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

// ---------- seeding ----------
/** Picks the draft to seed from: a `smoke:model --out` file, or one run of a `--runs N --out` file. */
const pickDraft = (doc, run = 1) => {
  if (doc && doc.definition) return { definition: doc.definition, manifest: doc.manifest || [], skippedRegions: doc.skippedRegions || [], checks: doc.checks || null, meta: doc };
  const d = doc && Array.isArray(doc.drafts) ? doc.drafts.find((x) => x.run === run) : null;
  if (!d) throw new Error(doc && Array.isArray(doc.drafts) ? `This runs file has no run ${run} (runs: ${doc.drafts.map((x) => x.run).join(', ')}).` : 'This is not a smoke:model --out file (no "definition").');
  return { definition: d.definition, manifest: d.manifest || [], skippedRegions: d.skippedRegions || [], checks: d.checks || null, meta: doc };
};

/** A compact gold object from a model draft. Everything is the MODEL's answer: it must be corrected by hand (see `todo`). */
const seedFromDraft = (doc, { name, run = 1, draftFile = null, today = new Date().toISOString().slice(0, 10) } = {}) => {
  const d = pickDraft(doc, run);
  const pageOf = new Map(d.manifest.map((m) => [m.key, m.sourcePage]));
  let lastPage = null;
  const fields = [];
  const columnOf = (c) => {
    const col = { label: String(c.label || ''), type: c.type, required: !!(c.validate && c.validate.required) };
    if (CHOICE_TYPES.has(c.type)) col.options = optionsOfComponent(c);
    return col;
  };
  const visit = (components) => (components || []).forEach((c) => {
    if (!c || typeof c !== 'object') return;
    const page = pageOf.has(c.key) && pageOf.get(c.key) ? pageOf.get(c.key) : lastPage;
    if (page) lastPage = page;
    if (c.type === 'panel' || c.type === 'fieldset') { visit(c.components); return; }
    if (c.type === 'columns') { (c.columns || []).forEach((col) => visit(col && col.components)); return; }
    if (c.type === 'content' || c.type === 'htmlelement') { const text = stripTags(c.html); if (text) fields.push({ type: 'content', text, page: page || null }); return; }
    if (c.type === 'datagrid') {
      const cols = flattenFields({ components: c.components || [] }).map((f) => columnOf(f.component));
      fields.push({ type: 'datagrid', label: String(c.label || ''), page: page || null, columns: cols });
      return;
    }
    const f = { label: String(c.label || ''), type: c.type, required: !!(c.validate && c.validate.required) };
    if (CHOICE_TYPES.has(c.type)) f.options = optionsOfComponent(c);
    f.page = page || null;
    fields.push(f);
  });
  visit(d.definition.components);

  // repeated printed labels need a role prefix on each: seeded as TODO so the checker refuses the file until a person fills them in
  const groups = new Map();
  const inputs = [];
  fields.forEach((f) => { if (f.type === 'content') return; inputs.push(f); (f.columns || []).forEach((c) => inputs.push(c)); });
  inputs.forEach((f) => { const k = labelKey(f.label); if (k) groups.set(k, [...(groups.get(k) || []), f]); });
  const todo = [];
  groups.forEach((list) => { if (list.length > 1) { list.forEach((f) => { f.role = TODO; }); todo.push(`Repeated label "${list[0].label}" (${list.length} times): replace each role "${TODO}" with who or what it belongs to.`); } });

  const meta = d.meta || {};
  (d.checks ? d.checks.fieldLabelsNotFound : []).forEach((x) => todo.push(`Label "${x.label}" is not in the PDF text: correct it to the printed wording or delete the field.`));
  (d.checks ? d.checks.optionsNotFound : []).forEach((x) => todo.push(`Option "${x.option}" of "${x.label}" is not in the PDF text: correct it or delete it.`));
  (d.skippedRegions || []).forEach((r) => todo.push(`The model skipped "${r.description}"${r.page ? ` (page ${r.page})` : ''}: add its fields by hand with "officeUse": true if it is an office-use block, or as normal fields if not.`));
  (d.checks ? d.checks.droppedBlocks : []).forEach((b) => todo.push(`Printed text the draft did not convert (page ${b.page}): "${b.text}". Add it as fields or content, or ignore it if it is a header or footer.`));
  todo.push('Compare every entry with the PDF: labels as printed, options as printed, required only where the form marks it, page numbers.');
  todo.push('Add "write-in" text fields and office-use blocks the model missed (see GOLD_CONVENTIONS.md), then set source.reviewed to true and delete this todo list.');

  const derivedName = name || String((meta.pdf || (draftFile ? path.basename(draftFile) : 'form'))).replace(/\.(pdf|json)$/i, '');
  return {
    format: FORMAT,
    name: derivedName,
    source: {
      kind: 'seeded', from: 'model draft', draftFile: draftFile ? path.basename(draftFile) : null,
      promptVersion: meta.promptVersion || null, deployment: meta.deployment || null, seededOn: today, reviewed: false, reviewedBy: null,
    },
    todo,
    fields,
  };
};

// ---------- writing: one field per line so a person can edit it ----------
const val = (v) => (Array.isArray(v) ? `[${v.map((x) => JSON.stringify(x)).join(', ')}]` : JSON.stringify(v));
const one = (o) => `{ ${Object.entries(o).map(([k, v]) => `${JSON.stringify(k)}: ${val(v)}`).join(', ')} }`;
const formatCompact = (g) => {
  const lines = ['{', `  "format": ${JSON.stringify(g.format)},`, `  "name": ${JSON.stringify(g.name)},`, `  "source": ${one(g.source)},`];
  if (g.todo && g.todo.length) lines.push(`  "todo": [\n${g.todo.map((t) => `    ${JSON.stringify(t)}`).join(',\n')}\n  ],`);
  lines.push('  "fields": [');
  const entries = g.fields.map((f) => {
    if (f.type !== 'datagrid') return `    ${one(f)}`;
    const { columns, ...rest } = f;
    const head = one(rest).replace(/ \}$/, ', "columns": [');
    return `    ${head}\n${columns.map((c) => `      ${one(c)}`).join(',\n')}\n    ] }`;
  });
  lines.push(entries.join(',\n'), '  ]', '}');
  return `${lines.join('\n')}\n`;
};

// ---------- validation ----------
/** { errors, warnings } for a parsed compact gold file. `fileName` (optional) must match the form name. */
const checkCompact = (g, { fileName = null } = {}) => {
  const errors = [];
  const warnings = [];
  if (!g || typeof g !== 'object') return { errors: ['Not a JSON object.'], warnings };
  if (g.format !== FORMAT) errors.push(`"format" must be "${FORMAT}".`);
  if (typeof g.name !== 'string' || !g.name.trim()) errors.push('"name" is required (the PDF name without .pdf).');
  else if (fileName && g.name !== fileName) errors.push(`"name" is "${g.name}" but the file is ${fileName}.json: they must match.`);
  const src = g.source;
  if (!src || typeof src !== 'object') errors.push('"source" is required: { "kind": "seeded" | "hand-built", "reviewed": true | false, ... }.');
  else {
    if (!['seeded', 'hand-built'].includes(src.kind)) errors.push('source.kind must be "seeded" or "hand-built".');
    if (typeof src.reviewed !== 'boolean') errors.push('source.reviewed must be true or false.');
    else if (!src.reviewed) warnings.push('source.reviewed is false: this gold has not been corrected by a person yet, so scores against it are unreliable.');
    else if (!src.reviewedBy) warnings.push('source.reviewed is true but source.reviewedBy is empty.');
  }
  if (Array.isArray(g.todo) && g.todo.length) warnings.push(`todo list still has ${g.todo.length} item(s): resolve them and delete the list.`);
  if (!Array.isArray(g.fields) || !g.fields.length) { errors.push('"fields" must be a non-empty list.'); return { errors, warnings }; }

  const checkOptions = (e, where) => {
    if (CHOICE_TYPES.has(e.type)) {
      if (!Array.isArray(e.options) || !e.options.length) { errors.push(`${where}: a ${e.type} needs "options" (the printed option labels).`); return; }
      if (e.options.length === 1) warnings.push(`${where}: only one option.`);
      const seen = new Set();
      e.options.forEach((o) => {
        if (typeof o !== 'string' || !o.trim()) errors.push(`${where}: option labels must be non-empty strings.`);
        else if (o === TODO) errors.push(`${where}: an option is still "${TODO}".`);
        else { const k = labelKey(o) || o; if (seen.has(k)) errors.push(`${where}: option "${o}" appears twice.`); seen.add(k); }
      });
    } else if (e.options !== undefined) errors.push(`${where}: "options" only belongs on radio, selectboxes and select.`);
  };
  const checkField = (e, where, { column = false } = {}) => {
    if (!e || typeof e !== 'object') { errors.push(`${where}: not an object.`); return; }
    if (typeof e.label !== 'string' || !e.label.trim()) errors.push(`${where}: "label" is required (as printed).`);
    if (!FIELD_TYPES.includes(e.type) && !(e.type === 'datagrid' && !column)) errors.push(`${where}: type "${e.type}" is not one of ${FIELD_TYPES.join(', ')}${column ? '' : ', datagrid, content'}.`);
    if (typeof e.required !== 'boolean' && e.type !== 'datagrid') errors.push(`${where}: "required" must be true or false.`);
    checkOptions(e, where);
    if (e.role !== undefined && (typeof e.role !== 'string' || !e.role.trim())) errors.push(`${where}: "role" must be a non-empty string when present.`);
    if (e.role === TODO) errors.push(`${where}: role is still "${TODO}": say who or what this repeated label belongs to.`);
    ['writeIn', 'officeUse'].forEach((k) => { if (e[k] !== undefined && typeof e[k] !== 'boolean') errors.push(`${where}: "${k}" must be true or false.`); });
    if (!column && e.page !== null && !(Number.isInteger(e.page) && e.page >= 1)) errors.push(`${where}: "page" must be a whole number from 1, or null.`);
  };

  const flat = [];
  g.fields.forEach((e, i) => {
    const where = `fields[${i}]${e && e.label ? ` "${e.label}"` : ''}`;
    if (e && e.type === 'content') {
      if (typeof e.text !== 'string' || !e.text.trim()) errors.push(`${where}: a content entry needs the printed "text".`);
      ['label', 'required', 'options', 'columns'].forEach((k) => { if (e[k] !== undefined) errors.push(`${where}: a content entry has no "${k}".`); });
      return;
    }
    checkField(e, where);
    if (e && e.type === 'datagrid') {
      if (!Array.isArray(e.columns) || !e.columns.length) errors.push(`${where}: a datagrid needs "columns".`);
      else e.columns.forEach((c, j) => { checkField(c, `${where} column ${j} "${c && c.label ? c.label : ''}"`, { column: true }); flat.push({ e: c, where: `${where} column "${c && c.label}"` }); });
    } else if (e && e.columns !== undefined) errors.push(`${where}: only a datagrid has "columns".`);
    flat.push({ e, where });
  });

  // repeated printed labels: every one needs its own role prefix
  const groups = new Map();
  flat.forEach((x) => { const k = x.e && labelKey(x.e.label); if (k) groups.set(k, [...(groups.get(k) || []), x]); });
  groups.forEach((list) => {
    if (list.length < 2) return;
    const roles = list.map((x) => (typeof x.e.role === 'string' ? x.e.role.trim().toLowerCase() : ''));
    if (roles.some((r) => !r)) errors.push(`Repeated label "${list[0].e.label}" (${list.length} times): every one needs a "role" prefix (who or what it belongs to).`);
    else if (roles.includes(TODO.toLowerCase())) { /* each placeholder is already reported on its own line */ } else if (new Set(roles).size < roles.length) errors.push(`Repeated label "${list[0].e.label}": two of the roles are the same, so the entries are still not distinguishable.`);
  });

  // a write-in field should sit right after a choice that has an "Other"-style option
  g.fields.forEach((e, i) => {
    if (e && e.writeIn === true) {
      const prev = g.fields[i - 1];
      const hasOther = prev && Array.isArray(prev.options) && prev.options.some((o) => /^other\b/i.test(String(o)));
      if (!hasOther) warnings.push(`fields[${i}] "${e.label}": marked writeIn but the field before it has no "Other" option.`);
    }
  });
  return { errors, warnings };
};

// ---------- conversion for scoring ----------
const isCompact = (g) => !!g && g.format === FORMAT;

/** A Form.io-shaped definition (input components only, in order) that scripts/evalMetrics.js can score against. */
const compactToDefinition = (g) => {
  let n = 0;
  const key = () => { n += 1; return `g${n}`; };
  const comp = (e) => {
    const c = { type: e.type, key: key(), label: e.label, input: true, validate: { required: !!e.required } };
    if (Array.isArray(e.options)) {
      // no stored value: the compact gold records printed labels only, so scoring compares these options on their label alone
      const values = e.options.map((o) => ({ label: o }));
      if (e.type === 'select') c.data = { values }; else c.values = values;
    }
    if (e.officeUse) c.officeUse = true;
    if (e.role) c.role = e.role;
    return c;
  };
  const components = g.fields.map((e) => {
    if (e.type === 'content') return { type: 'content', key: key(), input: false, html: e.text };
    const c = comp(e);
    if (e.type === 'datagrid') { c.components = (e.columns || []).map(comp); delete c.validate; }
    return c;
  });
  return { display: 'form', components };
};

/** Loads a gold file in either format. Returns { name, definition, kind, reviewed, officeUse, compact }. */
const loadGold = (file) => {
  const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  const name = path.basename(file).replace(/\.json$/, '');
  if (isCompact(raw)) {
    const fields = [];
    raw.fields.forEach((e) => { if (e.type !== 'content') { fields.push(e); (e.columns || []).forEach((c) => fields.push(c)); } });
    return { name, definition: compactToDefinition(raw), kind: raw.source && raw.source.kind, reviewed: !!(raw.source && raw.source.reviewed), officeUse: fields.filter((f) => f.officeUse).length, compact: true, source: raw.source || {} };
  }
  return { name, definition: raw, kind: 'hand-built', reviewed: true, officeUse: 0, compact: false, source: {} };
};

module.exports = { FORMAT, FIELD_TYPES, TODO, seedFromDraft, formatCompact, checkCompact, compactToDefinition, loadGold, isCompact, pickDraft };
