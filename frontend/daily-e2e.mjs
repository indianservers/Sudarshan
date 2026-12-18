import { chromium } from "playwright";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { rootCertificates } from "node:tls";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
const key = randomUUID(),
  url = "http://127.0.0.1:18785";
const dir = mkdtempSync(join(tmpdir(), "daily-"));
writeFileSync(join(dir, "abc.txt"), "abc");
const proc = spawn(
  "./.venv/Scripts/python.exe",
  [
    "-c",
    'import uvicorn;from backend import main;m=main;m.port=18785;m.origin="' +
      url +
      '";uvicorn.run(m.app,host="127.0.0.1",port=m.port,log_level="error")',
  ],
  {
    cwd: "..",
    env: {
      ...process.env,
      SUD_KEY: key,
      SUD_DB: "",
      SUDARSHANA_MODE: "test",
      SUD_HTTPS: "0",
    },
    stdio: "inherit",
  },
);
const browser = await chromium.launch();
try {
  for (let i = 0; i < 70; i++) {
    try {
      if ((await fetch(url)).ok) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 250));
  }
  const page = await browser.newPage();
  page.setDefaultTimeout(18000);
  page.on("pageerror", (e) => console.error(e.message));
  await page.goto(url + "/#" + key);
  await page.getByText("Daily tools", { exact: true }).click();
  const dialog = page.locator("dialog.daily");
  const cards = dialog.locator(".dailyGrid button");
  await cards.first().waitFor();
  assert.equal(await cards.count(), 30);
  const sha =
    "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";
  const img = {
    name: "test.png",
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=",
      "base64",
    ),
  };
  const cases = [
    ["<h1>Hello</h1>", /Hello/],
    ["paths: { /api: { get: {} } }", /GET/],
    [dir, /abc.txt/],
    ["Cache-Control: private", /Caching/],
    [rootCertificates[0], /issuer/],
    ["a=b; Secure", /true/],
    ["example.org", /"type": 1/],
    ["example.org", /ldhName|EXAMPLE.ORG/i],
    ["8.8.8.8", /"country"/],
    ["192.168.0.1/24", /192.168.0.255/],
    [
      '{"log":{"entries":[{"request":{"method":"GET","url":"https://example.org"},"response":{"status":200},"time":5}]}}',
      /200/,
    ],
    ["abc", new RegExp(sha)],
    [sha, /SHA-256/],
    ["abc", /YWJj/],
    ["e30.e30.a", /claims/],
    ["a b", /a%20b/],
    ["hello", /.{40}/, "sample passphrase"],
    ["24", /^.{24}$/],
    [img, /metadata|Image|Width/i],
    [img, /png/],
    [join(dir, "abc.txt"), /"match": true/, sha],
    ["0", /1970/],
    ["ERROR x", /ERROR/],
    ["https://example.org", /"listed": false/],
    [sha, /"known": (true|false)/],
    ["Received: mail", /relay/],
    ["example.org 8.8.8.8", /8.8.8.8/],
    ["abc", /match/, "a"],
    ['{"x":1}', /"x": 1/],
    ["a", /Added/, "b"],
  ];
  let failed = 0;
  for (const [i, [a, expected, b]] of cases.entries()) {
    await cards.nth(i).click();
    try {
      const fields = dialog.locator("textarea");
      if ([3, 19, 20, 21].includes(i + 1))
        await dialog.locator("input[type=file]").setInputFiles(a);
      else await fields.first().fill(a);
      if (b)
        await (
          i === 16 ? dialog.locator("input[type=password]") : fields.last()
        ).fill(b);
      const run = async () => {
        await dialog.locator(".dailyRun").click();
        return dialog.locator("pre,[role=alert]").innerText();
      };
      const out = await run();
      assert.match(out, expected);
      if (i === 16) {
        await dialog.locator("select").selectOption("Decrypt");
        await fields.first().fill(out);
        assert.equal(await run(), "hello");
      }
      console.log(i + 1, "passed");
    } catch (e) {
      failed++;
      console.error(i + 1, e.message.slice(0, 350));
    }
    await dialog.getByText("← All tools").click();
  }
  assert.equal(failed, 0);
  assert.equal(page.context().pages().length, 1);
} finally {
  await browser.close();
  proc.kill();
  rmSync(join(dir, "abc.txt"));
  rmSync(dir, { recursive: true });
}
