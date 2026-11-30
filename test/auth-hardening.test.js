import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const server = readFileSync(new URL("../server.js", import.meta.url), "utf8");
const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");

test("unknown-account login performs bcrypt comparison against a cost-12 dummy hash", () => {
  assert.match(server, /DUMMY_PASSWORD_HASH=await bcrypt\.hash\(randomBytes\(32\)\.toString\("hex"\),12\)/);
  assert.match(server, /bcrypt\.compare\(pw,u\?\.password_hash\|\|DUMMY_PASSWORD_HASH\)/);
});

test("login does not expose a separate unverified-account response", () => {
  assert.match(server, /if\(!u\|\|!passwordMatches\|\|!u\.email_verified_at\)return res\.status\(401\)/);
  assert.doesNotMatch(server, /res\.status\(403\)\.json\(\{error:"Please verify your email/);
});

test("registration duplicates and successful registrations share a generic response", () => {
  assert.match(server, /if\(String\(e\)\.includes\("UNIQUE"\)\)return res\.json\(\{verificationRequired:true,message:GENERIC_REGISTRATION_MESSAGE\}\)/);
  assert.match(server, /res\.json\(\{verificationRequired:true,message:GENERIC_REGISTRATION_MESSAGE\}\);/);
  assert.match(html, /if\(authMode==='register'\|\|authMode==='forgot'\)\{\$\('merr'\)\.style\.color='#176b45';\$\('merr'\)\.textContent=d\.message/);
});

test("forgot-password and resend-verification responses are generic even when email delivery fails", () => {
  assert.match(server, /GENERIC_VERIFICATION_MESSAGE/);
  assert.match(server, /GENERIC_PASSWORD_RESET_MESSAGE/);
  assert.doesNotMatch(server, /return res\.status\(503\)\.json\(\{error:"(?:We could not send the email|Password reset email could not be sent)/);
});

test("authentication logs do not record account existence or provider response bodies", () => {
  assert.doesNotMatch(server, /AUTH_FORGOT.*(?:FOUND|NOT_FOUND)|Account lookup:/);
  assert.doesNotMatch(server, /Resend rejected request\. HTTP",response\.status,body/);
});
