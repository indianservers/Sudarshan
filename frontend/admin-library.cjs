const { expect } = require("@playwright/test");
module.exports = async (page, go, b, f, download) => {
  const click = (name) => b(name).click(),
    confirm = () => page.once("dialog", (d) => d.accept());
  await go(59);
  for (const [k, v] of Object.entries({
    collection: "Operations",
    title: "Retention guide",
    source: "Internal handbook",
    license: "Internal",
    verified: "2026-01-01",
    text: "Quarterly records retention requires a named owner and an annual review. Save approved copies in the archive.",
  }))
    await f("Document " + k).fill(v);
  await f("Approve for local retrieval").check();
  await click("Index document");
  await expect(page.locator("pre.daAnswer")).toContainText("annual review");
  await click("Reindex");
  await expect(page.getByText("Index rebuilt", { exact: true })).toBeVisible();
  await click("Library");
  await page.getByPlaceholder("Find approved guidance").fill("retention");
  await click("Search knowledge");
  await expect(page.getByText(/1 matches/)).toBeVisible();
  await click("Clear");
  await f("Document title").fill("Retention guide");
  await f("Document collection").fill("Operations");
  await f("Document source").fill("Internal handbook");
  await f("Document verified").fill("2026-01-02");
  await page
    .locator(".daSide input[type=file]")
    .setInputFiles({
      name: "review.txt",
      mimeType: "text/plain",
      buffer: Buffer.from(
        "Revised guidance for retention. Archive the approved quarterly records after review.",
      ),
    });
  await expect(f("Document text")).toHaveValue(/Revised guidance/);
  await click("Index document");
  await expect(f("Document version")).toContainText("Retention guide · v2");
  await f("Document version").selectOption({ label: "Retention guide · v1" });
  await expect(page.locator("pre.daAnswer")).toContainText("annual review");
  await click("Library");
  await b("Retention guide · v1").click();
  await expect(f("Document version")).toContainText("Retention guide");
  confirm();
  await click("Delete version");
  await expect(b("Index document")).toBeVisible();
  confirm();
  await click("Delete library & indexes");
  await expect(b("Delete library & indexes")).toHaveCount(0);
  console.log("Knowledge lifecycle passed");
  for (const [n, vendor] of [
    [61, "Ollama"],
    [62, "OpenAI"],
  ]) {
    await go(n);
    await f("Model ID").fill("qa-local");
    if (n === 62) {
      for (const k of ["Input", "Output"]) await f(k).fill("1");
      await f("Price date").fill(new Date().toISOString().slice(0, 10));
    }
    await click("Save " + vendor + " configuration");
    await click("Edit");
    await expect(f("Model ID")).toHaveValue("qa-local");
    confirm();
    await click("Remove");
    await expect(b("Edit")).toHaveCount(0);
    await click("Review governance");
    await expect(f("Project AI")).toBeVisible();
  }
  await go(63);
  const data = page.waitForResponse(
    (r) => r.url().includes("providers4") && r.ok(),
  );
  await click("Refresh");
  await data;
  await click("Governance");
  for (const key of ["Project AI", "System AI", "Cloud sharing"]) {
    const box = f(key),
      initial = await box.isChecked();
    for (const state of [!initial, initial]) {
      if (key === "System AI" || (key === "Cloud sharing" && state)) confirm();
      await box.click();
      await expect(box).toBeChecked({ checked: state });
      await expect(box).toBeEnabled();
    }
  }
  console.log("Provider settings and governance passed");
  await go(66);
  await f("Search extensions").fill("Review balance");
  await f("Category").selectOption("Project management");
  await expect(b("Install")).toHaveCount(1);
  confirm();
  await click("Install");
  await go(67);
  await expect(page.locator(".exgrid")).toContainText("Review balance");
  if (await b("Enable").count()) await click("Enable");
  await click("Disable");
  await click("Enable");
  await expect(b("Run")).toBeEnabled();
  await go(68);
  await expect(page.locator(".exgrid code").first()).toHaveText(
    /^[0-9a-f]{64}$/,
  );
  await click("Run");
  await expect(page.locator(".ex4 pre")).toBeVisible();
  confirm();
  await click("Uninstall");
  await expect(page.locator(".exgrid h2")).toHaveCount(0);
  console.log("Extension lifecycle passed");
  await go(71);
  await f("Reviewer notes").fill("Quarterly review completed");
  await click("Generate draft");
  expect((await download("Export text")).toString()).toContain(
    "Quarterly review completed",
  );
  await f("Reviewer notes").fill("");
  await click("Revise notes");
  await expect(f("Reviewer notes")).toHaveValue(/Quarterly review completed/);
  confirm();
  await click("Delete draft");
  await expect(b("Delete draft")).toHaveCount(0);
  await go(64);
  await click("Open project audit log");
  await expect(page.locator(".bench")).toHaveCount(0);
  await page
    .locator("aside")
    .getByTitle("Workspace preferences", { exact: true })
    .click();
};
