import { createServer } from "vite";
import { chromium } from "playwright";
import assert from "node:assert/strict";
const server = await createServer({ server: { host: "127.0.0.1" } });
await server.listen();
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(6000);
  page.on("pageerror", console.error);
  await page.route("**/daily-test", (r) =>
    r.fulfill({
      contentType: "text/html",
      body: '<div id="root"></div><script type="module">import React from "/node_modules/.vite/deps/react.js";import client from "/node_modules/.vite/deps/react-dom_client.js";import Tools from "/src/DailyTools.tsx";client.createRoot(document.querySelector("#root")).render(React.createElement(Tools, {close:()=>{}}))</script>',
    }),
  );
  await page.goto(server.resolvedUrls.local[0] + "daily-test");
  await page.waitForSelector(".dailyGrid button");
  assert.equal(await page.locator(".dailyGrid button").count(), 30);
  await page.locator("input").fill("Base64 Converter");
  await page.locator(".dailyGrid button").click();
  await page.locator("textarea").fill("abc");
  await page.locator(".dailyRun").click();
  await page.waitForSelector("pre");
  assert.equal(await page.locator("pre").textContent(), "YWJj");
  console.log("UI passed");
} finally {
  await browser.close();
  await server.close();
}
