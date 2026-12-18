export const example = "List all pages taking plain ID in POST parameters";
export function inventoryQuestion(q: string) {
  return (
    /\b(parameter inventory|parameters?|fields?|ids?|identifiers?)\b/i.test(
      q,
    ) &&
    /\b(inventory|pages?|routes?|endpoints?|post|put|patch|delete|get)\b/i.test(
      q,
    )
  );
}
type Row = {
  method: string;
  path: string;
  location: string;
  field: string;
  type: string;
  id: boolean;
};
export function inventory(doc: any) {
  if (
    !/^3\./.test(doc?.openapi) ||
    !doc.paths ||
    typeof doc.paths !== "object" ||
    Array.isArray(doc.paths)
  )
    throw Error();
  const rows: Row[] = [];
  let steps = 0,
    incomplete = false;
  function resolve(s: any) {
    if (++steps > 100000) throw Error();
    if (s?.$ref) {
      if (typeof s.$ref !== "string" || !s.$ref.startsWith("#/")) {
        incomplete = true;
        return;
      }
      s = s.$ref
        .slice(2)
        .split("/")
        .reduce((v: any, k: string) => {
          k = k.replace(/~1/g, "/").replace(/~0/g, "~");
          return v && Object.prototype.hasOwnProperty.call(v, k)
            ? v[k]
            : undefined;
        }, doc);
      if (!s || s.$ref) {
        incomplete = true;
        return;
      }
    }
    return s;
  }
  for (const [path, item] of Object.entries(doc.paths)) {
    if (!path.startsWith("/")) continue;
    const route = resolve(item);
    for (const method of [
      "GET",
      "POST",
      "PUT",
      "PATCH",
      "DELETE",
      "HEAD",
      "OPTIONS",
      "TRACE",
    ]) {
      const op = route?.[method.toLowerCase()];
      if (!op) continue;
      function walk(raw: any, location: string, field = "", depth = 0) {
        if (depth > 16) {
          incomplete = true;
          return;
        }
        const s = resolve(raw);
        if (!s) {
          incomplete = true;
          return;
        }
        if (s.items) walk(s.items, location, field + "[]", depth + 1);
        for (const branch of [
          ...(s.allOf ?? []),
          ...(s.anyOf ?? []),
          ...(s.oneOf ?? []),
        ])
          walk(branch, location, field, depth + 1);
        for (const [key, value] of Object.entries(s.properties ?? {}))
          walk(value, location, field ? field + "." + key : key, depth + 1);
        if (
          field &&
          !s.properties &&
          !s.items &&
          !s.allOf &&
          !s.oneOf &&
          !s.anyOf
        ) {
          const name = field.split(".").pop()!.replace(/\[\]/g, "");
          const id = /(?:^|[_-])ids?$/i.test(name) || /(?:Id|ID)s?$/.test(name);
          const type = [s.type ?? "unknown", s.format]
            .filter(Boolean)
            .join(" ");
          rows.push({ method, path, location, field, type, id });
        }
      }
      const params = new Map<string, any>();
      for (const raw of [
        ...(route.parameters ?? []),
        ...(op.parameters ?? []),
      ]) {
        const p = resolve(raw);
        if (p && typeof p.name === "string" && typeof p.in === "string")
          params.set(p.in + ":" + p.name, p);
      }
      for (const p of params.values()) walk(p.schema, p.in, p.name);
      const body = resolve(op.requestBody);
      for (const [media, value] of Object.entries<any>(body?.content ?? {}))
        walk(value.schema, media);
    }
  }
  return { rows, incomplete };
}
export function matches(rows: Row[], question: string) {
  const location = question
    .match(/\b(query|path|header|cookie)\b/i)?.[0]
    .toLowerCase();
  const method = question
    .replace(/^get (all|me) /i, "")
    .match(/\b(get|post|put|patch|delete|head|options|trace)\b/i)?.[0]
    .toUpperCase();
  const named = question.match(/[`"']([\w.\[\]-]+)[`"']/)?.[1];
  return rows.filter(
    (r) =>
      (!method || method === r.method) &&
      (!named || r.field === named) &&
      (!/\b(ids?|identifiers?)\b/i.test(question) || named || r.id) &&
      (!/\bplain\b/i.test(question) ||
        /^(integer|number)( |$)|^string$/.test(r.type)) &&
      (!/\bjson\b/i.test(question) || /json/i.test(r.location)) &&
      (!/\bform\b/i.test(question) || /form/i.test(r.location)) &&
      (!location || r.location === location) &&
      (!(method === "POST" || /\bbody\b/i.test(question)) ||
        location ||
        r.location.includes("/")),
  );
}
