const { chromium, expect } = require("@playwright/test");
(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const page = await browser.newPage({
      viewport: { width: 1360, height: 900 },
    });
    page.setDefaultTimeout(5000);
    page.on("dialog", (d) =>
      d.type() === "prompt" ? d.accept("Flagged") : d.accept(),
    );
    await page.goto("http://127.0.0.1:8765/#" + process.env.SUD_KEY);
    await page
      .locator("aside")
      .getByText("Traffic History", { exact: true })
      .click();
    const box = page.getByRole("checkbox", { name: /Pick record/ });
    await box.first().check();
    await box.nth(1).check();
    await page.getByLabel("Highlight picked rows").selectOption("Amber");
    await page.getByLabel("Highlights on this page").selectOption("Amber");
    await expect(box).toHaveCount(2);
    const click = (name) =>
      page.getByRole("button", { name, exact: true }).click();
    await click("Save view");
    await page.reload();
    await page.getByLabel("Named history filters").selectOption("Flagged");
    await expect(box).toHaveCount(2);
    await box.first().check();
    await box.nth(1).check();
    const pending = page.waitForEvent("download");
    await click("Picked JSON");
    const rows = JSON.parse(
      require("fs").readFileSync(await (await pending).path(), "utf8"),
    );
    expect(rows).toHaveLength(2);
    expect(rows[0].highlight).toBe("Amber");
    expect(rows[0]).not.toHaveProperty("body");
    expect(rows[0]).not.toHaveProperty("note");
    await click("Remove view");
    await expect(
      page.getByLabel("Named history filters").locator("option"),
    ).toHaveCount(1);
    console.log(
      "History views, highlights and selected metadata export passed",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
