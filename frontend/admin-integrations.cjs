const { expect } = require("@playwright/test");
module.exports = async function integrations(
  page,
  go,
  button,
  field,
  download,
) {
  const screen = field("Workbench screen");
  await go(65);
  const suggest = button("Suggest from keywords");
  await expect(suggest).toBeDisabled();
  await field("Workflow description").fill("compare records");
  await suggest.click();
  await expect(page.locator(".excanvas")).toContainText("Compare last two");
  await button("− Compare last two").click();
  await button("− Recent requests").click();
  await expect(button("Approve and run")).toBeDisabled();
  await field("Workflow description").fill("review totals");
  await suggest.click();
  const run = button("Approve and run");
  page.once("dialog", (d) => d.dismiss());
  await run.click();
  await expect(page.locator(".ex4 details")).toHaveCount(0);
  page.once("dialog", (d) => d.accept());
  await run.click();
  await page.locator(".ex4 details summary").first().click();
  await expect(page.locator(".ex4 details").first()).toContainText(
    "Status distribution",
  );
  await expect(page.locator(".ex4 details pre").first()).not.toBeEmpty();
  await go(69);
  await expect(button("Issue token")).toBeDisabled();
  await field("Client name").fill("Training client");
  await field("Counts of scoped records").uncheck();
  await expect(button("Issue token")).toBeDisabled();
  await field("Status distribution").check();
  await expect(button("Issue token")).toBeEnabled();
  await field("Client name").fill(" ");
  await expect(button("Issue token")).toBeDisabled();
  await go(70);
  await field("Destination").selectOption("GitLab");
  await field("Source location").fill("sample/project/file.ts:12");
  await expect(page.locator(".ex4")).toContainText("Local drafts only");
  const draft = button("Save reviewed draft");
  await expect(draft).toBeEnabled();
  await field("Source location").fill("bad location");
  await expect(draft).toBeDisabled();
  await field("Source location").fill("sample/project/file.ts:12");
  page.once("dialog", (d) => d.accept());
  await draft.click();
  const task = JSON.parse(
    await download("Export GitLab · sample/project/file.ts:12"),
  );
  expect(task.location).toBe("sample/project/file.ts:12");
  expect(task.system).toBe("GitLab");
  await go(87);
  const spec = JSON.parse(await download("Download OpenAPI"));
  expect(spec.paths["/api/v1/projects"].get).toBeDefined();
  expect(spec.components.securitySchemes.bearer.scheme).toBe("bearer");
  await field("Name").fill("Fixture");
  for (const v of ["0", "91", "1", "90"]) {
    await field("Days").fill(v);
    expect(await field("Days").evaluate((el) => el.validity.valid)).toBe(
      ["1", "90"].includes(v),
    );
  }
  await go(86);
  const coverage = field("Minimum coverage (%)");
  for (const v of ["101", "-1", "50.5", ""]) {
    await coverage.fill(v);
    await expect(button("Save gate")).toBeDisabled();
  }
  await coverage.fill("85");
  const save = page.waitForResponse(
    (r) =>
      r.url().endsWith("/reports5/gate") && r.request().method() === "POST",
  );
  await button("Save gate").click();
  expect((await save).ok()).toBe(true);
  await expect(button("Save gate")).toBeEnabled();
  await button("Re-evaluate").click();
  await go(88);
  await button("Add control").click();
  await expect(screen).toHaveValue("89");
  await field("Framework").selectOption("NIST");
  await field("Control ID").fill("EX-2");
  await field("Control title").fill("Review exports");
  await field("Edition").fill("2026");
  await field("Mandatory for release").uncheck();
  await button("Save control").click();
  await expect(screen).toHaveValue("88");
  await button("EX-2 · Review exports").click();
  await expect(field("Framework")).toHaveValue("NIST");
  await expect(field("Mandatory for release")).not.toBeChecked();
  await button("Cancel").click();
  await go(86);
  await expect(coverage).toHaveValue("85");
  console.log(
    "Workflow, gateway permissions, local draft, API schema, release gate and control persistence passed",
  );
};
