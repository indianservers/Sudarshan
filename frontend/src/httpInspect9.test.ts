import { it, expect } from "vitest";
import { inspect, pointer } from "./httpInspect9";
it("preserves repeated fields, form and query order without copying secrets", () => {
  const r = inspect(
    "POST /?a=x&a=y HTTP/1.1\r\nCookie: sid=hidden; theme=a\r\nX-Id: hidden\r\nX-ID: hidden\r\nContent-Type: application/x-www-form-urlencoded\r\n\r\nx=one+two&x=%2F",
  );
  expect(r.query).toEqual([
    ["a", "x"],
    ["a", "y"],
  ]);
  expect(r.form).toEqual([
    ["x", "one two"],
    ["x", "/"],
  ]);
  expect(r.repeats.has("x-id")).toBe(true);
  expect(r.cookies).toHaveLength(2);
  expect(JSON.stringify([r.summary, r.cookies])).not.toContain("hidden");
});
it("reads multipart descriptors and rejects missing boundary", () => {
  const prefix =
    'POST / HTTP/1.1\nContent-Type: multipart/form-data; boundary="ABC"\n\n--ABC\nContent-Disposition: form-data; name="file"; filename="img.png"\nContent-Type: image/png\n\nabc\n';
  expect(inspect(prefix + "--ABC--").multipart[0]).toEqual({
    name: "file",
    file: "img.png",
    mime: "image/png",
    size: 3,
  });
  expect(() => inspect(prefix)).toThrow();
});
it("checks UTF-8, pointers and attributes", () => {
  const r = inspect(
    "HTTP/2 200\nSet-Cookie: id=hidden; Secure; HttpOnly\nContent-Length: 2\n\né",
  );
  expect(r.summary.lengthState).toBe("Matches");
  expect(r.cookies[0][1]).toContain("HttpOnly");
  expect(pointer("a/~")).toBe("a~1~0");
  expect(
    inspect(
      'HTTP/1.1 200 OK\nContent-Type: application/problem+json\n\n{"ok":true}',
    ).json.ok,
  ).toBe(true);
});
