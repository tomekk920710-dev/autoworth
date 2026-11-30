/**
 * Return a Stripe Test-mode secret key or fail closed.
 * Restricted keys are not accepted because their permissions may not cover
 * this application's Checkout API usage. Live keys are rejected to prevent
 * accidental real charges before launch.
 */
export function getStripeTestSecretKey(value) {
  if (value == null || value === "") return null;
  // Stripe secret keys use an opaque alphanumeric suffix. Require a meaningful
  // suffix so placeholder values such as "sk_test_x" fail closed. Do not trim
  // input: whitespace around a secret is a configuration error, not a key.
  const isStandardTestKey =
    typeof value === "string" && /^sk_test_[A-Za-z0-9]{16,}$/.test(value);
  if (!isStandardTestKey) {
    throw new Error("FATAL: STRIPE_SECRET_KEY must be a standard Stripe Test/Sandbox secret key (sk_test_). Live, restricted, or unrecognized keys are not permitted.");
  }
  return value;
}
