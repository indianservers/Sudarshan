import { it, expect } from "vitest";
import {
  smartLayers,
  parseHex,
  printHex,
  textValue,
  readBytes,
} from "./byteLayers";
it("previews multiple layers without mutating input", () => {
  expect(smartLayers("QXRsYXM%3D").map((x) => x.value)).toEqual([
    "QXRsYXM=",
    "Atlas",
  ]);
  expect(smartLayers("&amp;lt;").at(-1)?.value).toBe("<");
  expect(smartLayers("41 42 43").at(-1)?.value).toBe("ABC");
  expect(smartLayers("%00")).toEqual([]);
  expect(smartLayers("%%%")).toEqual([]);
  expect(smartLayers("%" + "25".repeat(10) + "41")).toHaveLength(8);
});
it("round trips Unicode and handles binary bytes", () => {
  const s = "\ufeff🌟" + "abcdef".repeat(8);
  expect(textValue(parseHex(printHex(readBytes(s))))).toBe(s);
  expect(textValue(parseHex("ff 80"))).toBeNull();
  expect(() => parseHex("afg0")).toThrow();
  expect(() => parseHex("1")).toThrow();
  expect(() => parseHex("00".repeat(131073))).toThrow();
});
