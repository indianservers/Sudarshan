import { expect, it } from "vitest";
import { inventory, inventoryQuestion, example, matches } from "./inventory";
it("limits POST to body candidates and resolves nested fields", () => {
  const schema = {
    properties: {
      userId: { type: "integer" },
      valid: { type: "string" },
      order_id: { type: "string", format: "uuid" },
      items: { items: { properties: { id: { type: "string" } } } },
    },
  };
  const op = {
    parameters: [{ in: "query", name: "id", schema: { type: "integer" } }],
    requestBody: {
      content: {
        "application/json": { schema: { $ref: "#/components/schemas/Data" } },
      },
    },
  };
  const data = inventory({
    openapi: "3.1.0",
    components: { schemas: { Data: schema } },
    paths: { "/orders": { post: op, put: op } },
  });
  expect(inventoryQuestion(example)).toBe(true);
  expect(matches(data.rows, example).map((r) => r.field)).toEqual([
    "userId",
    "items[].id",
  ]);
  expect(matches(data.rows, "POST query parameters")).toHaveLength(1);
  expect(matches(data.rows, 'PUT JSON fields "valid"')).toHaveLength(1);
  expect(inventoryQuestion("Summarize this assessment.")).toBe(false);
});
