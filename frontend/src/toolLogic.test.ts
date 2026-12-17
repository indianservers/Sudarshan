import { it, expect } from "vitest";
import { stats, compare, transform } from "./toolLogic";
it("round trips utf8", async () => {
  for (let k of [
    "Base64",
    "Base64url",
    "HTML",
    "Binary",
    "Decimal",
    "Hex",
    "URL",
  ])
    expect(
      await transform(k + " decode", await transform(k + " encode", "Ω<&😊")),
    ).toBe("Ω<&😊");
});
it("reports frequencies and entropy", () => {
  expect(stats("AB\nAB")).toMatchObject({
    n: 2,
    unique: 1,
    duplicates: 1,
    entropy: 1,
  });
  expect(stats("").entropy).toBe(0);
});
it("handles invalid encodings and hashing", async () => {
  await expect(transform("Hex decode", "zz")).rejects.toThrow();
  expect(await transform("SHA-256", "abc")).toMatch(/^ba7816/);
  expect(await transform("HTTP status", "404")).toContain("Not Found");
});
it("diff identifies deletions", () => {
  expect(compare("abc", "ac", "Characters").find((x) => x.removed)?.value).toBe(
    "b",
  );
});
