const { chromium, expect } = require("@playwright/test");
(async () => {
  const origin = "http://127.0.0.1:8765";
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 960 },
    });
    page.setDefaultTimeout(6000);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    async function post(path, data) {
      const r = await page.request.post(origin + "/api/" + path, {
        headers: { authorization: "Bearer " + process.env.SUD_KEY },
        data,
      });
      expect(r.ok(), path + " " + r.status()).toBeTruthy();
      return r.json();
    }
    const id = await post("projects", {
      name: "Counting lab",
      rules: [
        {
          host: "127.0.0.1",
          scheme: "http",
          port: 8877,
          path: "/",
          state: "Approved",
        },
      ],
    });
    const replay = (body, type = "application/json", path = "/validate") =>
      post(id + "/replay", {
        method: "POST",
        path,
        body,
        confirmed: true,
        headers: { "Content-Type": type },
      });
    const a = await replay('{"id":12,"nested":{"userId":"42"}}');
    const b = await replay(
      "order_id=32&id=45",
      "application/x-www-form-urlencoded",
      "/products",
    );
    await replay('{"valid":123,"id":"abc"}');
    await replay("invalid");
    await post(id + "/replay", { path: "/products" });
    await page.goto(origin + "/#" + process.env.SUD_KEY);
    await page.waitForSelector(".stats");
    await page
      .locator("aside")
      .getByTitle("Setup wizard", { exact: true })
      .click();
    const button = (name) => page.getByRole("button", { name, exact: true });
    await button("Select project").click();
    await page
      .locator(".cards section")
      .filter({ hasText: "Counting lab" })
      .getByRole("button")
      .click();
    await page.waitForSelector(".stats");
    async function ask(n) {
      await page.keyboard.press("Alt+a");
      await page
        .getByLabel("Ask Divya Astra")
        .fill(
          "How many POST requests in HTTP history have plain ID parameters?",
        );
      await button("Count in HTTP History").click();
      const answer = page.locator(".daDrawer .daAnswer:visible").first();
      await expect(answer).toContainText(
        n + " of " + (n + 1) + " assessed requests",
      );
      await expect(answer).toContainText(n + 2 + " total · 1 unknown");
      console.log(await answer.locator("p").allTextContents());
    }
    async function inspect(r) {
      const response = page.waitForResponse(
        (x) => x.url().endsWith("/astra/record/" + r.id),
        { timeout: 6000 },
      );
      await page.getByLabel(/Inspect a recent POST/).selectOption(r.id);
      expect((await (await response).json()).id).toBe(r.id);
      await expect(page.locator(".viewer code").first()).toContainText(r.path);
      await expect(page.locator(".viewer")).toContainText("POST");
      console.log("Inspected", r.path);
    }
    await ask(2);
    await inspect(a);
    await replay('{"rows":[{"id":9}]}');
    await ask(3);
    await inspect(b);
    await ask(3);
    await button("Open HTTP History").click();
    await expect(page.getByPlaceholder("Search traffic…")).toBeVisible();
    expect(errors).toEqual([]);
    console.log("Chrome POST history passed");
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

