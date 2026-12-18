const { chromium, expect } = require("@playwright/test");
(async () => {
  const automatic = process.env.LOCAL_TLS_TEST?.startsWith("auto");
  const hostname = ["localhost", "auto"].includes(process.env.LOCAL_TLS_TEST)
    ? "localhost"
    : "127.0.0.1";
  const origin = "http://127.0.0.1:8765";
  const browser = await chromium.launch({ channel: "chrome" });
  const http = require("node:http");
  let leaks = 0;
  const other = http.createServer((req, res) => {
    leaks++;
    res.end();
  });
  await new Promise((done) => other.listen(0, "127.0.0.1", done));
  const external = "http://127.0.0.1:" + other.address().port + "/";
  const tls =
    !automatic && process.env.LOCAL_TLS_TEST
      ? JSON.parse(
          require("node:child_process").execFileSync(
            ".venv/Scripts/python.exe",
            ["scripts/local_tls_fixture.py"],
            { encoding: "utf8" },
          ),
        )
      : null;
  const handler = (req, res) => {
    if (req.url === "/redirect") {
      res.writeHead(302, { location: external });
      res.end();
      return;
    }
    if (req.url !== "/") {
      res.end("ok");
      return;
    }
    res.setHeader("Content-Type", "text/html");
    res.end(
      '<script>fetch("/one?secret=omit",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({userId:7})});const x=new XMLHttpRequest();x.open("POST","/two");x.setRequestHeader("Content-Type","application/x-www-form-urlencoded");x.send("valid=5");fetch("' +
        external +
        '").catch(()=>{});const img=new Image();img.src="/redirect";</script>',
    );
  };
  const server = tls
    ? require("node:https").createServer(tls, handler)
    : http.createServer(handler);
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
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
          host: hostname,
          scheme: automatic || tls ? "https" : "http",
          port: automatic ? 8880 : server.address().port,
          path: "/",
          state: "Approved",
        },
      ],
    });
    const rejected = await page.request.post(
      origin + "/api/" + id + "/browser",
      {
        headers: { authorization: "Bearer " + process.env.SUD_KEY },
        data: { host: "https://example.invalid" },
      },
    );
    expect(rejected.status()).toBe(403);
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

    await page
      .locator("aside")
      .getByTitle("Traffic History", { exact: true })
      .click();
    if (tls) {
      const invalid = await page.request.post(
        origin + "/api/" + id + "/browser",
        {
          headers: { authorization: "Bearer " + process.env.SUD_KEY },
          data: {
            host: "https://" + hostname + ":" + server.address().port,
            certificate: tls.cert,
          },
        },
      );
      expect(invalid.status()).toBe(422);
      const check = await browser.newPage();
      await expect(
        check.goto("https://" + hostname + ":" + server.address().port),
      ).rejects.toThrow(/CERT_AUTHORITY_INVALID/);
      await check.close();
      console.log("Untrusted certificate rejected");
      await page.getByLabel("Local HTTPS CA").setInputFiles({
        name: "loopback.pem",
        mimeType: "application/x-pem-file",
        buffer: Buffer.from(tls.ca),
      });
    }
    if (automatic) {
      await page.getByLabel("Use bundled HTTPS lab").check();
      await expect(page.getByText(/Automatic certificate/)).toBeVisible();
      await expect(page.getByLabel("Local HTTPS CA")).toHaveCount(0);
    }
    await button("Open Browser").click();
    try {
      await expect(button("Close Browser")).toBeVisible();
      const row = page
        .locator(".tabulator-row")
        .filter({ hasText: "Browser navigation" })
        .first();
      await expect(row)
        .toBeVisible({ timeout: 15000 })
        .catch(async (e) => {
          console.log(
            (await page.locator("article").innerText()).slice(0, 400),
          );
          throw e;
        });
      console.log(await row.innerText());
      await expect(row).toContainText("200");
      await expect(row).toContainText("GET");
      await expect(
        page.locator(".tabulator-row").filter({ hasText: "Browser AJAX" }),
      ).toHaveCount(2);
      await page.keyboard.press("Alt+a");
      const ask = page.getByLabel("Ask Divya Astra");
      await ask.fill("How many browser page loads are in HTTP History?");
      await button("Count in HTTP History").click();
      const answer = page.locator(".daDrawer .daAnswer:visible").first();
      await expect(answer).toContainText(/1 browser page load\b.*1 successful/);
      console.log(await answer.innerText());
      await ask.fill("How many AJAX requests are in HTTP History?");
      await button("Count in HTTP History").click();
      await expect(answer).toContainText("2 AJAX requests including 2 POST");
      console.log(await answer.innerText());
      await ask.fill(
        "How many POST requests in HTTP history have plain ID parameters?",
      );
      await button("Count in HTTP History").click();
      await expect(answer).toContainText("1 of 2 assessed");
      expect(leaks).toBe(0);
      console.log("Cross-origin requests blocked, one numeric ID match");
      const response = await page.request.get(origin + "/api/" + id + "/data", {
        headers: { authorization: "Bearer " + process.env.SUD_KEY },
      });
      const data = await response.json();
      expect(data.items.every((x) => !x.body && !x.path.includes("?"))).toBe(
        true,
      );
      const ajax = data.items.filter((x) => x.direction === "Browser AJAX");
      expect(ajax.map((x) => x.path).sort()).toEqual(["/one", "/two"]);
      expect(
        ajax.every(
          (x) =>
            x.method === "POST" &&
            x.scheme === (automatic || tls ? "https" : "http"),
        ),
      ).toBe(true);
      if (automatic) {
        expect(ajax.every((x) => x.status === 200)).toBe(true);
        expect(data.items).toHaveLength(3);
        console.log(
          "Automatic HTTPS verified",
          ajax.map((x) => [x.scheme, x.host, x.method, x.path, x.status]),
        );
      }
      await page.keyboard.press("Escape");
      expect(errors).toEqual([]);
    } finally {
      if (await page.locator(".daDrawer").isVisible())
        await page.keyboard.press("Escape");
      await button("Close Browser").click();
      await expect(button("Open Browser")).toBeVisible({ timeout: 8000 });
    }
    if (automatic) {
      await expect(
        page.request.get("https://127.0.0.1:8880/", { timeout: 2000 }),
      ).rejects.toThrow(/ECONNREFUSED/);
      console.log("Lab listener closed");
    }
    console.log("Live navigation passed");
  } finally {
    server.close();
    other.close();
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
