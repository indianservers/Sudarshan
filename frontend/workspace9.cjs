const { chromium, expect } = require("@playwright/test");
const fs = require("fs");
(async () => {
  const b = await chromium.launch({ channel: "chrome" });
  try {
    const p = await b.newPage({ viewport: { width: 1460, height: 960 } });
    p.setDefaultTimeout(5500);
    p.on("dialog", (d) => d.accept());
    await p.addInitScript(() =>
      Object.defineProperty(navigator, "clipboard", {
        value: {
          writeText: async (t) => {
            window.savedSummary = t;
          },
        },
      }),
    );
    await p.goto("http://127.0.0.1:8765/#" + process.env.SUD_KEY);
    const open = (name) =>
      p.locator("aside").getByTitle(name, { exact: true }).first().click();
    const click = (name) =>
      p.getByRole("button", { name, exact: true }).first().click();
    const download = async (name) => {
      let [d] = await Promise.all([p.waitForEvent("download"), click(name)]);
      return fs.readFileSync(await d.path());
    };
    await open("Message Inspector");
    await p
      .getByLabel("HTTP message")
      .fill(
        "POST /?a=QXRsYXM%3D HTTP/1.1\nCookie: sid=private\nContent-Type: application/x-www-form-urlencoded\nContent-Length: 3\n\nx=y",
      );
    await click("Inspect locally");
    for (const item of [
      "Query parameters · 1",
      "Form fields · 1",
      "Cookie inventory · 1",
      "Content-Length · Matches",
    ])
      await expect(p.getByText(item).first()).toBeVisible();
    await click("Copy safe summary");
    expect(await p.evaluate(() => window.savedSummary)).toMatch(
      /^(?!.*private).+/s,
    );
    await open("Sequence Lab");
    await click("Load test pattern");
    await p.getByLabel("Lag", { exact: true }).fill("2");
    expect((await download("Export statistics")).toString()).toContain(
      "first,last,lag,bit",
    );
    await open("Workspace preferences");
    for (const [label, id] of [
      ["Add favorite", "101"],
      ["Shortcut 1", "102"],
      ["On project open", "101"],
      ["Workspace zoom", "110"],
    ])
      await p.getByLabel(label, { exact: true }).selectOption(id);
    await p.getByLabel("Layout name").fill("Desk");
    await click("Save layout");
    const buffer = await download("Export preferences");
    await click("Reset preferences");
    await p
      .getByLabel("Import preferences")
      .setInputFiles({ name: "p.json", mimeType: "application/json", buffer });
    await click("Apply preferences");
    await expect(p.getByLabel("Workspace zoom")).toHaveValue("110");
    await p.keyboard.press("Alt+Shift+Digit1");
    await expect(
      p.getByRole("heading", { name: "Sequence Lab" }),
    ).toBeVisible();
    await p.locator(".tabs .current button").last().click();
    await p.keyboard.press("Control+k");
    await p.getByRole("button", { name: /Reopen last closed tool/ }).click();
    await expect(
      p.getByRole("heading", { name: "Sequence Lab" }),
    ).toBeVisible();
    await open("Workspace preferences");
    await click("Restore");
    await p.reload();
    await expect(p.getByLabel("HTTP message")).toBeVisible();
    console.log("Workspace, Inspector and Sequence passed");
  } finally {
    await b.close();
  }
})();
