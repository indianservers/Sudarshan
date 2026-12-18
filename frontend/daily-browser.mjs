import { chromium } from "playwright";
import { preview } from "vite";
import { rootCertificates } from "node:tls";
import { readdirSync } from "node:fs";
import assert from "node:assert/strict";
const server = await preview({ preview: { host: "127.0.0.1" } });
const browser = await chromium.launch();
try {
  const p = await browser.newPage();
  await p.goto(server.resolvedUrls.local[0]);
  const path =
    "/assets/" +
    readdirSync("dist/assets").find((n) => n.startsWith("daily.worker-"));
  const results = await p.evaluate(
    async ([path, cert]) => {
      const w = new Worker(path, { type: "module" });
      const test = (...args) =>
        new Promise((resolve, reject) => {
          w.onmessage = (e) => resolve(e.data);
          w.onerror = (e) => reject(Error(e.message));
          w.postMessage(args);
        });
      const f = [new File(["abc"], "abc.txt")],
        img = [
          new File(
            [
              Uint8Array.from(
                atob(
                  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=",
                ),
                (c) => c.charCodeAt(0),
              ),
            ],
            "image.png",
          ),
        ];
      const sha =
        "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";
      const samples = [
        ["<h1>Hello</h1>"],
        ["paths: { /api: { get: {} } }"],
        ["", "", "", f],
        ["Cache-Control: private"],
        [cert],
        ["a=b; Secure"],
        ["example.org", "", "A"],
        ["example.org"],
        ["8.8.8.8"],
        ["192.168.0.1/24"],
        ['{"log":{"entries":[]}}'],
        ["abc", "", "SHA-256"],
        [sha],
        ["abc", "", "Encode"],
        ["e30.e30.a"],
        ["a b", "", "Encode"],
        ["hello", "test", "Encrypt"],
        ["24"],
        ["", "", "", img],
        ["", "", "", img],
        ["", sha, "SHA-256", f],
        ["0", "", "Seconds"],
        ["ERROR x"],
        ["https://example.org", "https://example.org"],
        [sha, sha],
        ["Received: mail"],
        ["example.org 8.8.8.8"],
        ["abc", "a", "g"],
        ['{"x":1}'],
        ["a", "b"],
      ];
      const out = [];
      for (const [i, args] of samples.entries())
        out.push(await test(i + 1, ...args));
      out.push(
        await test(17, out[16].text, "test", "Decrypt"),
        await test(29, "{"),
        await test(24, "https://example.org"),
        await test(25, sha),
      );
      w.terminate();
      return out;
    },
    [path, rootCertificates[0]],
  );
  const expected = [
    "Hello",
    "GET",
    "abc.txt",
    "Caching",
    "issuer",
    "true",
    "Google DNS",
    "RDAP",
    "IPinfo",
    "192.168.0.255",
    "count",
    "ba7816bf",
    "SHA-256",
    "YWJj",
    "claims",
    "a%20b",
    /.{40}/,
    /^.{24}$/,
    /metadata|Image|Width/i,
    "png",
    "true",
    "1970",
    "ERROR",
    "true",
    "true",
    "relay",
    "8.8.8.8",
    "match",
    '"x": 1',
    "Added",
    "hello",
    "SyntaxError",
    "OpenPhish",
    "CIRCL",
  ];
  results.forEach((r, i) => {
    if (!r.text && i !== 31) console.log(i + 1, r);
  });
  expected.forEach((x, i) =>
    assert.match(
      results[i].text ?? results[i].error,
      new RegExp(x),
      "case " + (i + 1) + " " + JSON.stringify(results[i]).slice(0, 120),
    ),
  );
  console.log("Passed", results.length);
} finally {
  await browser.close();
  await server.close();
}
