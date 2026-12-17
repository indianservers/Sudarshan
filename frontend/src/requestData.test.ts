import { it, expect } from "vitest";
import { definitions, pairs, checkFields, safeSave } from "./requestData";
it("previews only paths and methods", () => {
  expect(
    definitions(
      JSON.stringify({
        log: {
          entries: [
            {
              request: {
                method: "GET",
                url: "https://user:pass@test.invalid/products?token=s",
              },
            },
          ],
        },
      }),
    ),
  ).toEqual([{ method: "GET", path: "/products" }]);
  expect(definitions("paths:\n  /validate:\n    post: {}")[0].method).toBe(
    "POST",
  );
  expect(() => definitions("invalid")).toThrow();
});
it("rejects credential fields", () => {
  expect(() => pairs("Authorization: xx")).toThrow();
  expect(() => safeSave({ body: '{"password":"sss"}' })).toThrow();
  expect(pairs("Accept: application/json")).toEqual({
    Accept: "application/json",
  });
});
it("checks field types", () => {
  expect(checkFields('{"a":[]}', '{"a":"array"}')).toBe(true);
  expect(checkFields('{"a":34}', '{"a":"string"}')).toBe(false);
});
import { encodeForm } from "./requestData";
it("encodes text-only forms", () => {
  expect(
    encodeForm("value: Déjà vu", "application/x-www-form-urlencoded").body,
  ).toBe("value=D%C3%A9j%C3%A0+vu");
  const m = encodeForm("value: 13", "multipart/form-data");
  expect(m.body).toContain('name="value"\r\n\r\n13');
  expect(m.body).toContain(m.type.split("boundary=")[1]);
});
