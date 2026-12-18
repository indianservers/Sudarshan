import { redactExport } from "./privacy";

// Imported locations and messages can contain percent-encoded personal data.
export function reportField(raw: string) {
  let decoded = raw;
  for (let n = 0; n < 3 && /%[a-f0-9]{2}/i.test(decoded); n++) {
    try {
      decoded = decodeURIComponent(
        decoded.replace(/%(?![a-f0-9]{2})/gi, "%25"),
      );
    } catch {
      return "[redacted]";
    }
  }
  if (/%[a-f0-9]{2}/i.test(decoded)) return "[redacted]";
  const safe = redactExport(
    decoded
      .replace(/(https?:\/\/[^\s?#]+)[?#][^\s]*/gi, "$1[redacted]")
      .replace(
        /\b(?:password|secret|token|api[_-]?key)\/[^/\s]+/gi,
        "[redacted]",
      ),
  );
  return safe === decoded ? raw : safe;
}
