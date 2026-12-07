'use strict';
// Aggregate sanitized ingestion measurements. No PDFs, prompts, or model responses are retained.
const fs = require('fs');

function percentile(sorted, q) {
  if (!sorted.length) return null;
  const rank = (sorted.length - 1) * q;
  const low = Math.floor(rank), high = Math.ceil(rank);
  return Number((sorted[low] + (sorted[high] - sorted[low]) * (rank - low)).toFixed(3));
}
function summarize(records, rates = {}) {
  if (!Array.isArray(records)) throw new TypeError('Expected records array');
  const normalized = records.map((r, i) => {
    const ok = r && r.success === true;
    const latencyMs = Number(r?.latencyMs);
    const promptTokens = Number(r?.promptTokens ?? 0);
    const completionTokens = Number(r?.completionTokens ?? 0);
    if (!r || typeof r.success !== 'boolean' || !Number.isFinite(latencyMs) || latencyMs < 0 ||
      !Number.isSafeInteger(promptTokens) || promptTokens < 0 ||
      !Number.isSafeInteger(completionTokens) || completionTokens < 0) {
      throw new Error(`Invalid record ${i}: expected success:boolean, latencyMs>=0, and nonnegative integer token counts`);
    }
    return { ok, latencyMs, promptTokens, completionTokens };
  });
  const all = normalized.map(r => r.latencyMs).sort((a,b) => a-b);
  const completed = normalized.filter(r => r.ok);
  const pRate = Number(rates.promptUsdPerMillion);
  const cRate = Number(rates.completionUsdPerMillion);
  const hasRates = Number.isFinite(pRate) && Number.isFinite(cRate) && pRate >= 0 && cRate >= 0 &&
    rates.promptUsdPerMillion != null && rates.completionUsdPerMillion != null;
  const totalPrompt = normalized.reduce((n,r) => n + r.promptTokens, 0);
  const totalCompletion = normalized.reduce((n,r) => n + r.completionTokens, 0);
  const totalCost = hasRates ? (totalPrompt*pRate + totalCompletion*cRate)/1_000_000 : null;
  return {
    total: records.length, successful: completed.length, failed: records.length - completed.length,
    successRate: records.length ? Number((completed.length/records.length).toFixed(4)) : null,
    latencyMs: {median: percentile(all, .5), p95: percentile(all, .95)},
    promptTokens: totalPrompt, completionTokens: totalCompletion,
    modelCostUsd: totalCost === null ? null : Number(totalCost.toFixed(6)),
    costAssumption: hasRates ? 'User supplied USD per million token rates' : 'Not calculated; rate inputs absent'
  };
}

if (require.main === module) {
  const input = process.argv[2];
  if (!input) {
    console.error('Usage: node scripts/ingestion-metrics.js <sanitized-records.jsonl> [prompt-usd-per-million] [completion-usd-per-million]');
    process.exitCode = 2;
  } else {
    try {
      const data = fs.readFileSync(input, 'utf8').split(/\r?\n/).filter(Boolean).map((line) => JSON.parse(line));
      const p = process.argv[3], c = process.argv[4];
      const rates = p === undefined || c === undefined ? {} : {promptUsdPerMillion: Number(p), completionUsdPerMillion: Number(c)};
      console.log(JSON.stringify(summarize(data, rates), null, 2));
    } catch (err) {
      console.error(`Metrics input error: ${err.message}`);
      process.exitCode = 1;
    }
  }
}
module.exports = { percentile, summarize };
