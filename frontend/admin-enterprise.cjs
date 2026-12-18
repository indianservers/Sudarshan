const { expect } = require("@playwright/test");
module.exports = async (page, go, b, f) => {
  const root = page.locator(".e5"),
    click = async (name) => b(name).click();
  const fill = async (obj) => {
    for (const [key, val] of Object.entries(obj))
      await root.locator('[name="' + key + '"]').fill(val);
  };
  await go(73);
  await click("Link project");
  await fill({
    org: "QA office",
    unit: "Records",
    workspace: "Quality",
    brand: "QA",
  });
  await click("Link project");
  await expect(root).toContainText("already belongs");
  await click("Archive workspace");
  await click("Restore workspace");
  await expect(b("Archive workspace")).toBeVisible();
  await go(73);
  await root.getByRole("button", { name: /QA office/ }).click();
  await expect(f("Organization filter")).toHaveValue("QA office");
  await click("Manage workspaces");
  await expect(root).toContainText("Project directory");
  await go(77);
  await click("Edit assignments");
  const password = require("crypto").randomBytes(20).toString("hex");
  await fill({ team: "Quality", login: "qauser", password });
  await root.locator("[name=role]").selectOption("Developer");
  await click("Create member");
  const role = f("Role for qauser");
  await expect(role).toHaveValue("Developer");
  await click("Disable");
  await click("Enable");
  await expect(b("Disable")).toBeVisible();
  await role.selectOption({ index: 0 });
  await expect(b("Disable")).toBeEnabled();
  await role.selectOption("Developer");
  await expect(role).toHaveValue("Developer");
  console.log("Directory, roles and membership passed");
  await click("Member sign-in");
  await expect(b("Sign in")).toBeVisible();
  await go(78);
  await expect(root).toContainText("1–50 of 51 findings");
  await click("Next");
  await expect(root).toContainText("51–51 of 51 findings");
  await expect(b("Next")).toBeDisabled();
  await click("Previous");
  await expect(root).toContainText("1–50 of 51 findings");
  await root.locator(".eChoice").first().click();
  const note = async (text) => {
    await f("Review note").fill(text);
    await click("Record action");
    await expect(
      root.locator(".eEvent").filter({ hasText: text }),
    ).toBeVisible();
  };
  await note("Quarterly decision");
  await root.locator("[name=action]").selectOption("assign");
  await root.locator("[name=due]").fill("2030-01-01");
  await note("Ownership recorded");
  await go(79);
  await expect(root).toContainText("qauser");
  await root.locator("[name=action]").selectOption("review");
  await root.locator("[name=state]").selectOption("Risk accepted");
  await expect(root.locator("[name=due]")).toHaveJSProperty("required", true);
  await root.locator("[name=due]").fill("2020-01-01");
  await expect(root.locator("[name=due]:invalid")).toHaveCount(1);
  await root.locator("[name=due]").fill("2030-01-01");
  await note("Recorded temporary acceptance");
  await root
    .locator(".eBoard button")
    .filter({ hasText: "High" })
    .first()
    .click();
  await root.locator("[name=action]").selectOption("review");
  await root.locator("[name=state]").selectOption("In progress");
  await note("Work underway");
  await expect(root.locator(".eChoice").first()).toContainText("In progress");
  const filter = page.getByPlaceholder("Filter rule or severity");
  await filter.fill("notpresent");
  await expect(root).toContainText("No matching evidence");
  await filter.clear();
  await expect(root).toContainText("Work underway");
  const member = await page.context().browser().newPage();
  try {
    await member.goto(process.env.REVIEW_URL);
    await member.locator("[name=login]").fill("qauser");
    await member.locator("[name=password]").fill(password);
    await member.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(member.locator("h1")).toHaveText("Enterprise Command Center");
    await member
      .getByText("Finding collaboration workspace", { exact: true })
      .click();
    await expect(
      member.locator(".eEvent").filter({ hasText: "Quarterly decision" }),
    ).toBeVisible();
    await member.getByText("Sign out").click();
    await expect(member.locator("[name=login]")).toBeVisible();
  } finally {
    await member.close();
  }
};
