const { chromium, expect } = require("@playwright/test");
(async () => {
  let b = await chromium.launch({ channel: "chrome" }),
    p = await b.newPage({ viewport: { width: 1440, height: 960 } });
  try {
    p.on("pageerror", (e) => console.error(e.message));
    p.on("console", (e) => {
      if (e.type() === "error") console.error(e.text().slice(0, 120));
    });
    p.setDefaultTimeout(5000);
    await p.goto("http://127.0.0.1:8765/#" + process.env.SUD_KEY);
    let click = (s) => p.getByText(s, { exact: true }).first().click(),
      shot = async (n) => {
        await p.waitForTimeout(400);
        await p.screenshot({ path: "docs/" + n + ".png" });
      };
    await p.waitForSelector(".stats");
        for (const width of [1280,1440,1920,2560]){
      await p.setViewportSize({width,height:900})
      await expect(p.locator('article')).toBeVisible()
      if(await p.locator('article').evaluate(el=>el.scrollWidth>el.clientWidth))throw Error('Overflow '+width)
    }
    await p.setViewportSize({width:1440,height:960})
await shot("overview");
    for (let [i, name] of [
      "Projects",
      "Target Scope",
      "HTTP Inspector",
      "Traffic History",
      "Site Explorer",
      "Request Inspector",
      "WebSocket Inspector",
      "Activity Logs",
      "Settings",
      "Setup wizard",
    ].entries()) {
      await p.locator("aside").getByText(name, { exact: true }).click();
      await p.locator("h1").filter({ hasText: name }).first().waitFor();
      if (i === 2 || i === 4) await p.getByTitle("Switch theme").click();
      await shot(name.replaceAll(" ", "-"));
    }
    await p.locator(".project").click();
    await shot("selection");
    await click("Setup wizard");
    await click("Set up local lab");
    await click("Approve lab scope");
    await click("Start lab");
    await click("Run fixture");
    await p.locator(".wizard select").selectOption("echo");
    await click("Run fixture");
    await p.waitForSelector(".editor");
    await click("Stop lab");
    await p.reload();
    await p.waitForSelector(".editor");
        await p.locator('aside').getByText('Projects',{exact:true}).click()
    await click('New project')
    await p.locator('form input').first().fill('QA isolation')
    await click('Save project')
    await expect(p.locator('.project')).toContainText('QA isolation')
    await expect(p.locator('.stats strong').first()).toHaveText('0')
    await p.locator('aside').getByText('HTTP Inspector',{exact:true}).click()
    await click('Start lab')
    await expect(p.locator('.toast')).toContainText('Check authorization, scope')
console.log("All screens and lab passed");
  } finally {
    await b.close();
  }
})();

