import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../server.js", import.meta.url), "utf8");
const route = source.match(/app\.post\("\/api\/auth\/reset-password"[\s\S]*?(?=\napp\.post\(|\n\/\/)/)?.[0] || "";

test("password reset consumes the token conditionally inside the password update transaction", () => {
  assert.ok(route.includes("db.transaction("));
  assert.match(route, /UPDATE auth_tokens SET used_at=\? WHERE id=\? AND user_id=\? AND kind='reset' AND used_at IS NULL AND expires_at>\?/);
  assert.ok(route.includes("if(consumed.changes!==1)throw new Error(\"RESET_TOKEN_ALREADY_USED\")"));
  assert.ok(route.indexOf("if(consumed.changes!==1)") < route.indexOf("q.updatePassword.run"));
  assert.ok(route.includes('if(e.message==="RESET_TOKEN_ALREADY_USED")return res.status(400)'));
});
