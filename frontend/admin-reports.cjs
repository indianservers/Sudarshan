const { expect } = require("@playwright/test");
module.exports = async function reports(page, go, button, field, download) {
  await go(80);
  await button("New design").click();
  const title = field("Title");
  await title.fill("   ");
  await expect(button("Save & preview")).toBeDisabled();
  await title.fill("Quarterly export");
  await field("Report type").selectOption("Technical assessment");
  await page.locator(".rpGrid textarea").first().fill("Synthetic summary");
  await button("Move down Executive summary").click();
  await expect(button("Move up Scope and methodology")).toBeDisabled();
  await page
    .getByRole("checkbox", { name: "Conclusion", exact: true })
    .uncheck();
  await button("Clear selection").click();
  await page.route(
    "**/reports5/preview",
    (route) =>
      route.fulfill({ status: 503, json: { detail: "Fixture unavailable" } }),
    { times: 1 },
  );
  await button("Save & preview").click();
  await expect(button("Retry preview")).toBeVisible();
  await expect(button("Export report")).toBeDisabled();
  await button("Retry preview").click();
  const paper = page.locator(".rpPaper");
  await expect(paper.locator("h2")).toHaveText("Quarterly export");
  await expect(paper.locator("h3").first()).toHaveText("Scope and methodology");
  await expect(paper.locator("h3")).toHaveCount(6);
  await expect(paper).toContainText("Synthetic summary");
  for (const format of [
    "json",
    "pdf",
    "docx",
    "xlsx",
    "csv",
    "html",
    "sarif",
  ]) {
    await field("Export format").selectOption(format);
    const bytes = await download("Export report");
    expect(bytes.length).toBeGreaterThan(30);
    if (format === "json") {
      const report = JSON.parse(bytes);
      expect(report.sections.map((s) => s.name)).toEqual(
        await paper.locator("h3").allTextContents(),
      );
      expect(report.title).toBe("Quarterly export");
    } else if (format === "sarif")
      expect(JSON.parse(bytes).version).toBe("2.1.0");
    else if (format === "pdf")
      expect(bytes.subarray(0, 4).toString()).toBe("%PDF");
    else if (["docx", "xlsx"].includes(format))
      expect(bytes.subarray(0, 2).toString()).toBe("PK");
    else expect(bytes.toString()).toContain("Quarterly export");
  }
  await button("Edit design").click();
  await expect(title).toHaveValue("Quarterly export");
  await field("Footer").fill("Internal review");
  await page.getByRole("checkbox", { name: "Findings", exact: true }).uncheck();
  await button("Save & preview").click();
  await expect(paper).toContainText("Internal review");
  await field("Export format").selectOption("sarif");
  await expect(button("Export report")).toBeDisabled();
  await expect(page.locator(".rp5 [role=status]")).toContainText(
    "Include the Findings section",
  );
  await field("Export format").selectOption("json");
  await expect(button("Export report")).toBeEnabled();
  await button("Edit design").click();
  await expect(field("Saved reports").locator("option:checked")).toContainText(
    "v2",
  );
  await button("New design").click();
  await expect(title).toHaveValue("Security assessment");
  const selected = page.locator(".rpGrid .rpBar input[type=checkbox]:checked");
  await expect(selected).toHaveCount(7);
  // Stable labels keep keyboard selection independent of section reordering.
  const sectionNames = await page
    .locator(".rpGrid .rpBar .rpTick")
    .allTextContents();
  for (const [index, name] of sectionNames.entries()) {
    const section = page.getByRole("checkbox", {
      name: name.trim(),
      exact: true,
    });
    await section.press("Space");
    await expect(section).not.toBeChecked();
    await expect(selected).toHaveCount(sectionNames.length - index - 1);
  }
  await expect(button("Save & preview")).toBeDisabled();
  await field("Saved reports").selectOption({ index: 1 });
  await expect(field("Footer")).toHaveValue("Internal review");
  console.log(
    "Report editing, section order, preview, seven export formats and version history passed",
  );
};
