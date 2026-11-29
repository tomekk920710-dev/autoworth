/**
 * AutoWorth deterministic economics engine.
 * V2.4 records use modelVersion=2.4. Unversioned records are accepted as
 * legacy only when they do not contain V2.4-only fields. Unknown markers and
 * ambiguous payloads are rejected rather than silently changing calculation models.
 */
const LEGACY_CORRECTION_MINUTES = 6;
const SCENARIOS = {
  conservative: { errorRate: 1.5, exceptionRate: 1.5, reviewMinutes: 1.25, fixedCost: 1.15, setupCost: 1.25 },
  realistic:    { errorRate: 1, exceptionRate: 1, reviewMinutes: 1, fixedCost: 1, setupCost: 1 },
  optimistic:   { errorRate: 0.7, exceptionRate: 0.7, reviewMinutes: 0.85, fixedCost: 0.9, setupCost: 0.9 }
};
const LIMITS = {
  tasks: 10_000_000, mins: 1440, labor: 10_000, ai: 10_000,
  review: 1440, reviewRate: 100, errorRate: 100, setup: 100_000_000,
  fixedMonthly: 100_000_000, exceptionRate: 100,
  exceptionMinutes: 1440, correctionMinutes: 1440
};
const V24_ONLY_FIELDS = ['fixedMonthly','exceptionRate','exceptionMinutes','correctionMinutes','scenarios','scenarioMethod'];
const isPlainObject = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const isFiniteNumber = v => typeof v === 'number' && Number.isFinite(v);
const num = (o,k,d=0) => isFiniteNumber(o?.[k]) ? o[k] : d;
const clamp = (v,min,max) => Math.min(max,Math.max(min,v));
function invalid(message) { return { ok:false, error:message }; }

/**
 * Normalize legacy error-rate storage for the browser's percentage input.
 * Legacy records may store either a fraction (0.03) or a percentage (3).
 * Missing, non-numeric, and out-of-range values are not guessed.
 */
export function legacyErrorRateToPercent(value) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 100) return null;
  return value > 1 ? value : value * 100;
}

export function classifyEconomicsModel(input) {
  if (!isPlainObject(input)) return { ok:false, model:null, error:'Economics data must be an object.' };
  const marker = input.modelVersion;
  if (marker === '2.4' || (typeof marker === 'string' && /^2\.4\.\d+$/.test(marker))) return { ok:true, model:'v24' };
  if (marker === undefined || marker === null || marker === '') {
    if (V24_ONLY_FIELDS.some(k => Object.prototype.hasOwnProperty.call(input,k)))
      return { ok:false, model:null, error:'Economics model version is missing from a V2.4-style record. The report was not recalculated to avoid changing its model.' };
    return { ok:true, model:'legacy' };
  }
  if (typeof marker === 'string' && (/^2\.3(?:\.|-|$)/.test(marker) || marker === 'legacy')) return { ok:true, model:'legacy' };
  return { ok:false, model:null, error:`Unsupported or malformed economics model version: ${String(marker).slice(0,40)}.` };
}

function validateNumericInputs(input, required, { legacy=false } = {}) {
  for (const key of required) {
    if (!isFiniteNumber(input[key])) return `Economics field "${key}" must be a finite JSON number.`;
    if (input[key] < 0 || input[key] > LIMITS[key]) return `Economics field "${key}" is outside the supported range (0–${LIMITS[key]}).`;
  }
  if (input.tasks <= 0 || input.mins <= 0) return 'Monthly tasks and minutes per task must be greater than zero.';
  if (input.reviewRate > 100 || input.errorRate > 100 || (!legacy && input.exceptionRate > 100)) return 'Percentage inputs must be between 0 and 100.';
  return null;
}
function resultIsFinite(result) {
  const values = [result.currentMonthlyCost,result.newMonthlyCost,result.monthlyNetSavings,result.annualGrossSavings,result.implementationCost,result.firstYearNetBenefit,
    result.roi12MonthPct,result.paybackMonths,...Object.values(result.costs)];
  return values.every(v => v === null || (typeof v === 'number' && Number.isFinite(v)));
}

function calculateScenario(input, factors) {
  const tasks=input.tasks, mins=input.mins, labor=input.labor, ai=input.ai, review=input.review;
  const reviewRate=input.reviewRate/100, errorRate=input.errorRate/100, exceptionRate=input.exceptionRate/100;
  const currentLabor = tasks * mins / 60 * labor;
  const aiVariable = tasks * ai;
  const humanReview = tasks * reviewRate * review * factors.reviewMinutes / 60 * labor;
  const exceptionHandling = tasks * exceptionRate * factors.exceptionRate * input.exceptionMinutes / 60 * labor;
  const errorCorrection = tasks * errorRate * factors.errorRate * input.correctionMinutes / 60 * labor;
  const fixedSoftware = input.fixedMonthly * factors.fixedCost;
  const newMonthlyCost = aiVariable + humanReview + exceptionHandling + errorCorrection + fixedSoftware;
  const monthlyNetSavings = currentLabor - newMonthlyCost;
  const implementationCost = input.setup * factors.setupCost;
  const annualGrossSavings = monthlyNetSavings * 12;
  const firstYearNetBenefit = annualGrossSavings - implementationCost;
  const roi12MonthPct = implementationCost > 0 ? firstYearNetBenefit / implementationCost * 100 : null;
  const paybackMonths = monthlyNetSavings > 0 ? (implementationCost === 0 ? 0 : implementationCost / monthlyNetSavings) : null;
  return {
    currentMonthlyCost: currentLabor,
    costs: { aiVariable, humanReview, exceptionHandling, errorCorrection, fixedSoftware, totalOperating: newMonthlyCost },
    newMonthlyCost, monthlyNetSavings, annualGrossSavings, implementationCost,
    firstYearNetBenefit, roi12MonthPct, paybackMonths,
    economicallyViable: monthlyNetSavings > 0,
    assumptions: { errorRatePct:errorRate*100, exceptionRatePct:exceptionRate*100, reviewMinutesMultiplier:factors.reviewMinutes, errorRateMultiplier:factors.errorRate, exceptionRateMultiplier:factors.exceptionRate, fixedCostMultiplier:factors.fixedCost, setupCostMultiplier:factors.setupCost }
  };
}

export function calculateRiskAdjustedEconomics(input) {
  if (!isPlainObject(input)) return invalid('Economics inputs are missing.');
  const required=Object.keys(LIMITS);
  const validationError=validateNumericInputs(input,required);
  if(validationError) return invalid(validationError);
  const scenarios={};
  for (const [name,factors] of Object.entries(SCENARIOS)) {
    const scenario=calculateScenario(input,factors);
    if(!resultIsFinite(scenario)) return invalid('Economics calculation exceeded the supported numeric range. Reduce the input values and try again.');
    scenarios[name]=scenario;
  }
  const realistic=scenarios.realistic;
  return { ok:true, economics:{...input, modelVersion:'2.4', current:realistic.currentMonthlyCost, automation:realistic.newMonthlyCost, saving:realistic.monthlyNetSavings, payback:realistic.paybackMonths, ...realistic, scenarios, scenarioMethod:'Deterministic sensitivity factors; these are not empirical benchmarks or probabilities.', legacy:false} };
}

export function recalculateSavedEconomics(input) {
  if (!isPlainObject(input)) return invalid('Saved economics data is missing.');
  const classification=classifyEconomicsModel(input);
  if(!classification.ok) return invalid(classification.error);
  if(classification.model==='v24') return calculateRiskAdjustedEconomics(input);
  const required=['tasks','mins','labor','ai','review','reviewRate','errorRate'];
  const validationError=validateNumericInputs(input,required,{legacy:true});
  if(validationError) return invalid(`This saved legacy report cannot be safely recalculated: ${validationError}`);
  if(input.setup !== undefined && input.setup !== null && (!isFiniteNumber(input.setup) || input.setup < 0 || input.setup > LIMITS.setup)) return invalid('This saved legacy report has an invalid implementation cost.');
  const {tasks,mins,labor,ai,review}=input, reviewRatePct=input.reviewRate, rawError=input.errorRate;
  const reviewRate=reviewRatePct/100, errorRate=rawError>1?rawError/100:rawError;
  const current=tasks*mins/60*labor, automation=tasks*ai+tasks*reviewRate*review/60*labor;
  const correction=tasks*errorRate*labor*(LEGACY_CORRECTION_MINUTES/60);
  const saving=Math.max(0,current-automation-correction), setup=isFiniteNumber(input.setup)?input.setup:NaN;
  if(![current,automation,correction,saving].every(Number.isFinite)) return invalid('Legacy economics calculation exceeded the supported numeric range.');
  const payback=Number.isFinite(setup)&&setup>0&&saving>0?setup/saving:null;
  return {ok:true,economics:{...input,current,automation,saving,payback,errorRate,reviewRate:reviewRatePct,correction,correctionMinutes:LEGACY_CORRECTION_MINUTES,legacy:true,modelVersion:'2.3-legacy'}};
}
