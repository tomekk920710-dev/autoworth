/**
 * Send an authentication email through Resend.
 * This helper intentionally emits no logs: callers are account-dependent, so
 * per-message logs could reveal whether an email address belongs to an account.
 * Errors are generic and never include provider response bodies or recipients.
 */
export async function sendAuthEmail({ to, subject, html, apiKey, from, fetchImpl = globalThis.fetch }) {
  if (!apiKey || !from) throw new Error("EMAIL_NOT_CONFIGURED");
  if (typeof fetchImpl !== "function") throw new Error("EMAIL_TRANSPORT_UNAVAILABLE");

  let response;
  try {
    response = await fetchImpl("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ from, to: [to], subject, html })
    });
  } catch {
    throw new Error("EMAIL_SEND_FAILED");
  }

  if (!response || !response.ok) {
    try { await response?.body?.cancel?.(); } catch {}
    throw new Error("EMAIL_SEND_FAILED");
  }
  // Release the response stream without reading provider content that may
  // contain recipient or account-related metadata.
  try { await response.body?.cancel?.(); } catch {}
  return true;
}
