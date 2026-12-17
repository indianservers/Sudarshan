import { parse as yaml } from "yaml";
export function encodeForm(body: string, type: string) {
  if (type === "application/x-www-form-urlencoded")
    return { body: new URLSearchParams(pairs(body)).toString(), type };
  if (type !== "multipart/form-data") return { body, type };
  const boundary = "Lab" + crypto.randomUUID();
  const content = Object.entries(pairs(body))
    .map(
      ([name, value]) =>
        "--" +
        boundary +
        '\r\nContent-Disposition: form-data; name="' +
        name +
        '"\r\n\r\n' +
        value +
        "\r\n",
    )
    .join("");
  return {
    body: content + "--" + boundary + "--\r\n",
    type: type + "; boundary=" + boundary,
  };
}
export const methods = [
  "GET",
  "POST",
  "PUT",
  "PATCH",
  "DELETE",
  "HEAD",
  "OPTIONS",
];
export const paths = [
  "/products",
  "/validate",
  "/graphql",
  "/soap",
  "/xml",
  "/html",
  "/redirect",
  "/cookies",
  "/error",
  "/large",
  "/delay",
  "/auth",
];
export function definitions(text: string) {
  if (text.length > 262144) throw Error("Size limit");
  const found: { method: string; path: string }[] = [];
  function append(m: string, url: string) {
    if (typeof m !== "string" || typeof url !== "string") return;
    let method = m.toUpperCase(),
      path = new URL(url, "http://fixture.test").pathname;
    if (
      methods.includes(method) &&
      /^\/[a-zA-Z0-9_/{.}-]{0,150}$/.test(path) &&
      found.length < 200
    )
      found.push({ method, path });
  }
  const doc = yaml(text, { maxAliasCount: 0, schema: "core" });
  for (const [path, ops] of Object.entries(doc.paths || {}))
    for (const m of Object.keys(ops || {})) append(m, path);
  function walk(items: any[], depth = 0) {
    if (depth > 10) throw Error("Depth limit");
    for (const { request: r, item } of items) {
      if (r) append(r.method, r.url?.raw || r.url);
      if (item) walk(item, depth + 1);
    }
  }
  walk(doc.item || doc.log?.entries || []);
  if (!found.length) throw Error("No operations");
  return found;
}
export function pairs(source: string) {
  return Object.fromEntries(
    source
      .split("\n")
      .filter((x) => x.trim())
      .map((line) => {
        const i = line.indexOf(":");
        const k = line.slice(0, i).trim();
        if (
          i < 1 ||
          !/^[a-z0-9-]{1,48}$/i.test(k) ||
          /auth|cookie|token|secret|password|key|session/i.test(k)
        )
          throw Error("Only non-sensitive name: value lines allowed");
        return [k, line.slice(i + 1).trim()];
      }),
  );
}
export function checkFields(body: string, schema: string) {
  if (!schema.trim()) return true;
  const value = JSON.parse(body),
    definition = JSON.parse(schema);
  return Object.entries(definition).every(
    ([k, t]) =>
      value !== null &&
      Object.hasOwn(value, k) &&
      (Array.isArray(value[k])
        ? "array"
        : value[k] === null
          ? "null"
          : typeof value[k]) === t,
  );
}
export function safeSave(value: unknown) {
  if (
    /authorization|cookie:|password|secret|api[-_]?key|access[-_]?token|bearer\s|private key|eyJ\w+\./i.test(
      JSON.stringify(value),
    )
  )
    throw Error("Remove credentials before saving");
  return value;
}
