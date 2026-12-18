// Run with node frontend/admin-training-offline.cjs. Assets and API responses stay in memory.
process.chdir(__dirname);
const { firefox, expect } = require("@playwright/test");
const check = require("./admin-training.cjs");
(async () => {
  const { build } = await import("vite");
  const entry = process.cwd().replaceAll("\\", "/") + "/memory-training.jsx";
  const result = await build({
    configFile: false,
    logLevel: "error",
    plugins: [
      {
        name: "training",
        resolveId(id) {
          if (id === entry) return id;
        },
        load(id) {
          if (id === entry)
            return `
 import React from "react"
 import {createRoot} from "react-dom/client"
 import {QueryClient,QueryClientProvider} from "@tanstack/react-query"
 import {Context,names} from "./src/core"
 import Enterprise from "./src/Enterprise5"
 const client=new QueryClient()
 function Harness(){
 const [page,go]=React.useState(96)
 return <Context.Provider value={{page,go,p:{name:"Fixture",id:"demo"}}}><select aria-label="Workbench screen" value={page} onChange={e=>go(Number(e.target.value))}>{Array.from({length:100},(_,n)=><option key={n} value={n}>{names[n]}</option>)}</select>{page>=95&&<React.Suspense fallback="Loading"><Enterprise/></React.Suspense>}</Context.Provider>
 }
 createRoot(document.getElementById("app")).render(<QueryClientProvider client={client}><Harness/></QueryClientProvider>)
 `;
        },
      },
    ],
    build: {
      write: false,
      minify: false,
      rollupOptions: { input: entry, output: { codeSplitting: false } },
    },
  });
  const files = new Map(result.output.map((o) => ["/" + o.fileName, o]));
  const js = result.output.find((o) => o.isEntry).fileName;
  const browser = await firefox.launch({ headless: true });
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(4000);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    let attempts = 0,
      passed = [],
      rejectNext = false,
      denyAccess = false;
    const lessons = Array.from({ length: 12 }, (_, i) => [
      i === 0
        ? "HTTP fundamentals"
        : i === 3
          ? "Cookies and sessions"
          : "Lesson " + i,
      "Fixture",
      "Question",
      i === 0 ? ["Resource not found", "Invalid TLS"] : ["Secure", "HttpOnly"],
    ]);
    await page.route("**/*", (route) => {
      const req = route.request(),
        url = new URL(req.url()),
        path = url.pathname;
      if (url.origin !== "http://training.invalid") return route.abort();
      if (path === "/")
        return route.fulfill({
          contentType: "text/html",
          body:
            '<!doctype html><meta charset=utf-8><div id=app></div><script type=module src="/' +
            js +
            '"></script>',
        });
      if (files.has(path))
        return route.fulfill({
          contentType: path.endsWith(".css") ? "text/css" : "text/javascript",
          body: files.get(path).code || files.get(path).source,
        });
      if (denyAccess && path.endsWith("/academy"))
        return route.fulfill({ status: 403, json: {} });
      if (path.endsWith("/academy"))
        return route.fulfill({ json: { lessons, passed } });
      if (path.endsWith("/quiz")) {
        if (rejectNext) {
          rejectNext = false;
          return route.fulfill({ status: 503, json: {} });
        }
        attempts++;
        const { lesson, choice } = req.postDataJSON();
        const success = choice === 0;
        if (success && !passed.includes(lesson)) passed.push(lesson);
        return route.fulfill({ json: success });
      }
      if (path.endsWith("/ops5"))
        return route.fulfill({
          json: {
            progress:
              attempts === 0
                ? []
                : [
                    {
                      member: "Fixture",
                      attempts,
                      completed: passed.length,
                      latest: 1700000000,
                    },
                  ],
          },
        });
      if (path === "/api/v1/projects") return route.fulfill({ json: [] });
      return route.abort();
    });
    await page.goto("http://training.invalid/");
    const button = (name) =>
      page.getByRole("button", { name, exact: true }).first();
    const field = (name) => page.getByLabel(name, { exact: true }).first();
    const go = async (n) => {
      await field("Workbench screen").selectOption(String(n));
      await expect(field("Workbench screen")).toHaveValue(String(n));
    };
    await expect(page.getByText("No attempts recorded.")).toBeVisible();
    await expect(button("Export progress")).toBeDisabled();
    denyAccess = true;
    await go(95);
    await expect(page.getByRole("alert")).toContainText(
      "Workspace unavailable",
    );
    denyAccess = false;
    await go(96);
    await check(page, go, button, field);
    expect(attempts).toBe(2);
    await go(95);
    const progress = page.getByRole("progressbar");
    await expect(progress).toHaveJSProperty("value", 1);
    await field("Resource not found").check();
    rejectNext = true;
    const failed = page.waitForResponse(
      (r) => r.url().endsWith("/quiz") && r.status() === 503,
    );
    await button("Submit answer").click();
    await failed;
    await expect(button("Submit answer")).toBeEnabled();
    await expect(field("Resource not found")).toBeChecked();
    await expect(page.getByRole("status")).toBeEmpty();
    await button("Submit answer").click();
    await expect(page.getByRole("status")).toContainText("Correct.");
    await expect(progress).toHaveJSProperty("value", 1);
    await go(96);
    await expect(page.locator(".ops5 article")).toContainText("3 attempts");
    await expect(page.locator(".ops5 article")).toContainText("1 / 12 passed");
    await page.reload();
    await go(95);
    await expect(progress).toHaveJSProperty("value", 1);
    await expect(button("Submit answer")).toBeDisabled();
    expect(errors).toEqual([]);
    console.log(
      "Empty state, denied access, failed submission retry, duplicate completion and page reload passed",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
