const { measure } = require("./page-performance.cjs");
const { summarize, scriptControls } = require("./browser-diagnostics.cjs");
const { chromium } = require("playwright");
const site = new URL(process.argv[2]);
if (
  !["127.0.0.1", "localhost"].includes(site.hostname) ||
  !["http:", "https:"].includes(site.protocol) ||
  site.origin !== process.argv[2]
)
  process.exit(1);
const origin = site.origin;
const port = site.port || (site.protocol === "https:" ? "443" : "80");
// Reject nonselected destinations, including redirects.
const deny = require("node:http").createServer((req, res) => {
  res.writeHead(403);
  res.end();
});
deny.on("connect", (_, socket) => socket.destroy());
function numericId(req) {
  const data = req.postDataBuffer();
  if (!data?.length) return false;
  if (data.length > 65536) return;
  const type =
    req.headers()["content-type"]?.split(";")[0].trim().toLowerCase() || "";
  function visit(v, key = "") {
    if (Array.isArray(v)) return v.some((x) => visit(x, key));
    if (v && typeof v === "object")
      return Object.entries(v).some(([k, x]) => visit(x, k));
    key = key.replace(/\[\]$/, "");
    return (
      (/(?:^|[_-])ids?$/i.test(key) || /(?:Id|ID)s?$/.test(key)) &&
      /^[0-9]+$/.test(String(v))
    );
  }
  try {
    const text = data.toString("utf8");
    if (type === "application/json" || type.endsWith("+json"))
      return visit(JSON.parse(text));
    if (
      type === "application/x-www-form-urlencoded" &&
      text.split("&").every((x) => x.includes("="))
    )
      return Array.from(new URLSearchParams(text)).some(([k, v]) =>
        visit(v, k),
      );
  } catch {
    return;
  }
}
const send = (x) => console.log(JSON.stringify(x));
let browser,
  stopped = false;
async function stop() {
  stopped = true;
  if (browser) await browser.close();
  process.exit(0);
}
process.stdin.on("end", stop).on("data", stop).resume();
(async () => {
  await new Promise((resolve) => deny.listen(0, "127.0.0.1", resolve));
  let context;
  if (process.env.LOCAL_BROWSER_CA) {
    if (site.protocol !== "https:") throw Error();
    const { firefox } = require("playwright");
    const path = require("node:path");
    const profile = path.join(
      process.env.LOCAL_BROWSER_PROFILE,
      "fixture-profile",
    );
    const input = process.env.LOCAL_BROWSER_CA;
    delete process.env.LOCAL_BROWSER_CA;
    require("node:child_process").execFileSync(
      process.env.LOCAL_BROWSER_PYTHON,
      [
        path.join(__dirname, "../scripts/profile.py"),
        profile,
        firefox.executablePath(),
      ],
      { input, windowsHide: true },
    );
    context = await firefox.launchPersistentContext(profile, {
      headless: false,
      viewport: null,
      acceptDownloads: false,
      serviceWorkers: "block",
      firefoxUserPrefs: {
        "network.proxy.allow_hijacking_localhost": true,
        "media.peerconnection.enabled": false,
        "network.dns.disablePrefetch": true,
        "network.prefetch-next": false,
        "network.proxy.type": 1,
        "network.proxy.http": "127.0.0.1",
        "network.proxy.http_port": deny.address().port,
        "network.proxy.ssl": "127.0.0.1",
        "network.proxy.ssl_port": deny.address().port,
        "network.proxy.no_proxies_on": site.hostname + ":" + port,
      },
    });
    browser = context;
    context.on("close", () => {
      if (!stopped) process.exit(0);
    });
  } else {
    browser = await chromium.launch({
      args: [
        "--proxy-server=http://127.0.0.1:" + deny.address().port,
        "--proxy-bypass-list=<-loopback>;" +
          site.protocol +
          "//" +
          site.hostname +
          ":" +
          port,
        "--host-resolver-rules=MAP localhost 127.0.0.1, MAP * ~NOTFOUND, EXCLUDE 127.0.0.1",
        "--disable-quic",
        "--force-webrtc-ip-handling-policy=disable_non_proxied_udp",
      ],
      headless: false,
      chromiumSandbox: true,
      ignoreDefaultArgs: ["--disable-popup-blocking"],
    });
    browser.on("disconnected", () => process.exit(0));
    context = await browser.newContext({
      serviceWorkers: "block",
      viewport: null,
      acceptDownloads: false,
    });
  }
  await context.route("**/*", (route) => {
    const u = new URL(route.request().url());
    return u.origin === origin && !u.username && !u.password
      ? route.continue()
      : route.abort();
  });
  await context.routeWebSocket("**/*", (socket) => socket.close());
  const page = context.pages()[0] || (await context.newPage());
  context.on("page", (other) => {
    if (other !== page) void other.close();
  });
  page.on("close", stop);
  page.on("requestfinished", async (req) => {
    try {
      const ajax = ["fetch", "xhr"].includes(req.resourceType());
      const nav = req.isNavigationRequest() && req.frame() === page.mainFrame();
      if (!nav && !ajax && req.method() !== "POST") return;
      const url = new URL(req.url());
      if (url.origin !== origin || !/^[A-Z]{1,15}$/.test(req.method())) return;
      const res = await req.response();
      if (!res) return;
      const sizes = await req.sizes().catch(() => ({ responseBodySize: 0 }));
      const type = ((await res.headerValue("content-type")) || "")
        .split(";")[0]
        .trim()
        .toLowerCase();
      const headers = await res.headersArray().catch(() => null);
      const diagnostics = headers ? summarize(headers) : null;
      const timings = await measure(req, res);
      if (!stopped)
        send({
          timings,
          diagnostics,
          scriptControls: nav && headers && ["text/html", "application/xhtml+xml"].includes(type)
            ? scriptControls(headers) : undefined,
          kind: ajax ? "Browser AJAX" : nav ? "Browser" : "Browser POST",
          numericId: req.method() === "POST" ? numericId(req) : undefined,
          path: url.pathname,
          method: req.method(),
          status: res.status(),
          ms: Math.max(0, Math.round(req.timing().responseEnd)),
          size: Math.max(0, sizes.responseBodySize),
          mime: type,
        });
    } catch {
      /* A navigation may be cancelled as the window closes. */
    }
  });
  send({ state: "open" });
  try {
    await page.goto(origin + "/", { waitUntil: "domcontentloaded" });
  } catch {
    send({ state: "navigation failed" });
  }
})().catch(() => process.exit(1));
