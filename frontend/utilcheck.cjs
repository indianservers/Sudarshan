const { expect } = require("@playwright/test");
module.exports = async function (page) {
  const open = async (name) =>
    page.locator("aside").getByTitle(name, { exact: true }).click();
  const u = page.locator(".utility");
  const click = async (name) =>
    u.getByRole("button", { name, exact: true }).click();
  await open("Decoder Studio");
  await u.locator("textarea").first().fill("Atlas");
  await click("Transform");
  await expect(u.locator("textarea[readonly]")).toHaveValue("QXRsYXM=");
  await click("Compare");
  await expect(u.locator(".utDiff")).toContainText("QXRsYXM=");
  await expect(u.locator(".utDiff mark")).toHaveCount(2);
  await u.locator("textarea").last().fill("Atlas");
  await expect(u).toContainText("100% similarity");
  await open("Token Analyzer");
  await u.locator("textarea").fill("AB\nAB");
  await click("Analyze");
  await expect(
    u.locator(".utMetric").filter({ hasText: "Entropy" }).locator("strong"),
  ).toHaveText("1.000");
  await click("Clear data");
  await expect(u.locator("textarea")).toHaveValue("");
  await open("Security Toolbox");
  await click("UUID");
  await click("Run");
  await expect(u.locator("textarea[readonly]")).toHaveValue(/^[\da-f-]{36}$/);
};
