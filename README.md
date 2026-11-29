## AutoWorth V2.4.7.4

Risk-adjusted ROI engine with shared browser/server/PDF calculations, strict model-version handling, bounded numeric validation, and legacy V2.3 report compatibility.

### Historical release note: V2.3.10

- Fixed PDF downloads to use the saved report title from the server's `Content-Disposition` header.
- Prefers UTF-8 `filename*`, falls back to `filename`, sanitizes the filename, and preserves the `.pdf` extension.
- No changes to Stripe, authentication, report storage, or PDF calculation logic.

# AutoWorth V2.4.7.4

Premium workflow automation analysis SaaS. The app provides AI workflow interpretation, deterministic economics, risk-aware decisions, saved reports, PDF export and Stripe Full Report checkout.

## Required environment
- `NODE_ENV=production`
- `JWT_SECRET` — long random secret
- `OPENAI_API_KEY`
- `OPENAI_MODEL` (default `gpt-5.4`)
- `PUBLIC_APP_URL`
- `DB_PATH` — point this to a persistent mounted disk path in production
- `RESEND_API_KEY` — Resend API key for verification and password reset email
- `EMAIL_FROM` — sender address on a domain verified in Resend
- `STRIPE_SECRET_KEY`, `STRIPE_PRICE_ID`, `STRIPE_WEBHOOK_SECRET` — Stripe Test/Sandbox secret key is enforced at startup; this release rejects non-Test keys. Use a standard `sk_test_` value. Restricted `rk_test_` keys are intentionally rejected because the required Checkout permissions have not been verified.

## Email setup
Create a Resend account, verify a sending domain, then add `RESEND_API_KEY` and `EMAIL_FROM` in Render. `EMAIL_FROM` should be a verified sender, e.g. `AutoWorth <accounts@your-verified-domain>`.

Registration intentionally does not create an authenticated session until the user verifies their email. Verification links expire after 24 hours. Password reset links expire after one hour and are single-use. The API stores only SHA-256 hashes of the random tokens.

## Local development
```bash
npm ci
npm run dev
```

For local development, set `PUBLIC_APP_URL=http://localhost:3000`. Production startup requires a valid HTTPS `PUBLIC_APP_URL`; email and Checkout links are never derived from request Host headers.

## Deployment notes
The included Render blueprint lists the required environment variables but does not provision persistent disk storage on the Free plan. Before accepting real customer accounts/payments, configure durable storage or migrate SQLite to a managed database. Never use Stripe Live keys until checkout, webhook fulfillment, report recovery, and refund/support flows have passed QA.


## Render persistent SQLite storage (V2.0.2)

This build keeps the existing SQLite application code and moves the database to `/var/data/autoworth.db` on a Render persistent disk. The Render service must use the Starter web-service plan and have a 1 GB persistent disk mounted at `/var/data`. The first boot copies the previous local `autoworth.db` into the persistent disk if the destination database does not exist. This is a one-time migration safeguard; it does not replace a separate backup strategy.

Important: persistent disks are attached to one service instance and prevent horizontal scaling. This is an economical early-stage setup for the current single-instance application. For growth or multiple instances, migrate to managed PostgreSQL.

### V2.1 economics extraction
Each analysis now returns eight structured economics assumptions. Values are marked as explicit or estimated, and the UI clears prior values before each new workflow to prevent stale assumptions. Estimated values should be verified before relying on savings forecasts.


## V2.2 report experience
- PDF export uses a clearer report hierarchy, executive decision panel, economics summary, readable workflow steps, architecture and implementation plan. Long reports flow across pages with consistent page headers and footers.
- Saved reports can be renamed from the report list. Names are limited to 80 characters and are updated server-side for the signed-in owner only.
- Existing Stripe Test/Sandbox checkout and paid-report recovery logic are unchanged.


## V2.3 PDF quality
- Redesigned PDF report with stronger contrast, KPI cards, a monthly cost comparison chart, clearer financial adjustments and consistent pagination.
- PDF filenames now follow the Saved Report title when downloaded.


### V2.3.8 PDF economics consistency
PDF economics totals are recalculated from the saved deterministic inputs at export time. The AI/software unit-cost assumption is sourced from the same saved value, avoiding contradictory AI-generated assumption text.


### V2.3.9 PDF economics validation
- Fixes human-review coverage handling: saved `reviewRate` is consistently interpreted as a percentage from 0 to 100, so 1 means 1%, not 100%.
- Extracts deterministic PDF economics recalculation into a tested shared server module.
- Rejects PDF export when required saved inputs are missing or outside supported ranges instead of silently displaying stale summary totals.
- Keeps AI error rate fraction handling compatible with legacy percentage values above 1.
- Improves filtering of AI-generated AI/software cost assumptions and renders human-review coverage in percentage units.
- Adds automated regression tests for 1%, 0%, 100%, missing inputs, legacy error-rate values, and the known invoice/support economics examples.


## V2.3.11
- Accessible password visibility toggles for login, registration, and password reset fields.
- Improved browser/password-manager autocomplete metadata for account credentials.


## Current release — V2.4.7.4

V2.4.7.4 is a documentation and release-metadata correction on top of V2.4.7.3. It does not change application behavior, database schema, authentication logic, economics calculations, PDF generation, Stripe integration, or dependencies.

The V2.4.7.3 release includes a committed `package-lock.json` for `npm ci`, production HTTPS enforcement for `PUBLIC_APP_URL`, Stripe standard Test-key validation, and a local HTTP/SQLite password-reset concurrency integration test. The concurrency test verifies that two simultaneous reset requests using the same token result in exactly one successful request and one rejected request, with a single password update and session-version increment.

Validation reported for V2.4.7.3: 62 automated tests passed, 0 failed, and 0 skipped in the developer's Windows environment; the independent Codex audit also reported 62/62 passing tests. The developer additionally reported a successful `npm ci` and an npm audit result of 0 vulnerabilities. These results do not establish Linux/Render compatibility or production readiness.

**Release gate:** NOT APPROVED FOR STAGING OR PRODUCTION until dependency verification in the intended build environment, Linux/native SQLite installation, and controlled staging end-to-end flows are completed. See `CHANGELOG_V2_4_7_4.txt` and `CHANGELOG_V2_4_7_3.txt`. Stripe must remain in Test/Sandbox mode.


## V2.3.13 authentication and database reliability
- Password reset increments a per-user session version, revoking previously issued JWT sessions.
- SQLite foreign-key enforcement is enabled and verified at startup; pre-existing violations are reported without destructive cleanup.
- Password visibility controls now switch between open-eye and crossed-out-eye icons with accessible state labels.
- See `CHANGELOG_V2_3_13.txt` for migration and validation notes.


## V2.3.14

Fixes password visibility toggles on the password-reset screen using delegated click handling and explicit field targeting. No database schema, Stripe configuration, or persistent-disk changes.
