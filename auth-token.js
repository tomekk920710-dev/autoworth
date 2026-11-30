import { randomBytes, createHash } from "node:crypto";

/**
 * Issue a single-active token for a user and purpose.
 * The caller must provide callbacks backed by the same database transaction.
 * Raw tokens are returned only to the caller; only their hashes are persisted.
 */
export function issueSingleActiveAuthToken({
  userId,
  kind,
  ttlSeconds,
  nowSeconds = Math.floor(Date.now() / 1000),
  invalidateActive,
  insertToken,
  randomBytesImpl = randomBytes,
  createHashImpl = createHash
}) {
  if (!Number.isSafeInteger(userId) || userId < 1) throw new TypeError("Invalid auth token user id");
  if (typeof kind !== "string" || !["verify", "reset"].includes(kind)) throw new TypeError("Invalid auth token kind");
  if (!Number.isSafeInteger(ttlSeconds) || ttlSeconds < 1) throw new TypeError("Invalid auth token lifetime");
  if (typeof invalidateActive !== "function" || typeof insertToken !== "function") {
    throw new TypeError("Auth token persistence callbacks are required");
  }

  const raw = randomBytesImpl(32).toString("hex");
  const hash = createHashImpl("sha256").update(raw).digest("hex");
  invalidateActive(userId, kind, nowSeconds);
  insertToken(userId, hash, kind, nowSeconds + ttlSeconds);
  return raw;
}
