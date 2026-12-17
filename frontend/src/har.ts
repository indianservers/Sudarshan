/** Passive, offline projection. Never retain the raw entries or their header values. */
export interface HarRecord {
  id: number;
  origin: string;
  path: string;
  method: string;
  status: number;
  ms: number;
  bytes: number;
  mime: string;
  wait: number;
  dns: number;
  connect: number;
  tls: number;
  receive: number;
  protocol: string;
  notes: string[];
  headers: string[];
}
const maxBytes = 8 * 1024 * 1024;
const safeHeaders = new Set(
  "accept-ranges age cache-control content-encoding content-length content-security-policy content-security-policy-report-only content-type cross-origin-embedder-policy cross-origin-opener-policy cross-origin-resource-policy date etag expires last-modified permissions-policy pragma referrer-policy strict-transport-security vary x-content-type-options x-frame-options".split(
    " ",
  ),
);
const safePaths = new Set(
  "api assets auth account catalog cart categories checkout content css dashboard data docs echo events favicon.ico forecast graphql health home images img index index.html js login logout manifest.json orders products profile public register robots.txt search sessions settings static status styles users xml".split(
    " ",
  ),
);
const safeTypes = new Set(
  "application/json application/xml application/pdf application/xhtml+xml application/javascript application/octet-stream application/wasm application/graphql+json application/problem+json application/x-www-form-urlencoded text/plain text/css text/html text/javascript text/xml text/event-stream image/jpeg image/gif image/png image/avif image/webp image/x-icon image/svg+xml font/woff font/woff2 audio/mpeg video/mp4".split(
    " ",
  ),
);
const methods = new Set(
  "GET POST PUT DELETE PATCH CONNECT OPTIONS HEAD TRACE".split(" "),
);
const protocols = new Set(
  "http/1.0 http/1.1 http/2 http/2.0 http/3 http/3.0 h2 h3 quic".split(" "),
);
function finite(v: unknown): v is number {
  return (
    typeof v === "number" &&
    Number.isFinite(v) &&
    v >= 0 &&
    v <= Number.MAX_SAFE_INTEGER
  );
}
function metric(v: unknown) {
  return finite(v) ? Math.round(v * 100) / 100 : -1;
}
function headersOf(list: unknown): Map<string, string> {
  const map = new Map<string, string>();
  if (Array.isArray(list))
    for (const h of list) {
      if (typeof h?.name !== "string" || typeof h.value !== "string") continue;
      const name = h.name.trim().toLowerCase();
      if (safeHeaders.has(name)) map.set(name, h.value.trim().toLowerCase());
    }
  return map;
}
function originURL(value: unknown) {
  if (typeof value !== "string" || value.length > 32768) return;
  try {
    const u = new URL(value);
    if (u.protocol === "https:" || u.protocol === "http:") return u;
  } catch {
    /* Malformed requests are excluded. */
  }
}
function mask(path: string) {
  const parts = path.split("/").slice(1);
  return (
    "/" +
    parts
      .slice(0, 20)
      .map((v, i) =>
        !v && i === parts.length - 1
          ? ""
          : safePaths.has(v) || /^v[1-9]\d?$/.test(v)
            ? v
            : ":redacted",
      )
      .join("/") +
    (parts.length > 20 ? "/…" : "")
  );
}
export function analyzeHar(text: string): HarRecord[] {
  if (
    typeof text !== "string" ||
    text.length > maxBytes ||
    new TextEncoder().encode(text).length > maxBytes
  )
    throw Error("HAR file exceeds 8 MiB");
  let entries: any;
  try {
    entries = JSON.parse(text.replace(/^\uFEFF/, ""))?.log?.entries;
  } catch {
    throw Error("Invalid HAR JSON");
  }
  if (!Array.isArray(entries)) throw Error("Missing HAR log.entries");
  if (entries.length > 10000) throw Error("HAR exceeds 10,000 entries");
  const securePages = new Set<string>();
  const result: HarRecord[] = [];
  for (const [index, e] of entries.entries()) {
    const req = e?.request,
      res = e?.response,
      url = originURL(req?.url);
    if (!url || !res || typeof res !== "object" || Array.isArray(res)) continue;
    const headers = headersOf(res.headers);
    const type = res.content?.mimeType;
    const raw = (
      typeof type === "string" && type
        ? type
        : headers.get("content-type") || ""
    )
      .split(";", 1)[0]
      .trim()
      .toLowerCase();
    const mime = safeTypes.has(raw) ? raw : "unknown";
    const method =
      typeof req.method === "string" ? req.method.toUpperCase() : "";
    const status =
      Number.isInteger(res.status) && res.status >= 100 && res.status < 600
        ? res.status
        : 0;
    const protocol =
      typeof res.httpVersion === "string" ? res.httpVersion.toLowerCase() : "";
    const secure = url.protocol === "https:";
    const notes: string[] = [];
    const ms = metric(e.time),
      wait = metric(e.timings?.wait),
      bytes = metric(finite(res.bodySize) ? res.bodySize : res.content?.size);
    const html =
      ["text/html", "application/xhtml+xml"].includes(mime) &&
      method !== "HEAD" &&
      status >= 200 &&
      status < 300 &&
      ![204, 205].includes(status);
    if (!secure) {
      notes.push("Plain HTTP");
      const referred =
        Array.isArray(req.headers) &&
        req.headers.some(
          (h: any) =>
            typeof h?.name === "string" &&
            h.name.toLowerCase() === "referer" &&
            originURL(h.value)?.protocol === "https:",
        );
      if (
        e._resourceType !== "document" &&
        (referred || securePages.has(e.pageref))
      )
        notes.push("Possible mixed content");
    }
    if (!status) notes.push("No HTTP status recorded");
    else if (status >= 500) notes.push("Server error");
    else if (status >= 400) notes.push("Client error");
    else if (status === 304) notes.push("Cache revalidated");
    else if ([301, 302, 303, 307, 308].includes(status)) notes.push("Redirect");
    if (ms >= 1000) notes.push("Total time ≥ 1 s");
    if (wait >= 500) notes.push("Response wait ≥ 500 ms");
    if (bytes >= 1048576) notes.push("Body ≥ 1 MiB");
    const cache = headers.get("cache-control");
    if (cache?.includes("no-store")) notes.push("Cache storage disabled");
    if (html) {
      if (
        secure &&
        typeof e.pageref === "string" &&
        e.pageref &&
        (!e._resourceType || e._resourceType === "document")
      )
        securePages.add(e.pageref);
      if (!cache && !headers.has("expires"))
        notes.push("No explicit cache policy observed");
      const csp = headers.get("content-security-policy");
      if (!csp)
        notes.push(
          headers.has("content-security-policy-report-only")
            ? "CSP report-only"
            : "CSP header not observed",
        );
      if (
        !headers.has("x-frame-options") &&
        !/(?:^|;)\s*frame-ancestors\s/.test(csp || "")
      )
        notes.push("Frame policy not observed");
      if (headers.get("x-content-type-options") !== "nosniff")
        notes.push("nosniff not observed");
      if (!headers.has("referrer-policy"))
        notes.push("Referrer policy header not observed");
      if (
        secure &&
        !url.hostname.startsWith("[") &&
        !/^(\d+\.){3}\d+$/.test(url.hostname) &&
        url.hostname !== "localhost" &&
        !headers.has("strict-transport-security")
      )
        notes.push("HSTS header not observed");
    }
    result.push({
      id: index + 1,
      origin: url.origin,
      path: mask(url.pathname),
      method: methods.has(method) ? method : "OTHER",
      status,
      ms,
      bytes,
      mime,
      wait,
      dns: metric(e.timings?.dns),
      connect: metric(e.timings?.connect),
      tls: metric(e.timings?.ssl),
      receive: metric(e.timings?.receive),
      protocol: protocols.has(protocol) ? protocol : "unknown",
      notes,
      headers: [...headers.keys()].sort(),
    });
  }
  return result;
}
