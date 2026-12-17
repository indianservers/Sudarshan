const { expect } = require("@playwright/test");
module.exports = async (page) => {
  await page
    .locator("aside")
    .getByTitle("WebSocket Studio", { exact: true })
    .click();
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  await click("Connect");
  await expect(
    page.getByText("Connected", { exact: true }).first(),
  ).toBeVisible();
  await page.getByLabel("Message body").fill('{"event":"fixture-echo"}');
  page.once("dialog", (d) => d.accept());
  await click("Send message");
  await expect(page.getByText("Received", { exact: true })).toBeVisible();
  await expect(page.locator("article pre")).toContainText("fixture-echo");
  await click("Disconnect");
  await expect(
    page.getByRole("button", { name: "Reconnect", exact: true }),
  ).toBeVisible();
};
