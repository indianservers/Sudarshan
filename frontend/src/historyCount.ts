export const countExample =
  "How many POST requests in HTTP history have plain ID parameters?";
export function countQuestion(q: string) {
  return (
    /\bpost\b/i.test(q) &&
    /\b(ids?|identifiers?)\b/i.test(q) &&
    /\b(how many|count|number of|total)\b/i.test(q)
  );
}
export function postFlag(data: any): boolean | undefined {
  if (!data) return;
  function visit(v: any, key = ""): boolean {
    if (Array.isArray(v)) return v.some((x) => visit(x, key));
    if (v && typeof v === "object")
      return Object.entries(v).some(([k, x]) => visit(x, k));
    key = key.replace(/\[\]$/, "");
    return (
      (/(?:^|[_-])ids?$/i.test(key) || /(?:Id|ID)s?$/.test(key)) &&
      /^[0-9]+$/.test(String(v))
    );
  }
  try {
    const mime = data.mimeType.split(";")[0].trim().toLowerCase();
    if (
      mime === "application/x-www-form-urlencoded" &&
      Array.isArray(data.params) &&
      data.params.length
    )
      return data.params.some((p: any) => visit(p.value, p.name));
    if (typeof data.text !== "string") return;
    if (!data.text) return false;
    if (mime === "application/json" || mime.endsWith("+json"))
      return visit(JSON.parse(data.text));
    if (mime === "application/x-www-form-urlencoded") {
      if (data.text.split("&").some((x: string) => !x.includes("="))) return;
      return Array.from(new URLSearchParams(data.text)).some(([k, v]) =>
        visit(v, k),
      );
    }
  } catch {
    return;
  }
}
