import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const server = readFileSync(new URL("../server.js", import.meta.url), "utf8");
const email = readFileSync(new URL("../auth-email.js", import.meta.url), "utf8");
const stripeConfig = readFileSync(new URL("../stripe-config.js", import.meta.url), "utf8");
const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");

test("server validates Stripe Test credentials before creating the Stripe client", () => {
  assert.match(server, /getStripeTestSecretKey\(process\.env\.STRIPE_SECRET_KEY\)/);
  assert.match(server, /new Stripe\(stripeSecretKey\)/);
});

test("auth email helper contains no account-correlated logging", () => {
  assert.doesNotMatch(email, /console\.(?:log|error|warn)/);
  assert.doesNotMatch(server, /\[AUTH_(?:EMAIL|VERIFY|FORGOT|REGISTER)\]/);
});

test("registration delivery failure no longer deletes pending account or verification token", () => {
  const registrationStart = server.indexOf('app.post("/api/auth/register"');
  const verificationStart = server.indexOf('app.post("/api/auth/verify"');
  const registrationRoute = server.slice(registrationStart, verificationStart);
  assert.match(registrationRoute, /Keep the pending account and its hashed verification token if delivery fails/);
  assert.match(registrationRoute, /\.catch\(\(\)=>\{\}\)/);
  assert.doesNotMatch(registrationRoute, /DELETE FROM users|DELETE FROM auth_tokens/);
});

test("all auth email call sites handle asynchronous delivery failures", () => {
  assert.equal((server.match(/void sendAuthEmail\(/g) || []).length, 3);
  assert.equal((server.match(/\.catch\(\(\)=>\{\}\)/g) || []).length, 3);
});

test("README documents the enforced Stripe Test-only configuration", () => {
  assert.match(readme, /V2\.4\.7/);
  assert.match(readme, /Stripe Test\/Sandbox secret key is enforced at startup/i);
});

test("verification, reset and checkout links use configured origin, never request Host", () => {
  assert.match(server, /function appOrigin\(\)\{return PUBLIC_APP_ORIGIN;\}/);
  assert.doesNotMatch(server, /req\.get\(["']host["']\)/);
  assert.doesNotMatch(server, /req\.protocol/);
  assert.match(server, /resolvePublicAppOrigin\(process\.env\.PUBLIC_APP_URL/);
});

test("Stripe configuration helper allows only test secret key prefixes", () => {
  assert.match(stripeConfig, /\^sk_test_\[A-Za-z0-9\]\{16,\}\$/);
  assert.doesNotMatch(stripeConfig, /startsWith\("rk_test_"\)/);
  assert.doesNotMatch(stripeConfig, /startsWith\("sk_live_"\)/);
});
