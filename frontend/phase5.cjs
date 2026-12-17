const { chromium, expect } = require("@playwright/test");
(async () => {
  const browser = await chromium.launch({ channel: "chrome" }),
    page = await browser.newPage({ viewport: { width: 1500, height: 1030 } }),
    art = page.locator("article").first(),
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
    const password = require("crypto").randomBytes(20).toString("hex");
    for (const n of [
      75, 76, 72, 73, 74, 77, 78, 79, 80, 81, 84, 83, 82, 85, 86, 87, 89, 88,
      90, 91, 92, 93, 94, 95, 96, 97, 98, 99,
    ]) {
      await choose(n);
      await page.waitForTimeout(250);
      await page.locator(".toast").waitFor({ state: "hidden" });
      await page.screenshot({ path: "docs/phase5/" + n + ".png" });
      if (await art.evaluate((x) => x.scrollWidth > x.clientWidth + 2))
        console.log("Overflow", n);
      if (n === 75) {
        for (const [k, v] of Object.entries({
          org: "Northwind Lab",
          unit: "Engineering",
          workspace: "Applications",
          brand: "NW",
        }))
          await art.locator('[name="' + k + '"]').fill(v);
        await click("Link project");
        await expect(art).toContainText("already belongs");
      }
      if (n === 76) {
        for (const [k, v] of Object.entries({
          team: "Platform",
          login: "analyst",
          password,
        }))
          await art.locator('[name="' + k + '"]').fill(v);
        await art.locator("[name=role]").selectOption("Developer");
        await click("Create member");
        await expect(art).toContainText("analyst");
      }
      if (n === 78) {
        await art
          .getByLabel("Review note")
          .fill("Review with the application owner.");
        await click("Record action");
        await expect(art.locator(".eEvent")).toContainText("application owner");
      }
      if (n === 80) {
        await click("Save & preview");
        await art.getByText("Export report", { exact: true }).waitFor();
      }
      if (n === 81) {
        const file = page.waitForEvent("download");
        await click("Export report");
        expect((await file).suggestedFilename()).toMatch(/pdf$/i);
      }
      if (n === 84) await click("Register worker");
      if (n === 83) {
        await click("Preview schedule");
        await click("Approve schedule");
        await art.getByText("Cancel", { exact: true }).first().waitFor();
      }
      if (n === 82) await click("Cancel");
      if (n === 86) await click("Save gate");
      if (n === 89) {
        for (const [k, v] of Object.entries({
          "Control ID": "AC-2",
          Edition: "2026",
          "Control title": "Account management",
        }))
          await art.getByLabel(k, { exact: true }).fill(v);
        await click("Save control");
        await expect(art).toContainText("Account management");
      }
      if (n === 90) await click("Test notification");
      if (n === 95) {
        await art.getByRole("radio").first().check();
        await click("Submit answer");
      }
      await page.waitForTimeout(210);
    }
    const member = await browser.newPage();
    await member.goto("http://127.0.0.1:8765/");
    await member.locator("[name=login]").fill("analyst");
    await member.locator("[name=password]").fill(password);
    await member.getByText("Sign in", { exact: true }).click();
    await expect(member.locator("h1")).toHaveText("Enterprise Command Center");
    await member
      .getByText("Finding collaboration workspace", { exact: true })
      .click();
    await expect(member.locator(".eEvent")).toContainText("application owner");
    await member.getByText("Sign out").click();
    await expect(member.locator("[name=login]")).toBeVisible();
    expect(errors).toEqual([]);
    console.log("Phase 5 passed");
  } catch (e) {
    console.log((await art.innerText()).slice(0, 700));
    throw e;
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
