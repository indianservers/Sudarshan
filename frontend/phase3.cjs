const { chromium, expect } = require("@playwright/test");
(async () => {
  const b = await chromium.launch({ channel: "chrome" }),
    page = await b.newPage({ viewport: { width: 1440, height: 970 } });
  const errors = [];
  page.on("pageerror", (err) => {
    errors.push(err.message);
    console.log(err.message);
  });
  page.on("console", (m) => {
    if (m.type() === "error") console.log(m.text().slice(0, 200));
  });
  page.setDefaultTimeout(7000);
  const art = page.locator("article"),
    open = (name) =>
      page.locator("aside").getByTitle(name, { exact: true }).click(),
    click = (name) =>
      art.getByRole("button", { name, exact: true }).first().click();
  const choose = (n) =>
    art.getByLabel("Workbench screen").selectOption(String(n));
  const shot = async (n) => {
    await page.waitForTimeout(400);
    await art.evaluate((el) => (el.scrollTop = 0));
    await page.screenshot({ path: "docs/phase3/" + n + ".png" });
    if (await art.evaluate((el) => el.scrollWidth > el.clientWidth))
      console.log("Overflow", n);
  };
  try {
    await page.goto("http://127.0.0.1:8765/#" + process.env.SUD_KEY);
    await page.waitForSelector(".stats");
    await open("Setup wizard");
    await click("Set up local lab");
    await click("Approve lab scope");
    await page.waitForSelector(".wizard select");
    await open("Security Intelligence");
    await click("New assessment");
    for (let i = 0; i < 2; i++) {
      await art.getByLabel("Assessment source").selectOption("Lab");
      await art
        .getByLabel("Assessment title")
        .fill("Atlas · " + (i ? "Follow-up review" : "Baseline review"));
      await click("Preview plan");
      await art.getByLabel(/I approve/).check();
      if (!i) await shot(33);
      await click("Start assessment");
      if (!i) {
        await click("Pause");
        await expect(
          art.getByText("Paused", { exact: true }).first(),
        ).toBeVisible();
        await shot(38);
        await click("Resume");
      }
      await expect(
        art.getByText("Completed", { exact: true }).first(),
      ).toBeVisible();
      if (!i) {
        await choose(45);
        await require("./triagecheck.cjs")(page);
        console.log("Triage passed");
        await choose(33);
      }
    }
    console.log("Both assessments completed");
    for (let i = 32; i <= 51; i++) {
      if ([33, 38].includes(i)) continue;
      if (i === 36 || i === 37) await page.getByTitle("Switch theme").click();
      await choose(i);
      await art.locator("h1").first().waitFor();
      if (i === 32) await page.locator(".toast").waitFor({ state: "hidden" });
      await shot(i);
      console.log(i, await art.locator("h1").first().innerText());
      if (i === 42) await expect(art).toContainText("Signature checked");
    }
    await choose(32);
    await page.reload();
    await expect(art).toContainText("Follow-up review");
    expect(errors).toEqual([]);
    console.log("Phase 3 complete");
  } catch (e) {
    console.log((await art.innerText()).slice(0, 620));
    throw e;
  } finally {
    await b.close();
  }
})();
