import test from "node:test";
import assert from "node:assert/strict";
import { recalculateSavedEconomics, classifyEconomicsModel, legacyErrorRateToPercent } from "../economics.js";

const base = {
  tasks: 1200, mins: 8, labor: 24, ai: 0.08,
  review: 2, reviewRate: 75, errorRate: 0.04, setup: 12000,
  current: 999999, automation: 999999, saving: 999999, payback: 999999
};

test("recalculates support economics from saved inputs, not stale totals", () => {
  const result = recalculateSavedEconomics(base);
  assert.equal(result.ok, true);
  assert.equal(result.economics.current, 3840);
  assert.equal(result.economics.automation, 816);
  assert.equal(result.economics.saving, 2908.8);
  assert.equal(result.economics.payback, 12000 / 2908.8);
  assert.equal(result.economics.ai, 0.08);
});

test("treats reviewRate=1 as one percent, not one hundred percent", () => {
  const result = recalculateSavedEconomics({ ...base, reviewRate: 1, review: 3, tasks: 500, mins: 8, labor: 30, ai: 0.05, errorRate: 0.03, setup: 500 });
  assert.equal(result.ok, true);
  assert.equal(result.economics.reviewRate, 1);
  assert.equal(result.economics.automation, 25 + (500 * 0.01 * 3 / 60 * 30));
});

test("preserves zero percent and one hundred percent review coverage", () => {
  const zero = recalculateSavedEconomics({ ...base, reviewRate: 0 });
  const full = recalculateSavedEconomics({ ...base, reviewRate: 100 });
  assert.equal(zero.economics.automation, 96);
  assert.equal(full.economics.automation, 1056);
});

test("rejects missing or out-of-range required inputs instead of exporting stale totals", () => {
  assert.equal(recalculateSavedEconomics({ ...base, reviewRate: undefined }).ok, false);
  assert.equal(recalculateSavedEconomics({ ...base, reviewRate: 101 }).ok, false);
  assert.equal(recalculateSavedEconomics({ ...base, tasks: 0 }).ok, false);
});

test("accepts legacy errorRate percentage values above one", () => {
  const result = recalculateSavedEconomics({ ...base, errorRate: 4 });
  assert.equal(result.ok, true);
  assert.equal(result.economics.errorRate, 0.04);
});

test("recalculates the invoice-processing reference case exactly", () => {
  const result = recalculateSavedEconomics({
    tasks: 500, mins: 8, labor: 30, ai: 0.05,
    review: 3, reviewRate: 100, errorRate: 0.03, setup: 500
  });
  assert.equal(result.ok, true);
  assert.ok(Math.abs(result.economics.current - 2000) < 1e-9);
  assert.ok(Math.abs(result.economics.automation - 775) < 1e-9);
  assert.ok(Math.abs(result.economics.saving - 1180) < 1e-9);
  assert.ok(Math.abs(result.economics.payback - 500 / 1180) < 1e-9);
});

import { calculateRiskAdjustedEconomics } from "../economics.js";

const v24 = {
  modelVersion: "2.4", tasks: 500, mins: 8, labor: 30, ai: 0.05,
  review: 3, reviewRate: 100, errorRate: 3, setup: 500,
  fixedMonthly: 20, exceptionRate: 10, exceptionMinutes: 5, correctionMinutes: 6
};

test("V2.4 calculates all incremental monthly cost buckets and negative/positive savings without clamping", () => {
  const r = calculateRiskAdjustedEconomics(v24);
  assert.equal(r.ok, true);
  const e = r.economics;
  assert.ok(Math.abs(e.currentMonthlyCost - 2000) < 1e-9);
  assert.ok(Math.abs(e.costs.aiVariable - 25) < 1e-9);
  assert.ok(Math.abs(e.costs.humanReview - 750) < 1e-9);
  assert.ok(Math.abs(e.costs.exceptionHandling - 125) < 1e-9);
  assert.ok(Math.abs(e.costs.errorCorrection - 45) < 1e-9);
  assert.ok(Math.abs(e.costs.fixedSoftware - 20) < 1e-9);
  assert.ok(Math.abs(e.newMonthlyCost - 965) < 1e-9);
  assert.ok(Math.abs(e.monthlyNetSavings - 1035) < 1e-9);
  assert.ok(Math.abs(e.annualGrossSavings - 12420) < 1e-9);
  assert.ok(Math.abs(e.firstYearNetBenefit - 11920) < 1e-9);
  assert.ok(Math.abs(e.roi12MonthPct - 2384) < 1e-9);
  assert.ok(Math.abs(e.paybackMonths - 500 / 1035) < 1e-12);
});

test("V2.4 retains negative savings and reports no payback for a loss-making workflow", () => {
  const r = calculateRiskAdjustedEconomics({ ...v24, ai: 5, fixedMonthly: 1000, exceptionRate: 100, exceptionMinutes: 60 });
  assert.equal(r.ok, true);
  assert.ok(r.economics.monthlyNetSavings < 0);
  assert.equal(r.economics.paybackMonths, null);
  assert.equal(r.economics.economicallyViable, false);
});

test("V2.4 handles zero implementation cost without infinite ROI", () => {
  const r = calculateRiskAdjustedEconomics({ ...v24, setup: 0 });
  assert.equal(r.ok, true);
  assert.equal(r.economics.roi12MonthPct, null);
  assert.equal(r.economics.paybackMonths, 0);
  assert.equal(r.economics.firstYearNetBenefit, r.economics.annualGrossSavings);
});

test("V2.4 scenario sensitivity is ordered and explicitly not a probability", () => {
  const r = calculateRiskAdjustedEconomics(v24);
  assert.equal(r.ok, true);
  assert.ok(r.economics.scenarios.conservative.monthlyNetSavings <= r.economics.scenarios.realistic.monthlyNetSavings);
  assert.ok(r.economics.scenarios.optimistic.monthlyNetSavings >= r.economics.scenarios.realistic.monthlyNetSavings);
  assert.match(r.economics.scenarioMethod, /not empirical benchmarks or probabilities/i);
});

test("V2.4 rejects missing, negative and out-of-range inputs", () => {
  assert.equal(calculateRiskAdjustedEconomics({ ...v24, exceptionRate: 101 }).ok, false);
  assert.equal(calculateRiskAdjustedEconomics({ ...v24, correctionMinutes: -1 }).ok, false);
  assert.equal(calculateRiskAdjustedEconomics({ ...v24, fixedMonthly: undefined }).ok, false);
});

test("legacy saved report retains original V2.3 calculation and six-minute correction assumption", () => {
  const r = recalculateSavedEconomics({ tasks:500, mins:8, labor:30, ai:.05, review:3, reviewRate:100, errorRate:.03, setup:500 });
  assert.equal(r.ok, true);
  assert.equal(r.economics.legacy, true);
  assert.equal(r.economics.correction, 45);
  assert.ok(Math.abs(r.economics.saving - 1180) < 1e-9);
});


test("V2.4 scenario multipliers are applied to every required cost bucket", () => {
  const r = calculateRiskAdjustedEconomics(v24);
  assert.equal(r.ok, true);
  const c = r.economics.scenarios.conservative;
  const m = r.economics.scenarios.realistic;
  const o = r.economics.scenarios.optimistic;
  assert.ok(Math.abs(c.newMonthlyCost - 1240.5) < 1e-9);
  assert.ok(Math.abs(c.monthlyNetSavings - 759.5) < 1e-9);
  assert.ok(Math.abs(c.implementationCost - 625) < 1e-9);
  assert.ok(Math.abs(c.paybackMonths - 625 / 759.5) < 1e-12);
  assert.ok(Math.abs(o.newMonthlyCost - 799.5) < 1e-9);
  assert.ok(Math.abs(o.monthlyNetSavings - 1200.5) < 1e-9);
  assert.ok(Math.abs(o.implementationCost - 450) < 1e-9);
  assert.ok(Math.abs(o.paybackMonths - 450 / 1200.5) < 1e-12);
  assert.equal(m.newMonthlyCost, 965);
  assert.equal(m.implementationCost, 500);
  assert.equal(c.costs.humanReview, 937.5);
  assert.equal(c.costs.exceptionHandling, 187.5);
  assert.equal(c.costs.errorCorrection, 67.5);
  assert.equal(c.costs.fixedSoftware, 23);
  assert.equal(o.costs.humanReview, 637.5);
  assert.equal(o.costs.exceptionHandling, 87.5);
  assert.equal(o.costs.errorCorrection, 31.5);
  assert.equal(o.costs.fixedSoftware, 18);
});

test("V2.4 saved-report recalculation always regenerates scenarios from validated inputs", () => {
  const stale = { ...calculateRiskAdjustedEconomics(v24).economics,
    scenarios: { conservative: { newMonthlyCost: -999 }, realistic: {}, optimistic: {} },
    saving: 999999, automation: 999999
  };
  const r = recalculateSavedEconomics(stale);
  assert.equal(r.ok, true);
  assert.equal(r.economics.scenarios.conservative.newMonthlyCost, 1240.5);
  assert.ok(Math.abs(r.economics.monthlyNetSavings - 1035) < 1e-9);
});

test("legacy reports remain legacy after repeated recalculation", () => {
  const legacy = { tasks:500, mins:8, labor:30, ai:.05, review:3, reviewRate:100, errorRate:.03, setup:500, modelVersion:"2.3-legacy" };
  const first = recalculateSavedEconomics(legacy);
  const second = recalculateSavedEconomics(first.economics);
  assert.equal(first.ok, true);
  assert.equal(second.ok, true);
  assert.equal(second.economics.legacy, true);
  assert.equal(second.economics.modelVersion, "2.3-legacy");
  assert.ok(Math.abs(second.economics.saving - 1180) < 1e-9);
});


test("recognizes known legacy and V2.4 versions explicitly", () => {
  assert.deepEqual(classifyEconomicsModel({modelVersion:"2.3-legacy"}), {ok:true,model:"legacy"});
  assert.deepEqual(classifyEconomicsModel({modelVersion:"2.4.2"}), {ok:true,model:"v24"});
  assert.equal(classifyEconomicsModel({modelVersion:"banana"}).ok, false);
});

test("rejects missing version on V2.4-shaped payload instead of silently treating it as legacy", () => {
  const {modelVersion, ...unversionedV24} = v24;
  const r = recalculateSavedEconomics(unversionedV24);
  assert.equal(r.ok, false);
  assert.match(r.error, /version is missing/i);
});

test("rejects unknown and malformed version markers", () => {
  assert.equal(recalculateSavedEconomics({...v24, modelVersion:"2.5"}).ok, false);
  assert.equal(recalculateSavedEconomics({...v24, modelVersion:"2.4-beta"}).ok, false);
});

test("rejects booleans, arrays, numeric strings, and excessive values in V2.4 inputs", () => {
  assert.equal(calculateRiskAdjustedEconomics({...v24, tasks:true}).ok, false);
  assert.equal(calculateRiskAdjustedEconomics({...v24, labor:[]}).ok, false);
  assert.equal(calculateRiskAdjustedEconomics({...v24, ai:"0.05"}).ok, false);
  assert.equal(calculateRiskAdjustedEconomics({...v24, tasks:10_000_001}).ok, false);
});

test("rejects invalid legacy numeric JSON types and excessive implementation costs", () => {
  const legacy={tasks:500,mins:8,labor:30,ai:.05,review:3,reviewRate:100,errorRate:.03,setup:500};
  assert.equal(recalculateSavedEconomics({...legacy,labor:true}).ok,false);
  assert.equal(recalculateSavedEconomics({...legacy,setup:100_000_001}).ok,false);
});


test("normalizes legacy fractional and percentage error rates for browser display", () => {
  assert.equal(legacyErrorRateToPercent(0.03), 3);
  assert.equal(legacyErrorRateToPercent(3), 3);
  assert.equal(legacyErrorRateToPercent(1), 100);
  assert.equal(legacyErrorRateToPercent(0), 0);
  assert.equal(legacyErrorRateToPercent(undefined), null);
  assert.equal(legacyErrorRateToPercent("3"), null);
  assert.equal(legacyErrorRateToPercent(101), null);
});

test("rejects legacy reports without human review coverage instead of inventing a fallback", () => {
  const withoutReviewCoverage = { ...base };
  delete withoutReviewCoverage.reviewRate;
  const result = recalculateSavedEconomics(withoutReviewCoverage);
  assert.equal(result.ok, false);
  assert.match(result.error, /reviewRate/);
});

test("preserves legacy percentage error rate and review coverage independently", () => {
  const result = recalculateSavedEconomics({
    ...base, tasks: 500, mins: 8, labor: 30, ai: 0.05,
    review: 3, reviewRate: 75, errorRate: 3, setup: 500
  });
  assert.equal(result.ok, true);
  assert.equal(result.economics.errorRate, 0.03);
  assert.equal(result.economics.reviewRate, 75);
});
