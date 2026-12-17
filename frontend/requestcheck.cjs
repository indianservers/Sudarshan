const { expect } = require("@playwright/test");
module.exports = async function (page) {
  const ui = page.locator(".rq");
  const button = (name) => ui.getByRole("button", { name, exact: true });
  const open = async (name) => {
    await page.locator("aside").getByTitle(name, { exact: true }).click();
    await expect(ui.locator("h1")).toHaveText(name);
  };
  await open("Request Studio");
  await ui.getByLabel("Request title").fill("QA catalog");
  await ui.getByLabel("Lab path").selectOption("/products");
  await ui.getByLabel("Request title").fill("QA catalog");
  await button("Save").click();
  await expect(ui.locator(".rq-side")).toContainText("QA catalog");
  await button("Send").click();
  await expect(ui.getByText(/Checks passed/)).toBeVisible();
  await button("Collections").click();
  await expect(ui.locator("section")).toContainText("QA catalog");
  await open("API Studio");
  await ui
    .locator("input[type=file]")
    .setInputFiles({
      name: "catalog.json",
      mimeType: "application/json",
      buffer: Buffer.from(
        JSON.stringify({
          openapi: "3.0.0",
          paths: { "/products": { get: {} }, "/unknown": { post: {} } },
        }),
      ),
    });
  await expect(button("POST /unknown")).toBeDisabled();
  await ui
    .locator(".rq-side > button")
    .filter({ hasText: "GET /products" })
    .first()
    .click();
  await button("Checks").click();
  await ui.getByLabel("Required response text").fill("Orbit");
  await ui.getByLabel(/Expected JSON fields/).fill('{"stock":"number"}');
  await button("Send").click();
  await expect(ui.getByText(/Checks passed/)).toBeVisible();
  await ui.getByLabel("Expected HTTP status").fill("404");
  await button("Send").click();
  await expect(ui.getByText(/Review checks/)).toBeVisible();
};
