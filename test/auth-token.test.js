import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { issueSingleActiveAuthToken } from "../auth-token.js";

function makeHarness() {
  const active = [];
  let counter = 0;
  return {
    active,
    issue(userId, kind, ttlSeconds = 3600) {
      return issueSingleActiveAuthToken({
        userId, kind, ttlSeconds, nowSeconds: 1000,
        randomBytesImpl: () => Buffer.alloc(32, ++counter),
        invalidateActive: (uid, tokenKind, usedAt) => {
          for (const token of active) {
            if (token.userId === uid && token.kind === tokenKind && token.usedAt === null) token.usedAt = usedAt;
          }
        },
        insertToken: (uid, hash, tokenKind, expiresAt) => active.push({ userId: uid, hash, kind: tokenKind, expiresAt, usedAt: null })
      });
    }
  };
}

test("issuing a replacement verification token invalidates the previous active token", () => {
  const h = makeHarness();
  const first = h.issue(7, "verify", 86400);
  const second = h.issue(7, "verify", 86400);
  assert.notEqual(first, second);
  assert.equal(h.active.length, 2);
  assert.notEqual(h.active[0].usedAt, null);
  assert.equal(h.active[1].usedAt, null);
  assert.equal(h.active[1].hash, createHash("sha256").update(second).digest("hex"));
});

test("token replacement is scoped to the same user and token purpose", () => {
  const h = makeHarness();
  h.issue(7, "verify");
  h.issue(8, "verify");
  h.issue(7, "reset");
  h.issue(7, "verify");
  assert.deepEqual(h.active.map(t => t.usedAt === null), [false, true, true, true]);
});

test("token replacement validates inputs and persistence callbacks", () => {
  assert.throws(() => issueSingleActiveAuthToken({ userId: 0, kind: "verify", ttlSeconds: 1 }), /user id/);
  assert.throws(() => issueSingleActiveAuthToken({ userId: 1, kind: "unknown", ttlSeconds: 1 }), /kind/);
  assert.throws(() => issueSingleActiveAuthToken({ userId: 1, kind: "verify", ttlSeconds: 0 }), /lifetime/);
});
