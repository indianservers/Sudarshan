const { chromium, expect } = require("@playwright/test");
const fs = require("node:fs/promises");
(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 940 },
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("response", (r) => {
      if (r.status() >= 400 && new URL(r.url()).pathname.startsWith("/api/"))
        errors.push(r.status() + " " + new URL(r.url()).pathname);
    });
    page.setDefaultTimeout(6500);
    const button = (name) =>
      page.getByRole("button", { name, exact: true }).first();
    async function open(n) {
      await page
        .locator("aside")
        .getByTitle("Security Intelligence", { exact: true })
        .click();
      await page.getByLabel("Workbench screen").first().selectOption(String(n));
    }
    async function download(name) {
      const result = page.waitForEvent("download");
      await button(name).click();
      return fs.readFile(await (await result).path());
    }
    try {
      await page.goto(process.env.REVIEW_URL + "/#" + process.env.SUD_KEY);
      await page.waitForSelector(".stats");
      await open(48);
      const row = page
        .locator(".tri-grid tbody tr")
        .filter({ hasText: "Quarterly review" });
      await row.click();
      const dialog = page.getByRole("dialog");
      await dialog.getByLabel("Reviewer", { exact: true }).fill("QA owner");
      await dialog.getByLabel("Due date").fill("2024-01-02");
      await dialog.getByRole("button", { name: "Request retest" }).click();
      await expect(dialog.locator(".bar b").first()).toHaveText(
        "Retest Required",
      );
      await page.reload();
      await open(48);
      await page.getByRole("button", { name: /^Overdue/ }).click();
      await expect(row).toContainText("QA owner");
      await expect(row.locator("time")).toHaveText("2024-01-02");
      await expect(row).toContainText("Overdue");
      const csv = (await download("Export summary CSV")).toString();
      expect(csv).toContain("Overdue,1,0,1,1");
      console.log("Review and deadline persistence passed");
      await open(80);
      await page.getByLabel("Website URL", { exact: true }).waitFor();
      await page.route("**/reports5/preview", (route) => route.abort(), {
        times: 1,
      });
      await page.getByLabel("Workbench screen").first().selectOption("81");
      await button("Retry preview").click();
      await expect(page.locator(".rpPaper")).toBeVisible();
      await page.route(
        "**/reports5/export/pdf",
        (route) => route.fulfill({ status: 200, body: "" }),
        { times: 1 },
      );
      await button("Export report").click();
      await expect(page.locator(".rp5 [role=status]")).toContainText(
        "Export failed",
      );
      for (const fmt of [
        "json",
        "pdf",
        "csv",
        "docx",
        "xlsx",
        "html",
        "sarif",
      ]) {
        await page.getByLabel("Export format").selectOption(fmt);
        const data = await download("Export report");
        await expect(page.locator(".rp5 [role=status]")).toContainText(
          "assessment." + fmt,
        );
        expect(data.length).toBeGreaterThan(20);
        if (fmt === "json" || fmt === "sarif") JSON.parse(data.toString());
        if (fmt === "pdf") expect(data.subarray(0, 4).toString()).toBe("%PDF");
        if (["docx", "xlsx"].includes(fmt))
          expect(data.subarray(0, 2).toString()).toBe("PK");
        console.log(fmt, "passed");
      }
      await require("./admin-check.cjs")(page, download);
      expect(errors).toEqual([]);
    } catch (e) {
      console.error(
        errors,
        await page
          .locator("article")
          .first()
          .innerText({ timeout: 1000 })
          .then((t) => t.slice(0, 380))
          .catch(() => ""),
      );
      throw e;
    }
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e.message.slice(0, 500));
  process.exitCode = 1;
});
