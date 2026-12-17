export const limit = 131072;
export type Pair = [string, string];
const bytes = (s: string) => new TextEncoder().encode(s).length;
function headers(lines: string[]): Pair[] {
  return lines.map((line) => {
    const i = line.indexOf(":");
    if (i < 1 || !/^[!#$%&'*+.^_`|~0-9a-z-]+$/i.test(line.slice(0, i)))
      throw Error("Invalid header field. Use one field per line.");
    return [line.slice(0, i).toLowerCase(), line.slice(i + 1).trim()];
  });
}
function parameters(s: string): Pair[] {
  const pairs: Pair[] = [];
  new URLSearchParams(s).forEach((v, k) => pairs.push([k, v]));
  return pairs;
}
function parts(body: string, type: string) {
  const match = /;\s*boundary\s*=\s*(?:"([^"]+)"|([^;\s]+))/i.exec(type);
  const token = match?.[1] || match?.[2];
  if (!token || token.length > 70)
    throw Error("Multipart boundary missing or too long.");
  const lines = body.split("\n");
  const prefix = "--" + token;
  let start = -1;
  const result = [];
  for (let i = 0; i < lines.length; i++) {
    if (lines[i] !== prefix && lines[i] !== prefix + "--") continue;
    if (start >= 0) {
      const section = lines.slice(start, i),
        cut = section.indexOf("");
      if (cut < 0) throw Error("Invalid multipart section.");
      const fields = headers(section.slice(0, cut));
      const disposition =
        fields.find(([k]) => k === "content-disposition")?.[1] || "";
      result.push({
        name: /;\s*name="([^"]*)"/i.exec(disposition)?.[1] || "(unnamed)",
        file: /;\s*filename="([^"]*)"/i.exec(disposition)?.[1] || "",
        mime: fields.find(([k]) => k === "content-type")?.[1] || "",
        size: bytes(section.slice(cut + 1).join("\n")),
      });
    }
    if (lines[i] === prefix + "--") return result;
    start = i + 1;
  }
  throw Error("Multipart closing boundary missing.");
}
export function pointer(key: string) {
  return key.replaceAll("~", "~0").replaceAll("/", "~1");
}
export function inspect(raw: string) {
  if (bytes(raw) > limit) throw Error("Maximum input is 128 KiB.");
  const text = raw.replaceAll("\r\n", "\n");
  const cut = text.indexOf("\n\n");
  const body = cut < 0 ? "" : text.slice(cut + 2);
  const lines = (cut < 0 ? text.trimEnd() : text.slice(0, cut)).split("\n");
  const line = lines.shift() || "";
  const req = /^([A-Za-z-]+) (\S+) HTTP\/\d+(?:\.\d+)?$/.exec(line);
  const response = /^HTTP\/\d+(?:\.\d+)? (\d{3})(?: |$)/.exec(line);
  if (!req && !response)
    throw Error(
      "Begin with an HTTP request or response line. Separate the body with an empty line.",
    );
  const fields = headers(lines);
  const get = (key: string) =>
    fields.filter(([k]) => k === key).map(([, v]) => v);
  const type = get("content-type")[0] || "";
  const mime = type.split(";")[0].trim().toLowerCase();
  const query = parameters(req?.[2].split(/\?(.+)/)[1]?.split("#")[0] || "");
  const form =
    mime === "application/x-www-form-urlencoded" ? parameters(body) : [];
  const multipart = mime === "multipart/form-data" ? parts(body, type) : [];
  const cookies: Pair[] = [];
  for (const value of get("cookie"))
    for (const item of value.split(";"))
      if (item.includes("="))
        cookies.push([item.split("=")[0].trim(), "Request"]);
  for (const value of get("set-cookie")) {
    const [pair, ...attrs] = value.split(";");
    cookies.push([
      pair.split("=")[0].trim(),
      "Response · " +
        (attrs.map((x) => x.trim()).join(" · ") || "No attributes"),
    ]);
  }
  const size = bytes(body);
  const declared = get("content-length");
  const lengthState = get("transfer-encoding").length
    ? "Transfer encoded"
    : !declared.length
      ? "Undeclared"
      : declared.length !== 1 || !/^\d+$/.test(declared[0])
        ? "Ambiguous"
        : Number(declared[0]) === size
          ? "Matches"
          : "Mismatch";
  const repeats = new Set<string>(),
    seen = new Set<string>();
  for (const [k] of fields) {
    if (seen.has(k)) repeats.add(k);
    seen.add(k);
  }
  const format = /(?:\/|\+)json$/.test(mime);
  let json: any,
    invalid = false;
  if (format)
    try {
      json = JSON.parse(body);
    } catch {
      invalid = true;
    }
  const summary = {
    kind: req ? "Request" : "Response",
    headerCount: fields.length,
    repeatedNames: repeats.size,
    queryCount: query.length,
    formCount: form.length,
    cookieCount: cookies.length,
    parts: multipart.length,
    bodyBytes: size,
    lengthState,
  };
  return {
    summary,
    line,
    declared,
    fields,
    query,
    form,
    cookies,
    multipart,
    repeats,
    json,
    invalid,
  };
}
