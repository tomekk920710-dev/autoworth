# AutoWorth V2.4.0 — Risk-Adjusted ROI Engine

## V2.4 input contract (USD)

| Field | Meaning | Unit / range |
|---|---|---|
| `tasks` | Monthly task volume | > 0 |
| `mins` | Current active labor per task | minutes, > 0 |
| `labor` | Fully loaded labor rate | USD/hour, >= 0 |
| `ai` | AI/software variable cost | USD/task, >= 0 |
| `review` | Routine review time per reviewed task | minutes, >= 0 |
| `reviewRate` | Share of tasks receiving routine human review | 0–100% |
| `errorRate` | AI error rate | 0–100% in V2.4 storage |
| `setup` | One-time implementation cost | USD, >= 0 |
| `fixedMonthly` | Fixed software/integration operating cost | USD/month, >= 0 |
| `exceptionRate` | Tasks needing additional exception handling | 0–100% |
| `exceptionMinutes` | Additional exception time per exception | minutes, >= 0 |
| `correctionMinutes` | Additional correction time per AI error | minutes, >= 0 |

The V2.4 storage contract uses `errorRate` as a percentage (e.g. `3` means 3%). V2.3 legacy records continue to use a fraction (e.g. `0.03`) unless legacy percentage values were stored.

## Calculation

- Current monthly labor cost = tasks × current minutes/task ÷ 60 × labor rate.
- AI variable cost = tasks × AI cost/task.
- Routine human review = tasks × review coverage × review minutes ÷ 60 × labor rate.
- Exception handling = tasks × exception rate × additional exception minutes ÷ 60 × labor rate.
- Error correction = tasks × AI error rate × additional correction minutes ÷ 60 × labor rate.
- New monthly operating cost = AI variable + routine review + exception handling + error correction + fixed monthly cost.
- Monthly net savings = current monthly labor cost − new monthly operating cost. Negative values are retained.
- Annual gross savings = monthly net savings × 12.
- First-year net benefit = annual gross savings − one-time implementation cost.
- 12-month ROI = first-year net benefit ÷ implementation cost × 100. If implementation cost is zero, ROI is N/A rather than infinity.
- Payback = implementation cost ÷ positive monthly net savings. If monthly net savings are zero or negative, there is no payback.

Exception and correction minutes are incremental to routine review. Do not count the same employee minutes in more than one cost bucket.

## Scenario factors

These are transparent sensitivity factors, not measured industry benchmarks or probability estimates:

- Conservative: error rate ×1.5, exception rate ×1.5, review time ×1.25, fixed cost ×1.15, setup cost ×1.25.
- Realistic: submitted assumptions unchanged.
- Optimistic: error rate ×0.7, exception rate ×0.7, review time ×0.85, fixed cost ×0.9, setup cost ×0.9.

## Compatibility and deployment

- Existing V2.3 saved reports remain on the legacy formula and legacy six-minute correction assumption when exported as PDF.
- V2.4 adds fields only to the existing `economics_json` payload; no SQLite schema migration is required.
- Authentication, sessions, Stripe Sandbox, payment handling, and database tables are unchanged.
- Run `npm test` before deployment. This build has not been deployed to Render.


V2.4.1 follow-up: the browser imports the shared `economics.js` engine; report writes are server-validated; legacy reports remain on the V2.3 formula through open/save; and all sensitivity multipliers are covered by regression tests. See `CHANGELOG_V2_4_1.txt`.
