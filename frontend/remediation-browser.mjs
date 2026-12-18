import { createServer } from "vite";
import { chromium, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
const server = await createServer({
  server: { host: "127.0.0.1", port: 0, open: false },
  plugins: [
    {
      name: "remediation-fixture",
      configureServer(s) {
        s.middlewares.use("/fixture.html", async (req, res) => {
          res.setHeader("Content-Type", "text/html");
          res.end(
            await s.transformIndexHtml(
              "/fixture.html",
              `<main></main><script type="module">
 import React from "react";
 import {createRoot} from "react-dom/client";
 import {Context} from "/src/core";
 import Triage from "/src/triage";
 import "/src/style.css";
 import {localDay} from "/src/remediation";
 const findings=[
 {id:"one",title:"First",due:"2001-01-01",severity:"Critical",history:[{event:"Decision",reason:"client_secret=fake",t:123}]},
 {id:"two",title:"Second",due:localDay(),reviewer:"private@example.org",status:"Retest Required"},
 {id:"three",title:"Closed",status:"Resolved"}].map(x=>({first:123,last:123,...x}));
 let fail=true;
 const review=async id=>{if(id==="two"&&fail){fail=false;throw Error("Test interruption")}};
 createRoot(document.querySelector("main")).render(React.createElement(Context.Provider,{value:{page:48,p:{id:"fixture"},findings,review}},React.createElement(Triage)));
 </script>`,
            ),
          );
        });
      },
    },
  ],
});
let browser;
try {
  await server.listen();
  browser = await chromium.launch({ channel: "chrome" });
  const page = await browser.newPage({
    viewport: { width: 1050, height: 850 },
  });
  page.setDefaultTimeout(6000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(server.resolvedUrls.local[0] + "fixture.html");
  const click = (name) => page.getByRole("button", { name }).click();
  const rows = page.locator("tbody tr");
  await expect(rows).toHaveCount(2);
  await click(/^Due today/);
  await expect(rows).toHaveText(/Second/);
  await click("Save view");
  await click("Reset");
  await expect(rows).toHaveCount(2);
  await click("Restore");
  await expect(rows).toHaveCount(1);
  async function file(name) {
    const waiting = page.waitForEvent("download");
    await click(name);
    return readFile(await (await waiting).path(), "utf8");
  }
  const csv = await file("Export summary CSV");
  expect(csv).toContain("Due today,1,0,1,0");
  expect(csv).not.toContain("private");
  await click("Reset");
  await page.getByLabel("Select visible records").check();
  await page.getByPlaceholder("Tag", { exact: true }).fill("follow-up");
  await click("Apply tag");
  await expect(
    page.getByLabel("Select one", { exact: true }),
  ).not.toBeChecked();
  await expect(page.getByLabel("Select two", { exact: true })).toBeChecked();
  await click("Apply tag");
  await expect(
    page.getByLabel("Select two", { exact: true }),
  ).not.toBeChecked();
  await page.setViewportSize({ width: 600, height: 800 });
  await click(/^Overdue/);
  await expect(rows).toHaveText(/First/);
  await page.getByText(/Finding activity/).click();
  const history = JSON.parse(await file("Export activity"));
  expect(history).toHaveLength(1);
  expect(history[0].reason).toBe("[redacted]");
  for (const width of [600, 390]) {
    await page.setViewportSize({ width, height: 800 });
    await expect
      .poll(() =>
        page.locator("body").evaluate((el) => el.scrollWidth - el.clientWidth),
      )
      .toBeLessThanOrEqual(1);
  }
  expect(errors).toEqual([]);
  console.log("Remediation browser checks passed");
} finally {
  await browser?.close();
  await server.close();
}
