const { firefox, expect } = require("@playwright/test");
const { watch } = require("./page-performance.cjs");
const [profile, port, other] = process.argv.slice(2);
(async () => {
  const site = new URL("https://127.0.0.1:" + port + "/app");
  const untrusted = await firefox.launch();
  try {
    const tab = await untrusted.newPage();
    await expect(tab.goto(site.href)).rejects.toThrow(
      /SEC_ERROR_UNKNOWN_ISSUER|certificate|SSL_ERROR/i,
    );
  } finally {
    await untrusted.close();
  }
  const context = await firefox.launchPersistentContext(profile, {
    headless: true,
  });
  try {
    const page = context.pages()[0];
    const events = [];
    await watch(page, site, (v) => events.push(v));
    expect(events).toHaveLength(0);
    await page.getByRole("link").click();
    await expect.poll(() => events.length).toBe(1);
    const first = events[0].timings;
    console.log(JSON.stringify(first));
    expect(first.protocol).toMatch(/^TLS 1\.[23]$/);
    expect(first.validTo).toBeGreaterThan(first.validFrom);
    expect(first.elapsed).toBeGreaterThanOrEqual(0);
    await page.goto(site.href + "/details?value=PRIVATE_VALUE");
    await expect.poll(() => events.length).toBe(2);
    expect(events[1].path).toBe("/app/details");
    await page.goto(site.origin + "/application");
    await page.goto("http://127.0.0.1:" + other + "/");
    await page.waitForLoadState("networkidle");
    expect(events).toHaveLength(2);
    expect(JSON.stringify(events)).not.toContain("PRIVATE_VALUE");
    console.log(
      "TLS trust, manual start, URL privacy and origin isolation passed",
    );
  } finally {
    await context.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
