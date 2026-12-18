import { it, expect } from "vitest";
import { postFlag, countQuestion, countExample } from "./historyCount";
it("routes counts separately from inventory", () => {
  expect(countQuestion(countExample)).toBe(true);
  expect(countQuestion("List pages taking plain ID POST parameters")).toBe(
    false,
  );
});
it("reduces supported bodies to a single boolean", () => {
  const flag = (text: string) =>
    postFlag({ mimeType: "application/json", text });
  expect(flag('{"items":[{"userId":"001"}]}')).toBe(true);
  expect(flag('{"valid":12,"id":"abc"}')).toBe(false);
  expect(flag("bad")).toBeUndefined();
  expect(
    postFlag({
      mimeType: "application/x-www-form-urlencoded",
      text: "id=x&id=22",
    }),
  ).toBe(true);
});
