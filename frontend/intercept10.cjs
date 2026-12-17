const { chromium, expect } = require("@playwright/test");
(async () => {
  const b = await chromium.launch({ channel: "chrome" });
  try {
    const p = await b.newPage({ viewport: { width: 1460, height: 960 } });
    p.setDefaultTimeout(6000);
    p.on("dialog", (d) => d.accept());
    await p.goto("http://127.0.0.1:8765/#" + process.env.SUD_KEY);
    const open = (name) =>
      p.locator("aside").getByTitle(name, { exact: true }).first().click();
    const click = (name) =>
      p.locator("article").getByRole("button", { name, exact: true }).click();
    await open("Traffic History");
    const checks = p.getByRole("checkbox", { name: /Pick record/ });
    await checks.first().check();
    await checks.nth(1).check();
    await click("Intercept Review");
    const view = p.locator(".ir10");
    await expect(view).toContainText("2 pending");
    await expect(view.locator("h2")).toContainText("Route 1");
    await p.keyboard.press("j");
    await expect(view).toContainText("2 / 2");
    await click("Reveal routes");
    await click("Mask routes");
    await click("Mark reviewed");
    await expect(view).toContainText("1 reviewed");
    await click("Defer matching");
    await expect(view).toContainText("2 deferred");
    await click("Undo");
    await expect(view).toContainText("1 reviewed");
    await view.getByLabel("Group repeats").check();
    await view.getByLabel("Review state").selectOption("Pending");
    await expect(view).toContainText("1 matching");
    const [file] = await Promise.all([
      p.waitForEvent("download"),
      click("Export counts"),
    ]);
    const data = JSON.parse(
      require("fs").readFileSync(await file.path(), "utf8"),
    );
    expect(Object.values(data).every(Number.isInteger)).toBe(true);
    expect(data.records).toBe(2);
    await open("Intercept Review");
    await expect(view).toContainText("Latest page");
    await view.getByLabel("Watch condition").selectOption("Slow");
    await view.getByLabel("Minimum ms").fill("99999999");
    await expect(view).toContainText("No matching records");
    await view.getByRole("button", { name: /Refresh snapshot/ }).click();
    console.log("Intercept Review passed");
  } finally {
    await b.close();
  }
})();
