const { firefox, expect } = require("@playwright/test");
const fs = require("node:fs");
(async () => {
  const check = process.argv[3] === "check";
  const key = fs.readFileSync(0, "utf8").trim();
  const context = await firefox.launchPersistentContext(process.argv[2], {
    headless: check,
    ignoreHTTPSErrors: false,
    viewport: null,
  });
  try {
    const page = context.pages()[0];
    const closed = new Promise((resolve) => context.once("close", resolve));
    const response = await page.goto("https://127.0.0.1:8767/#" + key);
    expect(response.ok()).toBeTruthy();
    expect((await response.securityDetails()).issuer).toContain(
      "SecureIT local session",
    );
    await page.waitForSelector(".stats", { timeout: 20000 });
    console.log("Firefox HTTPS dashboard verified");
    if (!check) await closed;
  } finally {
    await context.close();
  }
})().catch(() => {
  console.error("SecureIT could not verify its local HTTPS dashboard.");
  process.exitCode = 1;
});
