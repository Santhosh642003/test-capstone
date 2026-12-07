'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { percentile, summarize } = require('../scripts/ingestion-metrics');
test('percentiles are calculated from a sorted distribution', () => {
  assert.equal(percentile([100,200,300,400,500], .5), 300);
  assert.equal(percentile([100,200,300,400,500], .95), 480);
  assert.equal(percentile([], .95), null);
});
test('successful and failed runs contribute to observed latency and success rate', () => {
  const summary = summarize([
    {success:true,latencyMs:1000,promptTokens:100,completionTokens:25},
    {success:false,latencyMs:5000,promptTokens:30,completionTokens:0},
    {success:true,latencyMs:3000,promptTokens:200,completionTokens:50},
  ]);
  assert.equal(summary.total, 3);
  assert.equal(summary.successful, 2);
  assert.equal(summary.failed, 1);
  assert.equal(summary.successRate, 0.6667);
  assert.equal(summary.latencyMs.median, 3000);
  assert.equal(summary.promptTokens, 330);
  assert.equal(summary.completionTokens, 75);
  assert.equal(summary.modelCostUsd, null, 'Never invent model pricing');
});
test('model cost only uses explicitly supplied prices', () => {
  const x = summarize([{success:true,latencyMs:250,promptTokens:1_000_000,completionTokens:500_000}],{promptUsdPerMillion:2,completionUsdPerMillion:8});
  assert.equal(x.modelCostUsd, 6);
});
test('invalid and missing latency or token counts are rejected', () => {
  assert.throws(()=>summarize([{success:true,latencyMs:-5}]), /Invalid record/);
  assert.throws(()=>summarize([{success:false,latencyMs:1,promptTokens:1.5}]), /Invalid record/);
  assert.throws(()=>summarize([{latencyMs:1}]), /Invalid record/);
});
test('empty sample reports no invented success rate or latency', () => {
  const x=summarize([]);
  assert.equal(x.total,0);
  assert.equal(x.successRate,null);
  assert.equal(x.latencyMs.p95,null);
});
