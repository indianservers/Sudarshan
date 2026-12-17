import { expect, it } from "vitest";
import { stage, trace, readRecipe } from "./recipe8";
it("loads only allowed steps and keeps disabled stages", async () => {
  const steps = [
    stage("Base64 encode"),
    { ...stage("URL encode"), enabled: false },
    stage("Base64 decode"),
  ];
  const loaded = readRecipe(JSON.stringify({ version: 1, steps }));
  expect(loaded).toEqual(steps);
  expect((await trace("Atlas", loaded)).outputs).toEqual([
    "QXRsYXM=",
    "QXRsYXM=",
    "Atlas",
  ]);
  expect(() =>
    readRecipe(JSON.stringify({ version: 1, steps: [stage("unknown")] })),
  ).toThrow();
  expect(() =>
    readRecipe(JSON.stringify({ version: 1, steps: Array(11).fill(steps[0]) })),
  ).toThrow();
});
it("keeps previews before a failing stage", async () => {
  const result = await trace("%", [stage("Unicode NFC"), stage("URL decode")]);
  expect(result.outputs).toEqual(["%"]);
  expect(result.error).toContain("Step 2");
});
