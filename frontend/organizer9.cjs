const { chromium, expect } = require("@playwright/test");
(async () => {
  const b = await chromium.launch({ channel: "chrome" });
  try {
    const p = await b.newPage({ viewport: { width: 1460, height: 960 } });
    p.setDefaultTimeout(7000);
    p.on("dialog", (d) => d.accept());
    await p.goto("http://127.0.0.1:8765/#" + process.env.SUD_KEY);
    await p
      .locator("aside")
      .getByText("Traffic History", { exact: true })
      .click();
    const click = (name) =>
      p.getByRole("button", { name, exact: true }).click();
    const picked = p.getByRole("checkbox", { name: /Pick record/ });
    await picked.first().check();
    await picked.nth(1).check();
    await click("Send to Organizer");
    const a = p.locator(".org9");
    await expect(a.locator(".o9row")).toHaveCount(2);
    await a.getByLabel("Collection", { exact: true }).fill("Review set");
    await a.getByLabel("Priority", { exact: true }).selectOption("Urgent");
    await a.getByLabel("Review owner").fill("Reviewer A");
    await a.getByLabel("Due date (UTC)").fill("2020-01-01");
    await a.getByLabel("Review tags").fill("demo, status");
    await a.getByLabel("Journal entry").fill("Confirm expected behavior");
    await click("Save review card");
    await p.reload();
    await a.getByLabel("Organizer tag").selectOption("demo");
    await a.getByLabel("Organizer state").selectOption("Overdue");
    await a.getByLabel("Organizer collection").selectOption("Review set");
    await expect(a.locator(".o9row")).toHaveCount(1);
    await expect(a).toContainText("Confirm expected behavior");
    const saving = p.waitForEvent("download");
    await click("Export review counts");
    const report = require("fs").readFileSync(
      await (await saving).path(),
      "utf8",
    );
    expect(report).not.toContain("Reviewer A");
    expect(JSON.parse(report).priorities.Urgent).toBe(1);
    await click("Archive card");
    await a.getByLabel("Organizer state").selectOption("Archived");
    await click("Reopen card");
    await click("Show all");
    await expect(a.locator(".o9row")).toHaveCount(2);
    console.log("Review Organizer passed");
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
