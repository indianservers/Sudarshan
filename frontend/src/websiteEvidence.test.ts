import { expect, it } from "vitest";
import { normalizeSite, parseEvidence } from "./websiteEvidence";
const rules = {
  tls: { options: ["1.2", "1.3"] },
  secure: { options: ["Enabled"] },
};
it("retains local app paths, scheme and ports", () => {
  expect(normalizeSite("http://LOCALHOST:8080/admin")).toBe(
    "http://localhost:8080/admin",
  );
  expect(normalizeSite("https://[::1]:443")).toBe("https://[::1]/");
  for (const url of [
    "http://user@localhost",
    "file:///app",
    "http://localhost?key=1",
    "http://localhost/#test",
  ])
    expect(() => normalizeSite(url)).toThrow();
});
it("binds evidence to one site and omits unknown values", () => {
  const load = (settings: object, site = "") =>
    parseEvidence(
      JSON.stringify({ site: "http://localhost:5000", settings }),
      rules,
      site,
    );
  expect(load({ tls: "1.2", secure: null }).values).toEqual({ tls: "1.2" });
  expect(() => load({ tls: "1.3" }, "http://localhost:5001")).toThrow();
  for (const settings of [
    {},
    { tls: "invalid" },
    { cookie: "private" },
    { tls: 1.2 },
  ])
    expect(() => load(settings)).toThrow();
});
