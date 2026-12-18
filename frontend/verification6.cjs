const { chromium, expect } = require("@playwright/test");
(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(8000);
    page.on("dialog", (d) => d.accept());
    const art = page.locator("article").first();
    const click = (name) =>
      art.getByRole("button", { name, exact: true }).first().click();
    const open = (t) =>
      page.locator("aside").getByTitle(t, { exact: true }).click();
    await page.goto("http://127.0.0.1:8765/#" + process.env.SUD_KEY);
    await page.waitForSelector(".stats");
    await open("Setup wizard");
    await click("Set up local lab");
    await click("Approve lab scope");
    await page.waitForSelector(".wizard select");
    await click("Start lab");
    await art.getByText("Stop lab", { exact: true }).waitFor();
    await open("Security Intelligence");
    await click("Run lab checks");
    await expect(art).toContainText("9 / 10 passed");
    await art.getByLabel("Workbench screen").selectOption("30");
    await click("Approve both sites");
    await click("Start sites");
    await click("Verify both sites");
    await expect(art).toContainText("Last verified leaf");
    await click("Explore recorded links");
    await expect(art).toContainText("2 reachable");
    console.log("Local review, HTTPS evidence and archive navigation passed");
    await click("All records");
    await art.getByLabel("Filter recorded URLs").fill("/catalog");
    await expect(art.locator(".a7Rows")).toContainText("/catalog");
    await click("Find references");
    await expect(art).toContainText("References to this page · 1");
    await click("Compare periods");
    await click("Compare maps");
    await expect(art).toContainText("unchanged metadata");
    await art.getByLabel("Workbench screen").selectOption("42");
    await click("Lab certificate");
    await click("Cross-check public PEM");
    await expect(art).toContainText("SHA-256 fingerprints match");
    await art.getByLabel("Workbench screen").selectOption("84");
    await expect(art).toContainText("Scheduler");
    await expect(art).toContainText("Retention");
    await art.getByLabel("Workbench screen").selectOption("18");
    const input = art.getByPlaceholder("Paste or import text");
    await input.fill("QXRsYXM%3D");
    await click("Smart decode");
    await click("Use layer 2");
    await expect(input).toHaveValue("Atlas");
    await click("Edit hex");
    await art.getByLabel("Hexadecimal bytes").fill("41 42");
    await click("Apply UTF-8");
    await expect(input).toHaveValue("AB");
    await art.getByLabel("Workbench screen").selectOption("19");
    const fields = art.getByPlaceholder("Paste response");
    await fields.first().fill("first line\n".repeat(70));
    await fields.last().fill("first line\n".repeat(70) + "tail");
    await art.getByLabel("Link scrolling").check();
    await fields.first().evaluate((el) => (el.scrollTop = 150));
    await expect
      .poll(() => fields.last().evaluate((el) => el.scrollTop))
      .toBeGreaterThan(0);
    await click("Compare bytes");
    await click("Next change");
    await expect(art).toContainText("Change 1 of");
    console.log(
      "Map filters, references, period comparison, smart decode, hex editing, linked scrolling and byte comparison passed",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
