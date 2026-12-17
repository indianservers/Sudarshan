const { expect } = require("@playwright/test");
module.exports = async (page) => {
  const article = page.locator("article");
  const click = (name) =>
    article.getByRole("button", { name, exact: true }).first().click();
  await page.locator("aside").getByTitle("HTTPS Lab", { exact: true }).click();
  page.once("dialog", (d) => d.accept());
  await click("Approve both sites");
  await click("Start sites");
  await expect(article.getByText("Serving", { exact: true })).toBeVisible();
  const download = page.waitForEvent("download");
  await click("Download lab certificate");
  expect(
    require("fs").readFileSync(await (await download).path(), "utf8"),
  ).toMatch(/^-----BEGIN CERTIFICATE-----/);
  await page.locator(".toast").waitFor({ state: "hidden" });
  await page.screenshot({ path: "docs/phase2/30.png" });
  await click("Stop sites");
  await expect(article.getByText("Offline", { exact: true })).toBeVisible();
  await click("Open Traffic Analyzer");
  const load = async (ms) =>
    article.locator("input[type=file]").setInputFiles({
      name: "synthetic.har",
      mimeType: "application/json",
      buffer: Buffer.from(
        JSON.stringify({
          log: {
            entries: Array.from({ length: 32 }, (_, i) => ({
              request: {
                url:
                  "https://" +
                  (i % 3 ? "api" : "shop") +
                  ".atlas.test/api/" +
                  ["products", "orders", "catalog", "profile"][i % 4] +
                  "?secret=neverShowValue",
                method: i % 3 ? "GET" : "POST",
              },
              response: {
                content: {
                  mimeType: i % 3 ? "application/json" : "text/html",
                },
                httpVersion: "HTTP/2",
                headers: [{ name: "Set-Cookie", value: "neverShowValue" }],
                bodySize: (i + 1) * 2014,
                status: i % 11 === 0 ? 503 : i % 8 === 0 ? 404 : 200,
              },
              time: ms + i * 34,
              timings: {
                ssl: 24,
                connect: 42,
                dns: 4,
                wait: ms + i * 30,
                receive: 11,
              },
            })),
          },
        }),
      ),
    });
  await load(15);
  await expect(article.locator(".stats strong").first()).toHaveText("32");
  await click("Set baseline");
  await load(232);
  await expect(article).toContainText("+217 vs baseline");
  await expect(article).not.toContainText("neverShowValue");
  await page.locator(".toast").waitFor({ state: "hidden" });
  await page.screenshot({ path: "docs/phase2/31.png" });
  await article.getByText("Server error", { exact: true }).first().click();
  await expect(article.locator(".stats strong").first()).toHaveText("3");
  await click("Record observation");
  await expect(article.locator(".ev")).toBeVisible();
  console.log("TLS controls and HAR comparison passed");
};
