import { Client, ApiError } from "./client.mts";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const records = JSON.parse(readFileSync(0, "utf8"));
const token = "svc_" + "a".repeat(43);
global.fetch = async (url, init) => {
  assert.equal(init.headers.Authorization, "Bearer " + token);
  assert.equal(init.redirect, "error");
  const parsed = new URL(url);
  assert.equal(parsed.origin, "http://127.0.0.1:8765");
  const [status, text] = records[parsed.pathname + parsed.search];
  return new Response(text, { status });
};
const client = new Client(token);
const [p] = await client.projects();
assert.equal((await client.findings(p.id, { q: "a &b" })).items.length, 0);
await assert.rejects(client.findings("foreign"), ApiError);
assert.throws(() => client.findings("../foo"));
