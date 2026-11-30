import test from "node:test";
import assert from "node:assert/strict";
import { getStripeTestSecretKey } from "../stripe-config.js";

test("Stripe can remain unconfigured without preventing app startup", () => {
  assert.equal(getStripeTestSecretKey(undefined), null);
  assert.equal(getStripeTestSecretKey(""), null);
});

test("Stripe accepts standard Test secret keys", () => {
  assert.equal(getStripeTestSecretKey("sk_test_example1234567890"), "sk_test_example1234567890");
});

test("Stripe rejects restricted Test keys because Checkout permissions are unverified", () => {
  assert.throws(() => getStripeTestSecretKey("rk_test_example123"), /standard Stripe Test\/Sandbox secret key/);
});

test("Stripe rejects Live secret keys", () => {
  assert.throws(() => getStripeTestSecretKey("sk_live_example123"), /standard Stripe Test\/Sandbox secret key/);
  assert.throws(() => getStripeTestSecretKey("rk_live_example123"), /standard Stripe Test\/Sandbox secret key/);
});

test("Stripe rejects malformed and unrecognized configured keys", () => {
  for (const value of [
    "sk_test",
    "sk_test_x",
    "sk_test_example123",
    "sk_test_example1234567890!",
    "sk_test_example1234567890 ",
    "pk_test_example",
    "whsec_example",
    " test_sk_test_example1234567890",
    123
  ]) {
    assert.throws(() => getStripeTestSecretKey(value), /standard Stripe Test\/Sandbox secret key/);
  }
});

test("Stripe rejection message never includes the supplied secret", () => {
  const liveKey = "sk_live_sensitive_value";
  assert.throws(() => getStripeTestSecretKey(liveKey), (error) => {
    assert.equal(error.message.includes(liveKey), false);
    return true;
  });
});
