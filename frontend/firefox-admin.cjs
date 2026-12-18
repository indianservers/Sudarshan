const { firefox, expect } = require("@playwright/test");
const fs = require("node:fs/promises");
(async () => {
  const url = process.env.REVIEW_URL;
  if (
    !/^http:\/\/127\.0\.0\.1:\d+$/.test(url) ||
    process.env.SUDARSHANA_MODE !== "test"
  )
    throw Error("Temporary test server required");
  const browser = await firefox.launch();
  const page = await browser.newPage({
    viewport: { width: 1440, height: 940 },
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.setDefaultTimeout(4800);
  const panel = page.locator(".bench").first();
  const screen = page.getByLabel("Workbench screen").first();
  const go = async (n) => {
    await screen.selectOption(String(n));
    await expect(screen).toHaveValue(String(n));
  };
  const button = (name) =>
    panel.getByRole("button", { name, exact: true }).first();
  const field = (name) => panel.getByLabel(name, { exact: true }).first();
  const download = async (name) => {
    const pending = page.waitForEvent("download");
    await button(name).click();
    return fs.readFile(await (await pending).path());
  };
  try {
    await page.goto(url + "/#" + process.env.SUD_KEY);
    await page.locator(".stats").waitFor();
    await page
      .locator("aside")
      .getByTitle("Workspace preferences", { exact: true })
      .click();
    const suites = (
      process.env.ADMIN_CASES ||
      "base,enterprise,library,operations,training,integrations,reports"
    ).split(",");
    for (const suite of suites) {
      console.log("Testing", suite);
      if (suite === "base") await require("./admin-check.cjs")(page, download);
      else
        await require("./admin-" + suite + ".cjs")(
          page,
          go,
          button,
          field,
          download,
        );
      console.log("Passed", suite);
    }
    expect(errors).toEqual([]);
  } catch (e) {
    console.error(
      errors,
      (await panel.innerText({ timeout: 1000 }).catch(() => "")).slice(-490),
    );
    throw e;
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e.message.slice(0, 680));
  process.exitCode = 1;
});
