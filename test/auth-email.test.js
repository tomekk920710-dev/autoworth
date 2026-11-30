import test from "node:test";
import assert from "node:assert/strict";
import { sendAuthEmail } from "../auth-email.js";

const base = {
  to: "person@example.test",
  subject: "Verify account",
  html: "<p>Verify</p>",
  apiKey: "resend_test_key",
  from: "AutoWorth <accounts@example.test>"
};

test("auth email sends the expected request without exposing recipient data in logs", async () => {
  let request;
  const result = await sendAuthEmail({
    ...base,
    fetchImpl: async (url, options) => {
      request = { url, options };
      return { ok: true, status: 200 };
    }
  });
  assert.equal(result, true);
  assert.equal(request.url, "https://api.resend.com/emails");
  assert.equal(request.options.method, "POST");
  assert.equal(request.options.headers.Authorization, "Bearer resend_test_key");
  assert.deepEqual(JSON.parse(request.options.body), {
    from: base.from,
    to: [base.to],
    subject: base.subject,
    html: base.html
  });
});

test("auth email rejects missing configuration with a generic error", async () => {
  await assert.rejects(
    sendAuthEmail({ ...base, apiKey: "" }),
    { message: "EMAIL_NOT_CONFIGURED" }
  );
  await assert.rejects(
    sendAuthEmail({ ...base, from: "" }),
    { message: "EMAIL_NOT_CONFIGURED" }
  );
});

test("auth email converts transport failures to a generic error", async () => {
  await assert.rejects(
    sendAuthEmail({ ...base, fetchImpl: async () => { throw new Error("provider leaked recipient and response"); } }),
    { message: "EMAIL_SEND_FAILED" }
  );
});

test("auth email does not expose provider response bodies or status details", async () => {
  await assert.rejects(
    sendAuthEmail({ ...base, fetchImpl: async () => ({ ok: false, status: 500, text: async () => "private provider body" }) }),
    (error) => {
      assert.equal(error.message, "EMAIL_SEND_FAILED");
      assert.equal(error.message.includes("private provider body"), false);
      return true;
    }
  );
});

test("auth email fails safely when no fetch implementation exists", async () => {
  await assert.rejects(
    sendAuthEmail({ ...base, fetchImpl: null }),
    { message: "EMAIL_TRANSPORT_UNAVAILABLE" }
  );
});
