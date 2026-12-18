// Only browser timing measurements leave the performance session.
async function measure(request, response) {
  const t = request.timing();
  const duration = (a, b) =>
    Number.isFinite(a) && Number.isFinite(b) && a >= 0 && b >= a
      ? Math.round(b - a)
      : null;
  const data = {
    firstByte: duration(t.requestStart, t.responseStart),
    transfer: duration(t.responseStart, t.responseEnd),
    elapsed: duration(0, t.responseEnd),
    dns: duration(t.domainLookupStart, t.domainLookupEnd),
    connect: duration(t.connectStart, t.connectEnd),
    handshake: duration(t.secureConnectionStart, t.connectEnd),
  };
  if (response.url().startsWith("https://")) {
    const details = await response.securityDetails().catch(() => null);
    const protocol = details?.protocol?.replace(/^TLSv?\s*/i, "TLS ");
    if (["TLS 1.0", "TLS 1.1", "TLS 1.2", "TLS 1.3"].includes(protocol))
      data.protocol = protocol;
    for (const k of ["validFrom", "validTo"])
      if (Number.isInteger(details?.[k])) data[k] = details[k];
  }
  return data;
}

async function watch(page, site, send) {
  page.on("requestfinished", async (request) => {
    try {
      if (
        !request.isNavigationRequest() ||
        request.frame() !== page.mainFrame()
      )
        return;
      const url = new URL(request.url());
      if (
        url.origin !== site.origin ||
        url.username ||
        url.password ||
        !(
          url.pathname === site.pathname ||
          url.pathname.startsWith(site.pathname.replace(/\/$/, "") + "/")
        )
      )
        return;
      const response = await request.response();
      if (!response || request.redirectedTo()) return;
      const timings = await measure(request, response);
      send({ path: url.pathname, timings });
    } catch {
      /* Page closed during navigation. */
    }
  });
  // The owner decides when to navigate. Never navigate automatically.
  await page.setContent(
    '<!doctype html><title>SecureIT performance</title><main style="max-width:42em;margin:12vh auto;font:18px/1.6 system-ui"><h1>Page load timings</h1><p>Open your app below. Only completed top-level navigations in the approved scope are recorded. Close this window to finish.</p><a rel="noreferrer"></a></main>',
  );
  await page.locator("a").evaluate((a, href) => {
    a.href = href;
    a.textContent = href;
  }, site.href);
}

module.exports = { measure, watch };
if (require.main === module) {
  const { firefox } = require("playwright");
  const site = new URL(process.argv[2]);
  if (
    !["http:", "https:"].includes(site.protocol) ||
    site.username ||
    site.password ||
    site.search ||
    site.hash
  )
    process.exit(1);
  (async () => {
    const browser = await firefox.launch({ headless: false });
    browser.on("disconnected", () => process.exit(0));
    const page = await browser.newPage({ acceptDownloads: false });
    const stop = () => browser.close().catch(() => {});
    process.stdin.on("end", stop).on("data", stop).resume();
    page.on("close", stop);
    const send = (x) => console.log(JSON.stringify(x));
    await watch(page, site, send);
    send({ state: "ready" });
  })().catch(() => process.exit(1));
}
