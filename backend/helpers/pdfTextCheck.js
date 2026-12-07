// Deterministic checks of a generated Form.io draft against the PDF's own text layer (read once by pdf.js in the pre-check).
// None of these call a model. They are signals for the reviewer, not proof: a multi-column layout can scramble reading order,
// so a real label may occasionally be reported as "not found".
//
//  - labelsNotFound / optionsNotFound: every field label and every option label must appear in the PDF text as a run of WHOLE
//    label units. A unit is a whitespace-separated word with surrounding decoration (. , : ; * ( ) [ ] quotes ? ! _) removed and
//    case ignored; inner punctuation stays, so "Family" is NOT found in "Family-Guardian" and "A" is NOT found in "A+".
//  - droppedBlocks: runs of printed lines that no label, option, title, content text or skipped region accounts for (a heuristic
//    count of what the draft silently left out). Lines that repeat on 2+ pages (running headers/footers) are ignored.
const { OPTION_TYPES, flattenFields, walk } = require('./formioSubset');

const DECORATION = /^[.,:;*()[\]{}"'!?_•]+|[.,:;*()[\]{}"'!?_•]+$/g;

/** The whole label units of a string (see above). */
const labelUnits = (str) => String(str === undefined || str === null ? '' : str)
  .normalize('NFKC').toLowerCase()
  .replace(/[‘’]/g, '\'').replace(/[“”]/g, '"')
  .replace(/\s*\/\s*/g, '/')
  .replace(/(^|\s)[-–—](?=\s|$)/g, ' ')
  .split(/\s+/)
  .map((t) => t.replace(DECORATION, ''))
  .filter(Boolean);

// ---------- reading the text layer ----------
/**
 * Reads every page's text with pdf.js. Returns { chars, pages: [{ lines: string[] }] }, or null when pdf.js cannot open the file
 * (the checks are then skipped, never failed). pdf.js is loaded lazily and its "Cannot polyfill" notices are silenced.
 */
const readTextLayer = async (buffer) => {
  let task;
  try {
    const { log } = console;
    const { warn } = console;
    const quiet = (orig) => (...a) => { if (!/Cannot polyfill/.test(String(a[0]))) orig(...a); };
    console.log = quiet(log);
    console.warn = quiet(warn);
    let pdfjs;
    try { pdfjs = require('pdfjs-dist/legacy/build/pdf.js'); } finally { console.log = log; console.warn = warn; }  
    task = pdfjs.getDocument({ data: new Uint8Array(buffer), useSystemFonts: true, isEvalSupported: false, verbosity: 0 });
    const doc = await task.promise;
    const pages = [];
    let chars = 0;
    for (let i = 1; i <= doc.numPages; i += 1) {
       
      const content = await (await doc.getPage(i)).getTextContent();
      const lines = [];
      let current = '';
      let lastY = null;
      content.items.forEach((it) => {
        const s = String(it.str || '');
        chars += s.replace(/\s+/g, '').length;
        const y = it.transform ? it.transform[5] : null;
        if (lastY !== null && y !== null && Math.abs(y - lastY) > 2 && current.trim()) { lines.push(current.trim()); current = ''; }
        current += `${s} `;
        if (y !== null) lastY = y;
        if (it.hasEOL && current.trim()) { lines.push(current.trim()); current = ''; lastY = null; }
      });
      if (current.trim()) lines.push(current.trim());
      pages.push({ lines });
    }
    return { chars, pages };
  } catch (e) { return null; } finally { if (task) task.destroy().catch(() => {}); }
};

// ---------- whole-unit matching ----------
const PAGE_BREAK = '\u0000';

/** All tokens of the document in reading order, with a sentinel between pages so a match cannot span a page break. */
const buildIndex = (textLayer) => {
  const tokens = [];
  textLayer.pages.forEach((p, i) => {
    if (i) tokens.push(PAGE_BREAK);
    labelUnits(p.lines.join(' ')).forEach((t) => tokens.push(t));
  });
  return tokens;
};

/** True when `units` occur as a contiguous run of whole tokens in `tokens`. */
const containsUnits = (tokens, units) => {
  if (!units.length) return true;
  for (let i = 0; i + units.length <= tokens.length; i += 1) {
    if (tokens[i] === units[0]) {
      let j = 1;
      while (j < units.length && tokens[i + j] === units[j]) j += 1;
      if (j === units.length) return true;
    }
  }
  return false;
};

const optionsOf = (c) => (c.type === 'select' ? (c.data && c.data.values) || [] : (OPTION_TYPES.has(c.type) ? c.values || [] : []));

/**
 * Every field label and option label that is not printed in the PDF text.
 * Returns { fieldLabelsNotFound: [{ key, label }], optionsNotFound: [{ key, label, option }] }.
 */
const checkLabels = (definition, textLayer) => {
  const tokens = buildIndex(textLayer);
  const fieldLabelsNotFound = [];
  const optionsNotFound = [];
  flattenFields(definition).forEach(({ component: c }) => {
    const units = labelUnits(c.label);
    if (units.length && !containsUnits(tokens, units)) fieldLabelsNotFound.push({ key: c.key, label: String(c.label) });
    optionsOf(c).forEach((o) => {
      const ou = labelUnits(o && o.label);
      if (ou.length && !containsUnits(tokens, ou)) optionsNotFound.push({ key: c.key, label: String(c.label || ''), option: String(o.label) });
    });
  });
  return { fieldLabelsNotFound, optionsNotFound };
};

// ---------- dropped blocks ----------
const stripTags = (html) => String(html || '').replace(/<[^>]*>/g, ' ');

// digits are blanked so "Page 1 of 2" and "Page 2 of 2" read as the same running text
const shape = (line) => labelUnits(line.replace(/[0-9]+/g, '#'));
const overlap = (a, b) => {
  const A = new Set(a); const B = new Set(b);
  if (!A.size || !B.size) return 0;
  let inter = 0; A.forEach((u) => { if (B.has(u)) inter += 1; });
  return inter / (A.size + B.size - inter);
};

/**
 * Printed lines that are running headers or footers: one of the first or last two lines of a page that is (at least half) the same
 * text as one of the first or last two lines of another page, ignoring page numbers. Returns a Set of `${pageIndex}:${lineIndex}`.
 */
const runningLines = (textLayer) => {
  const out = new Set();
  const edge = textLayer.pages.map((p) => p.lines.map((l, i) => ({ i, units: shape(l) })).filter(({ i }) => i < 2 || i >= p.lines.length - 2));
  edge.forEach((lines, pi) => lines.forEach(({ i, units }) => {
    if (!units.length) return;
    const repeated = edge.some((other, oi) => oi !== pi && other.some((o) => overlap(units, o.units) >= 0.5));
    if (repeated) out.add(`${pi}:${i}`);
  }));
  return out;
};

/**
 * Runs of printed lines that nothing in the draft accounts for ("dropped blocks"). A line is accounted for when at least 60% of its
 * units appear among the units of the draft's labels, options, panel titles and content text. Running headers/footers are ignored.
 * A run that contains a line quoted by a skippedRegions description (the model said it left that heading out) is accounted for too.
 * Returns [{ page, text }].
 */
const findDroppedBlocks = (textLayer, definition, skippedRegions = []) => {
  const covered = new Set();
  const add = (s) => labelUnits(s).forEach((t) => covered.add(t));
  walk(definition.components, (c) => {
    add(c.label); add(c.title); add(c.legend);
    if (c.type === 'content' || c.type === 'htmlelement') add(stripTags(c.html));
    optionsOf(c).forEach((o) => add(o && o.label));
  });
  const skippedUnits = (skippedRegions || []).map((r) => labelUnits(r.description)).filter((u) => u.length);
  const quotedBySkipped = (units) => skippedUnits.some((su) => su.filter((u) => units.includes(u)).length / su.length >= 0.6);
  const running = runningLines(textLayer);

  const blocks = [];
  textLayer.pages.forEach((p, pi) => {
    let run = [];
    let runUnits = 0;
    let skipped = false;
    const flush = () => {
      if (runUnits >= 4 && !skipped) blocks.push({ page: pi + 1, text: run.join(' ').replace(/\s+/g, ' ').slice(0, 90) });
      run = []; runUnits = 0; skipped = false;
    };
    p.lines.forEach((line, li) => {
      const units = labelUnits(line);
      if (!units.length || running.has(`${pi}:${li}`)) { flush(); return; }
      const hit = units.filter((u) => covered.has(u)).length;
      if (hit / units.length < 0.6) {
        run.push(line); runUnits += units.length;
        if (quotedBySkipped(units)) skipped = true;
      } else flush();
    });
    flush();
  });
  return blocks;
};

module.exports = { labelUnits, readTextLayer, buildIndex, containsUnits, checkLabels, findDroppedBlocks };
