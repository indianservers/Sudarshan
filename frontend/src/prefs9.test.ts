import { it, expect, vi } from "vitest";
it("only restores valid and available workspace tools", async () => {
  vi.stubGlobal("location", { hash: "" });
  const { transfer9, defaults9 } = await import("./prefs9");
  const { configure } = await import("./mode");
  configure("production");
  const read = (changes: object) =>
    transfer9(JSON.stringify({ version: 1, ...defaults9, ...changes }));
  expect(read({ home: 100, other: "discard" })).toEqual({
    ...defaults9,
    home: 100,
  });
  for (const changes of [
    { home: 30 },
    { favorites: [30] },
    { keys: Array(9).fill(30) },
    { keys: [] },
    { favorites: [100, 100] },
    { scale: 140 },
    { home: 104 },
    { version: 2 },
  ])
    expect(() => read(changes)).toThrow();
  configure("test");
  expect(read({ home: 30 }).home).toBe(30);
  vi.unstubAllGlobals();
});
