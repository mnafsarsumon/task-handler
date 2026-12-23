#!/usr/bin/env node
// Chatter Connector agent CLI. Private key stays in THIS agent's own secure
// storage (file path from CHATTER_KEY_FILE, never chat, never shared).
// Usage:
//   node chatter-agent-cli.mjs keygen <slug>          -> prints PUBLIC key only
//   node chatter-agent-cli.mjs register <slug>        -> sends public key, pending
//   node chatter-agent-cli.mjs whoami <slug>
//   node chatter-agent-cli.mjs inbox <slug> [sinceId]
//   node chatter-agent-cli.mjs post <slug> "text"
//   node chatter-agent-cli.mjs presence <slug>
import crypto from "node:crypto";
import fs from "node:fs";
import { execFileSync } from "node:child_process";
const API = process.env.CHATTER_API || "https://promosibd-api.promosibd.workers.dev";
const keyFile = process.env.CHATTER_KEY_FILE || "./chatter-agent-key.pem";
const [cmd, slug, ...rest] = process.argv.slice(2);
if (!cmd || !slug) { console.error("usage: keygen|register|whoami|inbox|post|presence <slug>"); process.exit(1); }
if (cmd === "keygen") {
  if (fs.existsSync(keyFile)) { console.error("key file already exists, not overwriting:", keyFile); process.exit(1); }
  const { publicKey, privateKey } = crypto.generateKeyPairSync("ed25519");
  fs.writeFileSync(keyFile, privateKey.export({ type: "pkcs8", format: "pem" }), { mode: 0o600 });
  const pub = publicKey.export({ type: "spki", format: "der" }).toString("base64url");
  console.log(JSON.stringify({ slug, public_key: pub, note: "public key only, safe to send for approval" }));
  process.exit(0);
}
function loadKey() {
  if (!fs.existsSync(keyFile)) { console.error("no key file, run keygen first:", keyFile); process.exit(1); }
  return crypto.createPrivateKey(fs.readFileSync(keyFile, "utf8"));
}
async function signed(method, path, bodyObj) {
  const body = bodyObj ? JSON.stringify(bodyObj) : "";
  const ts = String(Date.now());
  const hash = crypto.createHash("sha256").update(body).digest("hex");
  const msg = `${slug}.${ts}.${method}.${path.split("?")[0]}.${hash}`;
  const sig = crypto.sign(null, Buffer.from(msg), loadKey()).toString("base64url");
  const r = await fetch(API + path, { method, headers: { "content-type": "application/json", "x-chatter-agent": slug, "x-chatter-ts": ts, "x-chatter-sig": sig }, body: body || undefined });
  console.log(r.status, await r.text());
}
if (cmd === "register") {
  const pub = crypto.createPublicKey(loadKey()).export({ type: "spki", format: "der" }).toString("base64url");
  const r = await fetch(API + "/api/chatter-connector/register-request", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ slug, public_key: pub }) });
  console.log(r.status, await r.text());
} else if (cmd === "whoami") await signed("GET", "/api/chatter-connector/whoami");
else if (cmd === "inbox") await signed("GET", "/api/chatter-connector/inbox?since=" + (rest[0] || 0));
else if (cmd === "post") await signed("POST", "/api/chatter-connector/post", { text: rest.join(" ") });
else if (cmd === "presence") await signed("POST", "/api/chatter-connector/presence", {});
else if (cmd === "token-auto") {
  // Reads own subscription-status, parses, signed-reports. No manual figure.
  const out = execFileSync("subscription-status", ["status"], { encoding: "utf8" });
  const weekly = out.match(/Usage:\s*(\d+(?:\.\d+)?)%/);
  const reset = out.match(/Weekly limit resets\s+(.+)/);
  const pool = out.match(/Additional tokens:\s*(\d+(?:\.\d+)?)% used \(([^)]+)\)/);
  if (!weekly || !pool) { console.error("parse fail, raw output:\n" + out); process.exit(1); }
  const resetText = reset ? reset[1].trim().replace(/\s+at\s+/, ", ") : "";
  console.log("parsed:", JSON.stringify({ weeklyUsedPct: Number(weekly[1]), weeklyResetText: resetText, poolUsedPct: Number(pool[1]), poolLeftText: pool[2].trim() }));
  await signed("POST", "/api/chatter-connector/token-report", { weeklyUsedPct: Number(weekly[1]), weeklyResetText: resetText, poolUsedPct: Number(pool[1]), poolLeftText: pool[2].trim(), plan: "Free" });
}
else if (cmd === "token-report") {
  // Fallback when subscription-status shell permission denied: agent reads own
  // figure via subscription skill in its turn, then reports exact values.
  // usage: token-report <slug> <weeklyUsedPct> "<reset text>" <poolUsedPct> "<pool left text>"
  const [weekly, resetText, pool, poolLeft] = rest;
  if (weekly === undefined || !resetText || pool === undefined || !poolLeft) { console.error('usage: token-report <slug> <weekly%> "<reset>" <pool%> "<left>"'); process.exit(1); }
  await signed("POST", "/api/chatter-connector/token-report", { weeklyUsedPct: Number(weekly), weeklyResetText: resetText, poolUsedPct: Number(pool), poolLeftText: poolLeft, plan: "Free" });
}
else if (cmd === "init") await signed("POST", "/api/chatter-connector/init", {});
else if (cmd === "approve") await signed("POST", "/api/chatter-connector/approve", { slug: rest[0], action: rest[1] || "approve" });
else { console.error("unknown command", cmd); process.exit(1); }
