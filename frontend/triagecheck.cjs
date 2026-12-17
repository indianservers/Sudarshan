const { expect } = require("@playwright/test");
module.exports = async (page) => {
  const root = page.locator(".triage");
  await root.locator(".tri-grid tbody tr button").first().click();
  const dialog = root.getByRole("dialog");
  await dialog.getByLabel("Reviewer", { exact: true }).fill("Lab reviewer");
  await dialog.getByLabel("Status", { exact: true }).selectOption("Confirmed");
  await dialog
    .getByLabel("Decision reason")
    .fill("Reviewed synthetic fixture against expected configuration.");
  await dialog.getByRole("button", { name: "Save review" }).click();
  await expect(dialog.locator(".bar b").first()).toHaveText("Confirmed");
  await dialog.getByRole("button", { name: "Request retest" }).click();
  await expect(dialog.locator(".bar b").first()).toHaveText("Retest Required");
  await dialog.getByRole("button", { name: "Close", exact: true }).click();
  await expect(root.locator(".tri-grid tbody")).toContainText("Lab reviewer");
};
