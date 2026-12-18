export function normalizeSite(text: string) {
  if (!/^https?:\/\//i.test(text.trim()) || /[?#\\]/.test(text))
    throw Error("Enter an HTTP or HTTPS base URL without query or fragment.");
  const url = new URL(text);
  if (url.username || url.password || url.port === "0")
    throw Error("Remove credentials and use a valid port.");
  return url.href;
}
export function parseEvidence(
  raw: string,
  controls: Record<string, { options: string[] }>,
  current: string,
) {
  const doc = JSON.parse(raw);
  if (
    typeof doc?.site !== "string" ||
    !doc.settings ||
    typeof doc.settings !== "object" ||
    Array.isArray(doc.settings)
  )
    throw Error("Expected site and settings.");
  const site = normalizeSite(doc.site);
  if (current && normalizeSite(current) !== site)
    throw Error(
      "Evidence URL differs from the current URL. Clear the URL to switch websites.",
    );
  const values: Record<string, string> = {};
  for (const [key, value] of Object.entries(doc.settings)) {
    if (!Object.hasOwn(controls, key)) throw Error("Unrecognized setting.");
    if (value === "" || value === null) continue;
    if (typeof value !== "string" || !controls[key].options.includes(value))
      throw Error(
        "Invalid choice for " + key + ". Use a value from the template.",
      );
    values[key] = value;
  }
  if (!Object.keys(values).length) throw Error("Supply at least one setting.");
  return { site, values };
}
