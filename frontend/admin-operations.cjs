const { expect } = require("@playwright/test");
module.exports = async (page, go, b, f, download) => {
  const click = (name) => b(name).click(),
    confirm = () => page.once("dialog", (d) => d.accept());
  const ops = page.locator(".ops5");
  await go(82);
  const search = page.getByPlaceholder("Filter reviews");
  await search.fill("missing");
  await expect(ops).toContainText("No matching reviews");
  await search.clear();
  await click("Resume");
  await click("Pause");
  await click("Cancel");
  await expect(ops).toContainText("Cancelled");
  await go(83);
  await expect(b("Preview schedule")).toBeDisabled();
  await go(84);
  await click("Register worker");
  await expect(ops).toContainText("Local worker · Online");
  await go(85);
  await click("Drain");
  await expect(b("Resume worker")).toBeVisible();
  await click("Resume worker");
  await expect(b("Drain")).toBeVisible();
  await go(83);
  await f("Record limit").fill("0");
  await click("Preview schedule");
  expect(
    await f("Record limit").evaluate((input) => input.validationMessage),
  ).toBeTruthy();
  await expect(ops.locator("input:invalid")).toHaveCount(1);
  await go(85);
  await click("Revoke");
  await expect(b("Register worker")).toBeVisible();
  console.log("Worker transitions and invalid schedule passed");
  for (const [n, kind] of [
    [91, "license"],
    [94, "update"],
  ]) {
    await go(n);
    await page
      .locator(".rel5")
      .getByRole("button", { name: "Refresh" })
      .click();
    const upload = (data) =>
      f("Signed JSON").setInputFiles({
        name: "sample.json",
        mimeType: "application/json",
        buffer: Buffer.from(data),
      });
    if (n === 94)
      await page.locator("input[name=package]").setInputFiles({
        name: "fixture.txt",
        mimeType: "text/plain",
        buffer: Buffer.from("fixture"),
      });
    await upload("{");
    await click("Verify " + kind);
    await expect(page.locator(".rel5 [role=alert]")).toContainText(
      "Check the signed JSON",
    );
    await upload(process.env["FIXTURE_" + kind]);
    await click("Verify " + kind);
    await expect(page.locator(".rel5 pre")).toContainText(
      kind === "license" ? "Academic" : "1.1.0",
    );
    console.log(kind, "malformed and signed samples passed");
  }
  await page.evaluate(
    (id) => localStorage.setItem("review9:test:" + id, "[{}]"),
    process.env.FIXTURE_PROJECT,
  );
  await go(100);
  await expect(page.locator(".org9 [role=alert]")).toContainText("unchanged");
  await page.evaluate(
    (id) =>
      localStorage.setItem(
        "review9:test:" + id,
        JSON.stringify([
          {
            id: "demo",
            host: "example.invalid",
            method: "GET",
            status: 200,
            t: 100,
            path: "/sample",
            priority: "Normal",
            collection: "Inbox",
            owner: "",
            due: "",
            tags: [],
            archived: false,
            journal: [],
          },
        ]),
      ),
    process.env.FIXTURE_PROJECT,
  );
  await click("Retry loading cards");
  await f("Review owner").fill("Quality");
  await f("Priority").selectOption("High");
  await f("Review tags").fill("sample, sample");
  await f("Due date (UTC)").fill("2020-01-01");
  await f("Journal entry").fill("Reviewed on Friday");
  await click("Save review card");
  await expect(page.locator(".o9row")).toContainText("Overdue");
  await f("Organizer state").selectOption("Overdue");
  await f("Organizer tag").selectOption("sample");
  await f("Organizer collection").selectOption("Inbox");
  await f("Search review cards").fill("missing");
  await expect(b("Export review counts")).toBeDisabled();
  await f("Search review cards").fill("Friday");
  const counts = JSON.parse(await download("Export review counts"));
  expect(counts.overdue).toBe(1);
  await click("Archive card");
  await f("Organizer state").selectOption("Archived");
  await click("Reopen card");
  await click("Show all");
  await expect(page.locator(".org9")).toContainText("Reviewed on Friday");
  confirm();
  await click("Remove card");
  await expect(b("Export review counts")).toBeDisabled();
  console.log(
    "Organizer save, filter, export, archive, reopen, removal passed",
  );
  await click("Traffic History");
  await expect(page.locator(".org9")).toHaveCount(0);
  await page
    .locator("aside")
    .getByTitle("Workspace preferences", { exact: true })
    .click();
  await click("Editor settings");
  await expect(page.locator(".pref9")).toHaveCount(0);
  await page
    .locator("aside")
    .getByTitle("Workspace preferences", { exact: true })
    .click();
};
