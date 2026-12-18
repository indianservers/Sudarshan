const { expect } = require("@playwright/test");
module.exports = async function administrativeChecks(page, download) {
  const screen = page.getByLabel("Workbench screen").first();
  const button = (name) =>
    page.getByRole("button", { name, exact: true }).first();
  const field = (name) => page.getByLabel(name, { exact: true }).first();
  const go = async (n) => {
    await screen.selectOption(String(n));
    await expect(screen).toHaveValue(String(n));
  };
  await go(103);
  await field("Layout name").fill("Review window");
  await button("Save layout").click();
  await expect(page.getByText("Review window", { exact: true })).toBeVisible();
  await field("Workspace zoom").selectOption("110");
  const file = await download("Export preferences");
  expect(JSON.parse(file).scale).toBe(110);
  await field("Workspace zoom").selectOption("100");
  await field("Import preferences").setInputFiles({
    name: "invalid.json",
    mimeType: "application/json",
    buffer: Buffer.from("{"),
  });
  await expect(
    page.getByRole("alert").filter({ hasText: "valid preference file" }),
  ).toBeVisible();
  await field("Import preferences").setInputFiles({
    name: "settings.json",
    mimeType: "application/json",
    buffer: file,
  });
  await button("Apply preferences").click();
  await expect(field("Workspace zoom")).toHaveValue("110");
  await page.reload();
  await page
    .locator("aside")
    .getByTitle("Workspace preferences", { exact: true })
    .click();
  await expect(field("Workspace zoom")).toHaveValue("110");
  await expect(page.getByText("Review window", { exact: true })).toBeVisible();
  await field("Workspace zoom").selectOption("100");
  await field("Add favorite").selectOption("88");
  await field("Add favorite").selectOption("93");
  const favorite = page
    .locator(".bench .event")
    .filter({ hasText: "System diagnostics" });
  await favorite.getByRole("button", { name: "Move up" }).click();
  await field("Shortcut 1").selectOption("88");
  await field("On project open").selectOption("93");
  const prefs = JSON.parse(await download("Export preferences"));
  expect(prefs.favorites).toEqual([93, 88]);
  expect(prefs.keys[0]).toBe(88);
  expect(prefs.home).toBe(93);
  await favorite.getByRole("button", { name: "Remove" }).click();
  page.once("dialog", (d) => d.accept());
  await button("Reset preferences").click();
  await expect(field("On project open")).toHaveValue("");
  page.once("dialog", (d) => d.accept());
  await page
    .locator(".bench .event")
    .filter({ hasText: "Review window" })
    .getByRole("button", { name: "Restore" })
    .click();
  await expect(page.locator(".pref9")).toHaveCount(0);
  await page
    .locator("aside")
    .getByTitle("Workspace preferences", { exact: true })
    .click();
  page.once("dialog", (d) => d.accept());
  await page
    .locator(".bench .event")
    .filter({ hasText: "Review window" })
    .getByRole("button", { name: "Delete" })
    .click();
  await expect(page.getByText("Review window", { exact: true })).toHaveCount(0);
  console.log("Preferences, import, saved layout and reload passed");
  await go(88);
  await button("Add control").click();
  await field("Control ID").fill("QA-12");
  await field("Control title").fill("Quarterly record review");
  await field("Owner").fill("Quality team");
  await expect(button("Save control")).toBeDisabled();
  await expect(page.locator(".rp5")).toContainText(
    "Required before saving — edition",
  );
  await field("Edition").fill("2026");
  await button("Save control").click();
  await field("Search controls").fill("Quality team");
  await expect(page.locator(".rp5")).toContainText("Quarterly record review");
  await field("Search controls").fill("no match");
  await expect(page.locator(".rp5")).not.toContainText(
    "Quarterly record review",
  );
  await field("Search controls").clear();
  for (const state of ["Passed", "Failed", "Not assessed", "All controls"]) {
    await page.locator(".rpStats button").filter({ hasText: state }).click();
    await expect(field("Filter status")).toHaveValue(
      state === "All controls" ? "" : state,
    );
  }
  await button("QA-12 · Quarterly record review").click();
  await page
    .locator(".rp5")
    .getByRole("combobox", { name: "Status", exact: true })
    .selectOption("Passed");
  await expect(button("Save control")).toBeDisabled();
  await page.getByLabel(/Review notes \(required/).fill("Checked manually");
  await field("Exception rationale").fill("Temporary exception");
  await expect(button("Save control")).toBeDisabled();
  await field("Exception expiry").fill("2030-01-01");
  await button("Save control").click();
  await expect(page.locator(".rp5 tbody")).toContainText("Passed");
  await button("Add control").click();
  await button("Cancel").click();
  console.log("Compliance control create and search passed");
  await go(93);
  await page.locator(".rel5").getByRole("button", { name: "Refresh" }).click();
  const diagnostics = JSON.parse(await download("Export diagnostics"));
  expect(typeof diagnostics.archives).toBe("number");
  console.log("Diagnostics passed");
  await go(90);
  await button("Test notification").click();
  await field("Search notifications").fill("no-such-notification-000");
  await expect(page.getByText("No matching notifications.")).toBeVisible();
  await button("Clear notification filters").click();
  await field("Unread only").check();
  await expect(field("Unread only")).toBeChecked();
  await field("Unread only").uncheck();
  await button("Mark read").click();
  await expect(
    page
      .locator("article[aria-label^='Notification from']")
      .filter({ hasText: /Read$/ })
      .first(),
  ).toBeVisible();
  console.log("Notification filters and read state passed");
  await go(92);
  await button("Create encrypted backup").click();
  await button("Verify & preview").click();
  page.once("dialog", (dialog) => dialog.accept());
  await button("Restore to new database").click();
  await expect(page.getByText(/Recovery copy created/)).toBeVisible();
  await button("Create encrypted backup").click();
  await field("Keep newest").fill("1");
  page.once("dialog", (d) => d.accept());
  await button("Apply retention").click();
  await expect(page.locator(".rel5 pre")).toContainText(/"removed": 1/);
  console.log("Temporary backup, verification and separate recovery passed");
  for (const n of [
    59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77,
    78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96,
    97, 98, 99, 100, 103,
  ]) {
    await go(n);
    const name = await screen.locator("option:checked").textContent();
    const panel = page.locator(".bench").first();
    await expect(panel).toBeVisible();
    await expect
      .poll(
        () =>
          panel.evaluate((el) =>
            Array.from(el.children)
              .filter((child) => !child.classList.contains("benchbar"))
              .some(
                (child) =>
                  child.innerText.trim().length > 10 &&
                  !/^(Loading|Checking local service)/.test(
                    child.innerText.trim(),
                  ),
              ),
          ),
        { message: "Expected content for " + name },
      )
      .toBe(true);
    expect(
      await panel.evaluate((el) => el.scrollWidth - el.clientWidth),
      name,
    ).toBeLessThanOrEqual(2);
    console.log(n, name, "rendered");
  }
};
