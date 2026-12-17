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
    async function file(label) {
      const download = page.waitForEvent("download");
      await click(label);
      return require("fs").readFileSync(await (await download).path());
    }
    await choose(45);
    const checks = art.locator(".tri-grid tbody input[type=checkbox]");
    await checks.nth(0).check();
    await checks.nth(1).check();
    await art.locator("summary").filter({ hasText: "Bulk review" }).click();
    await art.getByLabel("Assign reviewer").fill("QA analyst");
    await art.getByLabel("Batch reason").fill("Archive verification");
    await click("Apply review");
    await expect(art).toContainText("Updated 2 findings");
    await art
      .locator("summary")
      .filter({ hasText: "Finding activity" })
      .click();
    expect((await file("Export activity")).length).toBeGreaterThan(40);
    console.log("Triage passed");
    await page.keyboard.press("Control+k");
    await page
      .getByPlaceholder("Find a screen or search traffic")
      .fill("QA analyst");
    await page.getByRole("button", { name: "Search project records" }).click();
    const dialog = page.getByRole("dialog", { name: "Project search" });
    const submit = () =>
      dialog.getByRole("button", { name: "Search", exact: true }).click();
    await submit();
    await expect(dialog.locator(".s8hits button")).toHaveCount(2, {
      timeout: 15000,
    });
    await dialog.getByLabel("Search source").selectOption("Findings");
    await dialog.getByLabel("Regular expression").check();
    await dialog.getByPlaceholder("Search project records").fill("[");
    await submit();
    await expect(dialog.getByRole("status")).toContainText("Invalid pattern");
    await dialog.getByPlaceholder("Search project records").fill("QA analyst");
    await dialog.getByLabel("Exclude matches").check();
    await submit();
    await expect(dialog.locator(".s8hits button").first()).toBeVisible();
    await dialog.getByLabel("Exclude matches").uncheck();
    await dialog
      .getByPlaceholder("Search project records")
      .fill("qa\\s+analyst");
    await dialog.getByLabel("Watch for new matches").check();
    await submit();
    await expect(dialog.getByRole("status")).toContainText("Watching");
    await expect(dialog.locator(".s8hits button")).toHaveCount(2);
    const second = await browser.newPage();
    second.on("dialog", (d) => d.accept());
    await second.goto("http://127.0.0.1:8765/#" + process.env.SUD_KEY);
    await second
      .locator("aside")
      .getByTitle("Vulnerability Center", { exact: true })
      .click();
    await second.locator(".tri-grid tbody input[type=checkbox]").nth(3).check();
    await second.locator("summary").filter({ hasText: "Bulk review" }).click();
    await second.getByLabel("Assign reviewer").fill("QA analyst");
    await second.getByLabel("Batch reason").fill("Live refresh verification");
    await second
      .getByRole("button", { name: "Apply review", exact: true })
      .click();
    await expect(dialog.locator(".s8hits button")).toHaveCount(3, {
      timeout: 18000,
    });
    await expect(dialog.getByRole("status")).toContainText("1 new");
    await second.close();
    await dialog.getByRole("button", { name: "Stop" }).click();
    await dialog.locator(".s8hits button").first().click();
    await expect(art.getByLabel("Reviewer", { exact: true })).toHaveValue(
      "QA analyst",
    );
    console.log("Project search passed");
    await choose(18);
    await art.getByPlaceholder("Paste or import text").fill("Atlas");
    await click("+ Add step");
    await click("+ Add step");
    await art.getByLabel("Toggle step 2").click();
    await click("Transform");
    await expect(art).toContainText("Skipped");
    const recipe = await file("Export recipe");
    expect(recipe.toString()).not.toContain("Atlas");
    await art.getByLabel("Import recipe").setInputFiles({
      name: "test.json",
      mimeType: "application/json",
      buffer: recipe,
    });
    console.log("Recipes passed");
    await open("WebSocket Inspector");
    await art.getByLabel("Frame direction").selectOption("Sent");
    await art.getByLabel("Find in payloads").fill("stock.update");
    await click("Next match");
    await expect(art.getByRole("status").first()).toContainText("2 of");
    expect((await file("Export transcript")).length).toBeGreaterThan(100);
    expect(errors).toEqual([]);
    console.log("WebSocket review passed");
  } catch (e) {
    console.log((await art.first().innerText()).slice(0, 460));
    throw e;
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
