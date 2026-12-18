const { expect } = require("@playwright/test");
const fs = require("node:fs/promises");

module.exports = async function trainingChecks(page, go, button, field) {
  const screen = field("Workbench screen");
  const ops = page.locator(".ops5");
  await go(95);
  const submit = button("Submit answer");
  await expect(submit).toBeDisabled();
  await field("Invalid TLS").check();
  await submit.click();
  await expect(ops.getByRole("status")).toHaveText(
    "Review the note and try again.",
  );
  await field("Resource not found").check();
  await expect(field("Invalid TLS")).not.toBeChecked();
  await expect(ops.getByRole("status")).toBeEmpty();
  await submit.click();
  await expect(ops.getByRole("status")).toHaveText(
    "Correct. Lesson completed.",
  );
  await expect(ops.getByRole("progressbar")).toHaveJSProperty("max", 12);
  await expect(
    ops.getByRole("button", { name: "✓ · HTTP fundamentals", exact: true }),
  ).toBeVisible();
  await ops.getByRole("button", { name: /Cookies and sessions$/ }).click();
  await expect(submit).toBeDisabled();
  const lab = ops.locator(".course details");
  await lab.locator("summary").click();
  for (const name of ["Secure", "HttpOnly", "SameSite=Lax"])
    await lab.getByRole("checkbox", { name, exact: true }).check();
  await expect(lab.getByRole("status")).toContainText("Exercise complete.");
  await expect(lab.locator("code")).toHaveText(
    "Set-Cookie: lesson=example; Path=/; Secure; HttpOnly; SameSite=Lax",
  );
  const flag = lab.getByRole("checkbox", { name: "HttpOnly", exact: true });
  await flag.focus();
  await page.keyboard.press("Space");
  await expect(flag).not.toBeChecked();
  await expect(lab.getByRole("status")).toHaveText("Still required · HttpOnly");
  await expect(lab.locator("code")).not.toContainText("HttpOnly");
  await button("Reset exercise").click();
  await expect(lab.locator("input:checked")).toHaveCount(0);
  await expect(lab.getByRole("status")).toContainText("Still required");
  const lessons = ops.locator(".course > div > button");
  await expect(lessons).toHaveCount(12);
  for (const lesson of await lessons.all()) {
    const title = (await lesson.innerText()).split(" · ").slice(1).join(" · ");
    await lesson.click();
    await expect(ops.locator(".course article h2")).toHaveText(title);
    await expect(submit).toBeDisabled();
    await expect(ops.locator("input[type=radio]:checked")).toHaveCount(0);
    await expect(ops.locator(".course article > p[role=status]")).toBeEmpty();
  }
  await go(96);
  await expect(
    ops.getByRole("heading", { name: "Project learners" }),
  ).toBeVisible();
  await expect(ops.getByRole("progressbar").first()).toBeVisible();
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    button("Export progress").click(),
  ]);
  try {
    expect(file.suggestedFilename()).toBe("learning.json");
    const rows = JSON.parse(await fs.readFile(await file.path(), "utf8"));
    const learners = ops.locator("article");
    await expect(learners).toHaveCount(rows.length);
    for (const [i, row] of rows.entries()) {
      expect(row.completed).toBeLessThanOrEqual(Math.min(12, row.attempts));
      expect(row.completed).toBeGreaterThanOrEqual(0);
      const learner = learners.nth(i);
      await expect(learner.locator("strong")).toHaveText(row.member);
      await expect(learner).toContainText(row.attempts + " attempts");
      await expect(learner.getByRole("progressbar")).toHaveJSProperty(
        "value",
        row.completed,
      );
    }
    expect(rows.some((r) => r.attempts >= 2 && r.completed >= 1)).toBe(true);
  } finally {
    await file.delete();
  }
  await go(97);
  const contrast = () =>
    page.locator("body").evaluate((el) => el.classList.contains("contrast5"));
  const initial = await contrast();
  const stored = await page.evaluate(() => localStorage.getItem("contrast5"));
  try {
    await button("Toggle high contrast").click();
    expect(await contrast()).toBe(!initial);
    expect(await page.evaluate(() => localStorage.getItem("contrast5"))).toBe(
      String(!initial),
    );
  } finally {
    if ((await contrast()) !== initial)
      await button("Toggle high contrast").click();
    await page.evaluate(
      (v) =>
        v === null
          ? localStorage.removeItem("contrast5")
          : localStorage.setItem("contrast5", v),
      stored,
    );
  }
  expect(await contrast()).toBe(initial);
  await page
    .locator(".e5")
    .getByRole("button", { name: "Notification Center", exact: true })
    .click();
  await expect(screen).toHaveValue("90");
  for (const id of [75, 77, 92, 93]) {
    await go(97);
    const name = await screen
      .locator('option[value="' + id + '"]')
      .textContent();
    await page
      .locator(".e5")
      .getByRole("button", { name, exact: true })
      .click();
    await expect(screen).toHaveValue(String(id));
  }
  await go(98);
  await expect(page.locator(".e5")).toContainText("Local installation");
  await page
    .locator(".e5")
    .getByRole("button", { name: "System diagnostics", exact: true })
    .click();
  await expect(screen).toHaveValue("93");
  const destinations = [75, 76, 77, 92, 93];
  for (const [i, n] of destinations.entries()) {
    await go(99);
    const steps = page.locator(".e5 .eRow");
    await expect(steps).toHaveCount(5);
    await steps
      .nth(i)
      .getByRole("button", { name: "Open", exact: true })
      .click();
    await expect(screen).toHaveValue(String(n));
  }
  console.log(
    "Training, learner export, display settings, About and five installation links passed",
  );
};
