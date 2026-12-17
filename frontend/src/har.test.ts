import { it, expect } from "vitest";
import { analyzeHar } from "./har";
function parse(...entries: any[]) {
  return analyzeHar(JSON.stringify({ log: { entries } }));
}
const html = {
  pageref: "p",
  request: {
    url: "https://alice:pw@atlas.test:8443/api/v1/users/SECRET/123?password=SECRET#fragment",
    method: "GET",
  },
  response: {
    status: 200,
    content: { mimeType: "text/html; charset=UTF-8", text: "SECRET" },
    headers: [
      { name: "Set-Cookie", value: "SECRET" },
      { name: "X-SECRET", value: "SECRET" },
      { name: "ETag", value: "SECRET" },
    ],
    httpVersion: "HTTP/2",
  },
  time: 1201,
  timings: { wait: 550, ssl: -1 },
};
it("projects only allowed metadata", () => {
  const [r] = parse(html);
  expect(r).toMatchObject({
    origin: "https://atlas.test:8443",
    path: "/api/v1/users/:redacted/:redacted",
    mime: "text/html",
    headers: ["etag"],
    tls: -1,
    wait: 550,
    ms: 1201,
    protocol: "http/2",
  });
  expect(JSON.stringify(r)).not.toMatch(
    /SECRET|alice|pw|password|fragment|123/,
  );
  expect(r.notes).toContain("CSP header not observed");
  expect(r.notes).toContain("Total time ≥ 1 s");
});
it("limits mixed-content observations and document checks", () => {
  const item = {
    pageref: "p",
    request: { url: "http://cdn.test/1.png" },
    response: { status: 404, content: { mimeType: "image/png" } },
  };
  const [, r, s] = parse(html, item, { ...item, pageref: "other" });
  expect(r.notes).toEqual([
    "Plain HTTP",
    "Possible mixed content",
    "Client error",
  ]);
  expect(s.notes).not.toContain("Possible mixed content");
});
it("normalizes csp and cache headers and protects reflected values", () => {
  const [r] = parse({
    ...html,
    response: {
      ...html.response,
      headers: [
        {
          name: "Content-Security-Policy",
          value: "default-src 'none'; frame-ancestors 'none'",
        },
        { name: "cache-control", value: "No-Store" },
      ],
    },
  });
  expect(r.notes).not.toContain("Frame policy not observed");
  expect(r.notes).toContain("Cache storage disabled");
  expect(
    parse({ request: { url: "data:text/html,abc" }, response: {} }, null),
  ).toEqual([]);
});
it("rejects malformed or oversized inputs", () => {
  expect(() => analyzeHar("{")).toThrow(/Invalid/);
  expect(() => analyzeHar("{}")).toThrow(/log.entries/);
  expect(() => analyzeHar("€".repeat(3000000))).toThrow(/8 MiB/);
  expect(() => parse(...Array(10001).fill(null))).toThrow(/10,000/);
});
