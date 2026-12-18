// Isolated contract test using local management and a fabricated HAR in a disposable DB.
const { chromium, expect } = require("@playwright/test");
(async () => {
  const b = await chromium.launch({ channel: "chrome" });
  const page = await b.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("dialog", (d) => d.accept());
  page.setDefaultTimeout(6000);
  const open = (name) =>
    page.locator("aside").getByTitle(name, { exact: true }).click();
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).first().click();
  try {
    await page.goto("http://127.0.0.1:8765/#" + process.env.SUD_KEY);
    await page.getByLabel("Project name").fill("Contract validation");
    await click("Create project");
    await page.waitForSelector(".stats");
    await expect(page.locator("body")).toContainText("PRODUCTION");
    await open("Target Scope");
    await page.getByLabel("host", { exact: true }).fill("qa.example.org");
    await page.locator("form select").last().selectOption("Approved");
    await page.getByLabel("reference", { exact: true }).fill("TEST-1");
    await page.getByLabel("contact", { exact: true }).fill("QA team");
    await page.getByLabel("expires", { exact: true }).fill("2099-12-31");
    await click("Save rule");
    await expect(page.locator("article table")).toContainText("qa.example.org");
    await open("HTTP Inspector");
    const entry = {
      startedDateTime: new Date().toISOString(),
      time: 99,
      request: {
        headers: [
          { name: "Cookie", value: "secret" },
          { name: "Sec-Fetch-Site", value: "same-origin" },
        ],
        method: "GET",
        url: "https://qa.example.org/status?ignored=secret",
      },
      response: {
        httpVersion: "h2",
        status: 200,
        headers: [
          { name: "Content-Type", value: "text/html" },
          { name: "Set-Cookie", value: "id=secret; HttpOnly" },
        ],
        content: { mimeType: "text/html", size: 212 },
      },
    };
    const request = page.waitForRequest((r) =>
      r.url().endsWith("/observations"),
    );
    await page.locator("#har-source").setInputFiles({
      name: "metadata.har",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify({ log: { entries: [entry] } })),
    });
    expect((await request).postData()).not.toContain("secret");
    await expect(page.locator(".toast")).toContainText("imported");
    await open("Traffic History");
    await expect(page.locator(".heading").first()).toContainText(
      "Imported HAR h2",
    );
    await page.getByLabel("Server order").selectOption("slowest");
    const exported = page.waitForEvent("download");
    await click("Page JSON");
    const safe = JSON.parse(
      require("fs").readFileSync(await (await exported).path(), "utf8"),
    );
    expect(safe[0].source).toBe("Imported HAR");
    for (const k of [
      "body",
      "note",
      "host",
      "path",
      "requestHeaders",
      "responseHeaders",
    ])
      expect(safe[0]).not.toHaveProperty(k);
    await open("Security Intelligence");
    await click("New assessment");
    await expect(
      page.getByLabel("Assessment source").locator("option"),
    ).toHaveCount(1);
    await click("Preview plan");
    await page.getByLabel(/I approve/).check();
    await click("Start assessment");
    await expect(page.locator("article")).toContainText("Completed");
    await open("HTTP Inspector");
    const download = page.waitForEvent("download");
    await click("Latest assessment report");
    const report = JSON.parse(
      require("fs").readFileSync(await (await download).path(), "utf8"),
    ).report;
    expect(report.records[0].path).toBe("/status");
    expect(report.counts.Observed).toBeGreaterThan(0);
    const base = (await request).url().replace(/observations$/, "");
    const headers = { Authorization: "Bearer " + process.env.SUD_KEY };
    for (const name of ["fixture-walk", "lab6", "sites/start"]) {
      const r = await fetch(base + name, {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body: '{"approved":true}',
      });
      expect(r.status).toBe(403);
    }
    const graph = await (await fetch(base + "map6", { headers })).json();
    expect(graph.nodes.map((x) => x.url)).toEqual([
      "https://qa.example.org/status",
    ]);
    expect(graph.edges).toHaveLength(0);
    expect(errors).toEqual([]);
    console.log("Production-mode contract passed with isolated fixture input");
  } catch (e) {
    console.log((await page.locator("body").innerText()).slice(-650), errors);
    throw e;
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
