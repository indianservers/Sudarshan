const { chromium, expect } = require("@playwright/test");
(async () => {
  const b = await chromium.launch({ channel: "chrome" }),
    page = await b.newPage({ viewport: { width: 1440, height: 960 } });
  const errors = [];
  page.on("pageerror", (e) => {
    console.error(e.message);
    errors.push(e.message);
  });
  page.on("console", (m) => {
    if (m.type() === "error") console.error(m.text().slice(0, 160));
  });
  page.setDefaultTimeout(6500);
  try {
    let start = Date.now();
    await page.goto("http://127.0.0.1:8765/#" + process.env.SUD_KEY);
    await page.waitForSelector(".stats");
    console.log("Dashboard ready ms", Date.now() - start);
    let open = (name) =>
      page.locator("aside").getByTitle(name, { exact: true }).click();
    let click = (name) =>
      page
        .locator("article")
        .getByRole("button", { name, exact: true })
        .first()
        .click();
    await open("Setup wizard");
    await click("Set up local lab");
    await click("Approve lab scope");
    await page.waitForSelector(".wizard select");
    for (let test of [
      "requestcheck",
      "utilcheck",
      "socketcheck",
      "evidencecheck",
    ]) {
      try {
        await require("./" + test + ".cjs")(page);
        console.log(test, "passed");
      } catch (e) {
        errors.push(test);
        console.error(test, e.message.slice(0, 460));
        await page.screenshot({ path: test + ".png" });
      }
    }
    for (let [name, action] of [
      ["Astra Test Lab", "Start test"],
      ["Workflow Designer", "Start workflow"],
    ]) {
      await open(name);
      page.once("dialog", (d) => d.accept());
      await click(action);
      await expect(
        page.locator("article").getByText("Completed", { exact: true }).first(),
      ).toBeVisible({ timeout: 15000 });
      console.log(name, "passed");
    }
    await open("HTTPS Lab");
    await page.waitForSelector("article h1");
    const choose = page.getByLabel("Workbench screen");
    for (let n = 12; n <= 30; n++) {
      await choose.selectOption(String(n));
      if (n === 12)
        await page
          .locator(".rq")
          .getByRole("button", { name: "Send", exact: true })
          .click();
      if (n === 19) {
        await page
          .locator(".utility textarea")
          .first()
          .fill(JSON.stringify({ product: "Orbit", stock: 24 }, null, 2));
        await page
          .locator(".utility textarea")
          .last()
          .fill(
            JSON.stringify(
              { product: "Orbit", stock: 22, region: "East" },
              null,
              2,
            ),
          );
      }
      if (n === 20) {
        await page
          .locator(".utility textarea")
          .fill("Atlas17\nOrbit12\nAtlas17\nMoon122\nNova102");
        await click("Analyze");
      }
      await page.waitForTimeout(350);
      await page.locator("article").evaluate((el) => (el.scrollTop = 0));
      await page.screenshot({ path: "docs/phase2/" + n + ".png" });
      if (
        await page
          .locator("article")
          .evaluate((el) => el.scrollWidth > el.clientWidth)
      )
        console.log("overflow", n);
    }
    await require("./analyzercheck.cjs")(page);
    await open("Traffic History");
    start = Date.now();
    await page.locator(".tabulator-row").first().click();
    console.log("Grid ready and select ms", Date.now() - start);
    await page.getByLabel("Send record to").selectOption("12");
    await expect(page.locator(".rq")).toBeVisible();
    expect(errors).toEqual([]);
  } finally {
    await b.close();
  }
})();
