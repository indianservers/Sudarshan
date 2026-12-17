const { chromium, firefox, expect } = require("@playwright/test"),
  { execFileSync } = require("child_process");
(async () => {
  let api = async (path, body) => {
    let r = await fetch("http://127.0.0.1:8765/api/" + path, {
      method: body ? "POST" : "GET",
      headers: {
        authorization: "Bearer " + process.env.SUD_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });
    if (!r.ok) throw Error(path + " " + r.status);
    return r.json();
  };
  let ports = [8878, 8879],
    id = await api("projects", {
      name: "TLS lab",
      rules: ports.map((port) => ({
        port,
        host: "127.0.0.1",
        scheme: "https",
        path: "/",
        state: "Approved",
      })),
    });
  let info = await api(id + "/sites/start", {}),
    chrome = await chromium.launch({ channel: "chrome" }),
    url = (i) => "https://127.0.0.1:" + ports[i];
  try {
    let tab = await chrome.newPage();
    for (let i of [0, 1])
      await expect(tab.goto(url(i))).rejects.toThrow(/CERT_AUTHORITY_INVALID/);
    console.log("Chrome rejected both untrusted sites");
    let dir = process.env.SUD_DB.slice(0, -7) + "fixture-profile";
    execFileSync(
      ".venv/Scripts/python.exe",
      ["scripts/profile.py", dir, firefox.executablePath()],
      { input: info.certificate },
    );
    let ctx = await firefox.launchPersistentContext(dir, {
      headless: true,
      ignoreHTTPSErrors: false,
    });
    try {
      let page = await ctx.newPage();
      for (let i of [0, 1]) {
        let res = await page.goto(url(i));
        console.log(
          await page.title(),
          res.status(),
          await res.securityDetails(),
        );
        expect(res.status()).toBe(200);
        await page.getByRole("link").click();
        await page.waitForURL(url(i) + "/*");
        let d = await api(id + "/data?host=127.0.0.1:" + ports[i]);
        expect(d.total).toBe(2);
        expect(d.items.find((x) => x.path === "/").body).toBe(await res.text());
        console.log(
          d.items.map((x) => x.scheme + " " + x.host + x.path + " " + x.status),
        );
      }
    } finally {
      await ctx.close();
    }
    const walk = await api(id + "/fixture-walk", {});
    expect(walk.records.map((x) => x.path)).toEqual([
      "/",
      "/catalog",
      "/",
      "/forecast",
    ]);
    for (const r of walk.records) {
      expect(r.protocol).toMatch(/^TLSv1\.[23]$/);
      expect(r.fingerprint).toHaveLength(64);
      expect(r.status).toBe(200);
      const graph = await api(id + "/map6?start=" + r.traffic);
      expect(graph.nodes.some((x) => x.id === r.traffic)).toBeTruthy();
      if (r.path === "/") expect(graph.visited).toBeGreaterThan(1);
    }
    console.log("Verified fixture walk and stored graph");
  } finally {
    await chrome.close();
    await api(id + "/sites/stop", {});
    await api(id + "/sites/start", {});
    const del = await fetch("http://127.0.0.1:8765/api/" + id, {
      method: "DELETE",
      headers: { authorization: "Bearer " + process.env.SUD_KEY },
    });
    expect(del.status).toBe(200);
    const next = await api("projects", {
      name: "Second project",
      rules: ports.map((port) => ({
        port,
        host: "127.0.0.1",
        scheme: "https",
        path: "/",
        state: "Approved",
      })),
    });
    await api(next + "/sites/start", {});
    await api(next + "/sites/stop", {});
    console.log("Reused both ports after project deletion");
  }
})();
