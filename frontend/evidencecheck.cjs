const { expect } = require("@playwright/test");
module.exports = async (page) => {
  await page
    .locator("aside")
    .getByTitle("Evidence Studio", { exact: true })
    .click();
  const panel = page.locator(".ev");
  const title = "Synthetic response " + Date.now();
  const button = (name) => panel.getByRole("button", { name, exact: true });
  await panel.getByLabel("Title", { exact: true }).fill(title);
  await panel
    .getByLabel("Observation", { exact: true })
    .fill("Verified fixture status");
  await button("Save evidence").click();
  const asset = panel.locator(".evrecord").filter({ hasText: title });
  await expect(asset).toBeVisible();
  await expect(
    panel.getByRole("heading", { name: "Edit evidence" }),
  ).toBeVisible();
  await asset.dragTo(button("Review"));
  await expect(panel.getByLabel("Folder", { exact: true })).toHaveValue(
    "Review",
  );
  await button("Review").click();
  await expect(asset).toBeVisible();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    button("Export index").click(),
  ]);
  const raw = require("node:fs").readFileSync(await download.path(), "utf8");
  expect(raw).not.toContain(title);
  expect(raw).not.toContain("Verified fixture status");
  expect(JSON.parse(raw).length).toBeGreaterThan(0);
  await button("Finding Details").click();
  await panel.getByLabel("Title", { exact: true }).fill("Review " + title);
  await panel.getByLabel(title, { exact: true }).check();
  await button("Save finding").click();
  await expect(
    panel.getByRole("heading", { name: "Edit finding" }),
  ).toBeVisible();
  await page.reload();
  await panel.locator(".evrecord").filter({ hasText: title }).click();
  await expect(panel.getByLabel(title, { exact: true })).toBeChecked();
};
