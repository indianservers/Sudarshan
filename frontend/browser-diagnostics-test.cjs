const { chromium } = require("@playwright/test");
const { summarize } = require("./browser-diagnostics.cjs");
const http = require("node:http");
const assert = require("node:assert/strict");
(async () => {
  const server = http.createServer((req, res) => {
    res.writeHead(200, {
      "content-type": "text/html",
      "cache-control": "private, max-age=30",
      "x-private": "SYNTHETIC_PRIVATE",
      "set-cookie": [
        "first=SYNTHETIC_PRIVATE; Path=/SYNTHETIC_PRIVATE; Secure; HttpOnly; SameSite=Lax",
        "second=SYNTHETIC_PRIVATE; SameSite=Strict; Max-Age=3600",
        "third=SYNTHETIC_PRIVATE; Secure; SameSite=None; Partitioned",
      ],
    });
    res.end("<p>Local fixture</p>");
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  let browser;
  try {
    browser = await chromium.launch({ channel: "chrome", headless: true });
    const page = await browser.newPage();
    const res = await page.goto(
      "http://127.0.0.1:" + server.address().port + "/",
    );
    const d = summarize(await res.headersArray());
    assert.equal(d.cookies, 3);
    assert.equal(d.secure, 2);
    for (const k of [
      "httpOnly",
      "strict",
      "none",
      "lax",
      "lifetime",
      "partitioned",
    ])
      assert.equal(d[k], 1);
    assert.equal(d.cache, "private");
    assert.doesNotMatch(
      JSON.stringify(d),
      /SYNTHETIC_PRIVATE|first|second|third/,
    );
    assert.equal(summarize([]).cookies, 0);
    console.log(JSON.stringify(d));
  } finally {
    await browser?.close();
    server.close();
  }
})();
