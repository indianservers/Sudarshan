import { it, expect } from "vitest";
import {
  stats,
  compare,
  normalizeDiff,
  timingDiff,
  transform,
} from "./toolLogic";
import { stage, trace } from "./recipe8";
it("decodes independent vectors and preserves the BOM", async () => {
  for (const [op, s, out] of [
    ["Hex decode", " 41 ", "A"],
    ["Binary decode", "01000001", "A"],
    ["URL decode", "a%20b", "a b"],
    ["HTML decode", "&amp;", "&"],
    ["Base64 decode", "77u/QQ==", "\ufeffA"],
    ["Unicode NFC", "e\u0301", "é"],
    ["GZIP from Base64", "H4sIAAAAAAAACktMSgYAwkEkNQMAAAA=", "abc"],
    [
      "SHA-256",
      "abc",
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    ],
  ])
    expect(await transform(op, s)).toBe(out);
  expect(
    (await trace("QQ==", [stage("Base64 decode"), stage("Hex encode")]))
      .outputs,
  ).toEqual(["A", "41"]);
});
it("bounds JSON and inspects JWT structure without trust claims", async () => {
  const deep = "[".repeat(65) + "]".repeat(65);
  expect(() => normalizeDiff(deep, "JSON")).toThrow();
  await expect(transform("JSON formatter", deep)).rejects.toThrow();
  expect(
    await transform("JWT inspector", "eyJhbGciOiJub25lIn0.e30."),
  ).toContain("Unverified");
  await expect(transform("JWT inspector", "e30.e30.")).rejects.toThrow();
});
it("separates HTTP fields from body and preserves repeated header order", () => {
  const text =
    "HTTP/1.1 200 OK\r\nX: b\r\nx: a\r\nContent-Length: 4\r\n\r\nbody";
  expect(normalizeDiff(text, "HTTP headers")).toBe(
    "content-length: 4\nx: b\nx: a",
  );
  expect(normalizeDiff(text, "HTTP body")).toBe("body");
  expect(normalizeDiff(text, "HTTP response", "x")).toBe(
    "HTTP/1.1 200 OK\ncontent-length: 4\n\nbody",
  );
  expect(timingDiff({ ms: 10, size: 5 }, { ms: 4, size: -1 })).toEqual({
    ms: -6,
    bytes: null,
  });
});
it("orders JSON keys and distinguishes arrays and words", () => {
  const n = (x: string) => normalizeDiff(x, "JSON");
  expect(n('{"b":2,"a":1}')).toBe(n('{"a":1,"b":2}'));
  expect(n("[1,2]")).not.toBe(n("[2,1]"));
  for (const m of ["Words", "Lines", "Characters"])
    expect(compare("a b", "a c", m).some((x) => x.added)).toBe(true);
});
it("counts complete Unicode positions and reports insufficient observations", () => {
  const s = stats("😀x\n😀y\n😀x");
  expect(s.positions[1]).toEqual([
    ["x", 2],
    ["y", 1],
  ]);
  expect(s.average).toBe(2);
  expect(s.chi).toBeNull();
  expect(s.duplicates).toBe(1);
});
