const { chromium, expect } = require("@playwright/test");
(async () => {
  const browser = await chromium.launch({ channel: "chrome" }),
    page = await browser.newPage({ viewport: { width: 1500, height: 1030 } }),
    art = page.locator("article"),
    errors = [];
  page.on("pageerror", (e) => {
    errors.push(e.message);
    console.log(e.message);
  });
  page.on("dialog", (d) => d.accept());
  page.setDefaultTimeout(8500);
  const open = (x) =>
      page.locator("aside").getByTitle(x, { exact: true }).click(),
    click = (x) =>
      art.getByRole("button", { name: x, exact: true }).first().click(),
    choose = async (n) => {
      await art.getByLabel("Workbench screen").selectOption(String(n));
      await art.locator("h1").first().waitFor();
      console.log(n, await art.locator("h1").first().innerText());
    };
  try {
    await page.goto("http://127.0.0.1:8765/#" + process.env.SUD_KEY);
    await page.waitForSelector(".stats");
    await page.keyboard.press("Alt+a");
    await expect(page.locator(".daDrawer")).toBeVisible();
    await page.keyboard.press("Escape");
    await open("Setup wizard");
    await click("Set up local lab");
    await click("Approve lab scope");
    await page.waitForSelector(".wizard select");
    await open("Security Intelligence");
    await click("New assessment");
    await art.getByLabel("Assessment source").selectOption("Lab");
    await click("Preview plan");
    await art.getByLabel(/I approve/).check();
    await click("Start assessment");
    await expect(art).toContainText("Completed");
    await choose(59);
    for (const [k, v] of Object.entries({
      title: "Review handbook",
      source: "Internal test policy",
      verified: "2026-01-01",
      text: "Review response configuration with the service owner. Retain the supporting evidence for each assessment.",
    }))
      await art.getByLabel("Document " + k).fill(v);
    await art.getByLabel(/Approve for local/).check();
    await click("Index document");
    await click("Reindex");
    for (const n of [
      52, 55, 53, 54, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69,
      70, 71,
    ]) {
      await choose(n);
      if (n === 52) {
        await art.getByLabel(/Approved knowledge/).check();
        await click("Preview context");
        await click("Send question");
        await expect(art).toContainText("First output");
      }
      if (n === 55) {
        await art.getByLabel("Authorize training").check();
        if (
          await art.getByText("Train and evaluate", { exact: true }).isEnabled()
        ) {
          const r = page.waitForResponse((r) => r.url().endsWith("/train"), {
            timeout: 70000,
          });
          await click("Train and evaluate");
          expect((await r).ok()).toBeTruthy();
          console.log("Training passed");
        }
      }
      if (n === 56) {
        const review = page.waitForResponse((r) =>
          r.url().endsWith("/analytics/review"),
        );
        await click("Accepted for review");
        expect((await review).ok()).toBeTruthy();
        await expect(art).toContainText("Accepted for review");
      }
      if (n === 58) {
        await art.getByLabel("Project query").fill("Show recurring findings");
        await click("Search project");
      }
      if (n === 65) await click("Approve and run");
      if (n === 66) {
        await click("Install");
        await expect(
          art.getByRole("button", { name: "Enable", exact: true }).first(),
        ).toBeVisible();
      }
      if (n === 67) {
        await click("Enable");
        await click("Run");
      }
      if (n === 69) {
        await art.getByLabel("Client name").fill("Test reader");
        await click("Issue token");
        await click("Revoke");
        await expect(art).toContainText("Revoked");
      }
      if (n === 71) {
        await art
          .getByLabel("Reviewer notes")
          .fill("Verify the recorded observations with the application owner.");
        await click("Generate draft");
        await expect(art).toContainText("Verify the recorded observations");
      }
      await page.waitForTimeout(300);
      await page.locator(".toast").waitFor({ state: "hidden" });
      await art.evaluate((a) => (a.scrollTop = 0));
      await page.screenshot({ path: "docs/phase4/" + n + ".png" });
      if (await art.evaluate((a) => a.scrollWidth > a.clientWidth + 1))
        console.log("Overflow", n);
    }
    await page.reload();
    await expect(art).toContainText("Verify the recorded observations");
    expect(errors).toEqual([]);
    console.log("Phase 4 passed");
  } catch (e) {
    console.log((await art.innerText()).slice(0, 380));
    throw e;
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
