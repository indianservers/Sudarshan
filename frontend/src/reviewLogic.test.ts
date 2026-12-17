import { it, expect } from "vitest";
import { inventory, operations, codeReview } from "./reviewLogic";
it("parses JS without retaining literals or executing code", () => {
  const r = codeReview(
    "const apiKey='fictional-marker';const a: string='http://local.test'; document.body.innerHTML=a; throw Error()",
  );
  expect(JSON.stringify(r)).not.toContain("fictional-marker");
  expect(r.rows.map((x) => x.line)).toEqual([1, 1, 1]);
});
it("reviews response contract and access declarations", () => {
  const rows = operations(
    JSON.stringify({
      paths: {
        "/products": {
          get: {
            responses: {
              200: {
                content: {
                  "application/json": {
                    schema: { properties: { stock: {} }, required: ["stock"] },
                  },
                },
              },
            },
          },
        },
      },
    }),
    [{ method: "GET", path: "/products", status: 200, body: '{"price":25}' }],
  );
  expect(rows[0].notes).toContain("Additional response fields");
  expect(rows[0].notes).toContain("Missing required fields");
  expect(rows[0].notes).toContain("Verify intended public access.");
});
it("limits exact matches to one ecosystem", () => {
  const s = {
    source: "fixture",
    version: "1",
    updated: "2026-01-01",
    items: [
      {
        name: "atlas",
        version: "1.0.0",
        ecosystem: "pypi",
        fixed: "1.2",
        id: "LAB-01",
      },
    ],
  };
  expect(inventory("atlas==1.0.0", s)[0].notes[0]).toContain("LAB-01");
  expect(
    inventory('{"dependencies":{"atlas":"1.0.0"}}', s)[0].notes,
  ).toHaveLength(0);
});
it("handles GraphQL and SPDX locally", () => {
  expect(operations("type Product { id: ID! }")[0].label).toBe("Product");
  expect(
    inventory('{"packages":[{"name":"atlas","versionInfo":"1.1.0"}]}')[0].group,
  ).toBe("SPDX");
});
