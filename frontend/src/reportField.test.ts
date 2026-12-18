import { it, expect } from "vitest";
import { reportField } from "./reportField";
it("protects encoded report and archive values", () => {
  for (const sample of [
    "http://localhost:3000/token/FAKE",
    "https://local/path?custom=FAKE",
    "user%2540FAKE.org",
    "%41uthorization%3A%20FAKE",
    "/Users/FAKE/source.ts",
  ]) {
    expect(reportField(sample)).not.toContain("FAKE");
  }
  expect(reportField("http://localhost:5001/customer%20portal")).toBe(
    "http://localhost:5001/customer%20portal",
  );
});
