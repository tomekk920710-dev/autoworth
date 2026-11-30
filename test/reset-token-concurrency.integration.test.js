import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import Database from "better-sqlite3";
import bcrypt from "bcryptjs";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

async function unusedPort() {
  const server = createServer();
  await new Promise((resolve, reject) => server.once("error", reject).listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  await new Promise(resolve => server.close(resolve));
  return port;
}

async function waitForServer(child, url) {
  const deadline = Date.now() + 15000;
  let output = "";
  child.stdout.on("data", chunk => { output += chunk.toString(); });
  child.stderr.on("data", chunk => { output += chunk.toString(); });
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error(`Server exited before listening. Output:\n${output}`);
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(500) });
      if (response.status < 500) return;
    } catch { /* server is still starting */ }
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error(`Server did not become ready. Output:\n${output}`);
}

test("parallel HTTP password-reset requests can consume a reset token only once (SQLite integration)", async t => {
  const directory = await mkdtemp(path.join(tmpdir(), "autoworth-reset-race-"));
  const dbPath = path.join(directory, "integration.db");
  const port = await unusedPort();
  const rawToken = "integration-reset-token-with-sufficient-entropy";
  const tokenHash = createHash("sha256").update(rawToken).digest("hex");
  const originalPassword = "Original-Password-123!";
  const originalHash = await bcrypt.hash(originalPassword, 4);
  const seed = new Database(dbPath);
  seed.exec(`CREATE TABLE users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    plan TEXT DEFAULT 'free',
    report_credits INTEGER DEFAULT 1,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE auth_tokens (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    token_hash TEXT UNIQUE NOT NULL,
    kind TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    used_at INTEGER,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );`);
  const userId = Number(seed.prepare("INSERT INTO users(email,password_hash) VALUES(?,?)").run("race@example.test", originalHash).lastInsertRowid);
  seed.prepare("INSERT INTO auth_tokens(user_id,token_hash,kind,expires_at) VALUES(?,?, 'reset', ?)").run(userId, tokenHash, Math.floor(Date.now() / 1000) + 600);
  seed.close();

  const child = spawn(process.execPath, ["server.js"], {
    cwd: projectRoot,
    env: {
      ...process.env,
      NODE_ENV: "test",
      PORT: String(port),
      DB_PATH: dbPath,
      JWT_SECRET: "integration-test-only-secret-at-least-32-characters",
      PUBLIC_APP_URL: `http://127.0.0.1:${port}`,
      OPENAI_API_KEY: "test-placeholder-key",
      STRIPE_SECRET_KEY: ""
    },
    stdio: ["ignore", "pipe", "pipe"]
  });
  t.after(async () => {
    if (child.exitCode === null) child.kill("SIGTERM");
    await new Promise(resolve => {
      if (child.exitCode !== null) return resolve();
      const timer = setTimeout(resolve, 3000);
      child.once("exit", () => { clearTimeout(timer); resolve(); });
    });
    await rm(directory, { recursive: true, force: true });
  });

  const baseUrl = `http://127.0.0.1:${port}`;
  await waitForServer(child, `${baseUrl}/`);
  const submit = password => fetch(`${baseUrl}/api/auth/reset-password`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ token: rawToken, password })
  });
  const [first, second] = await Promise.all([
    submit("New-Password-Alpha-123!"),
    submit("New-Password-Bravo-456!")
  ]);
  const statuses = [first.status, second.status].sort((a, b) => a - b);
  assert.deepEqual(statuses, [200, 400], "exactly one concurrent reset request must succeed");

  const verify = new Database(dbPath, { readonly: true });
  const user = verify.prepare("SELECT password_hash, session_version FROM users WHERE id=?").get(userId);
  const resetToken = verify.prepare("SELECT used_at FROM auth_tokens WHERE token_hash=?").get(tokenHash);
  verify.close();
  assert.equal(user.session_version, 1, "session version must increment exactly once");
  assert.ok(resetToken.used_at, "the reset token must be consumed");
  const acceptedPassword = await bcrypt.compare("New-Password-Alpha-123!", user.password_hash)
    ? "New-Password-Alpha-123!"
    : "New-Password-Bravo-456!";
  assert.equal(await bcrypt.compare(acceptedPassword, user.password_hash), true);
  const rejectedPassword = acceptedPassword.includes("Alpha") ? "New-Password-Bravo-456!" : "New-Password-Alpha-123!";
  assert.equal(await bcrypt.compare(rejectedPassword, user.password_hash), false, "the losing request must not overwrite the accepted password");
});
