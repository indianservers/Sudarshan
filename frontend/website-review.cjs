const { chromium, expect } = require("@playwright/test");
const fs = require("node:fs");
(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(4500);
    page.on("pageerror", (e) => console.error(e.message));
    await page.goto("http://127.0.0.1:19652/#" + process.env.SUD_KEY);
    async function dashboard() {
      await page
        .locator("aside")
        .getByTitle("Security Intelligence", { exact: true })
        .click();
      await page.getByLabel("Workbench screen").first().selectOption("80");
      await page.getByLabel("Website URL", { exact: true }).waitFor();
    }
    await dashboard();
    const site = "http://localhost:8080/myapp";
    await page.getByLabel("Website URL", { exact: true }).fill(site);
    async function download(name) {
      const [file] = await Promise.all([
        page.waitForEvent("download"),
        page.getByRole("button", { name, exact: true }).first().click(),
      ]);
      return JSON.parse(fs.readFileSync(await file.path(), "utf8"));
    }
    if (process.env.SUD_TEST_CAPTURE) {
      await page
        .getByRole("button", { name: "Review recorded response" })
        .click();
      await page.getByText(/1 Recorded/).waitFor();
      const captured = await download("Download JSON");
      expect(captured.counts).toEqual({ Recorded: 1, Unknown: 13 });
      expect(captured.method).toContain("HTTP status 200");
      await page
        .getByRole("button", { name: "New review", exact: true })
        .click();
    }
    await page.getByRole("button", { name: "Save URL report" }).click();
    await page.getByText(/14 Unknown/).waitFor();
    const address = await download("Download JSON");
    expect(address.counts).toEqual({ Unknown: 14 });
    expect(address.site).toBe(site);
    await page.getByRole("button", { name: "New review", exact: true }).click();
    if (process.env.SUD_TEST_POLICY) {
      await page.getByText("Optional app declaration").click();
      await page.getByRole("button", { name: "Collect and review" }).click();
      await page.getByText(/14 Meets baseline/).waitFor();
      const published = await download("Download JSON");
      expect(published.published).toBeGreaterThan(0);
      expect(published.site).toBe(site);
      await page
        .getByRole("button", { name: "New review", exact: true })
        .click();
    }
    await page.getByText("Manual settings and file import").click();
    const evidence = await download("Download evidence template");
    for (const [k, v] of Object.entries(evidence.choices))
      evidence.settings[k] = v[0];
    evidence.settings.secure = "Disabled";
    await page.getByLabel(/Import configuration evidence/).setInputFiles({
      name: "config.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(evidence)),
    });
    await page.getByText(/14 of 14 supplied/).waitFor();
    await page.getByRole("button", { name: "Compare and save review" }).click();
    await page.getByText(/1 Review · 0 Unknown/).waitFor();
    await page.reload();
    await dashboard();
    await page.getByLabel("Website history").selectOption(site);
    const history = page.getByLabel("Saved configuration reviews");
    await expect(history.locator("option")).toHaveCount(
      (process.env.SUD_TEST_POLICY ? 4 : 3) +
        Number(!!process.env.SUD_TEST_CAPTURE),
    );
    await history.selectOption({ index: 1 });
    const report = await download("Download JSON");
    expect(report.site).toBe(site);
    expect(report.results).toHaveLength(14);
    expect(report.counts.Review).toBe(1);
    if (process.env.SUD_TEST_DIAGNOSTICS) {
      await page
        .getByLabel("Website history")
        .selectOption("http://localhost:8080/");
      await expect(history.locator("option")).toHaveCount(2);
      await history.selectOption({ index: 1 });
      await page
        .getByRole("heading", { name: "Response metadata and cookie counts" })
        .waitFor();
      const snapshot = await download("Download JSON");
      expect(snapshot.diagnostics["Set-Cookie fields"]).toBe("2");
      expect(snapshot.diagnostics.HttpOnly).toBe("1");
      expect(JSON.stringify(snapshot)).not.toContain("/myapp");
    }
    console.log("Website review passed");
  } finally {
    await browser.close();
  }
})();
