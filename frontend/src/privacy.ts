export function redactExport(value: string) {
  return value
    .replace(
      /-----BEGIN [^-]*PRIVATE KEY-----[\s\S]*?(?:-----END [^-]*PRIVATE KEY-----|$)/g,
      "[redacted]",
    )
    .replace(/\b[a-z][a-z0-9+.-]*:\/\/[^/\s@]+@/gi, "[redacted]")
    .replace(
      /\b(?:authorization|(?:set-)?cookie|password|passwd|(?:client[-_ ]?)?secret|api[-_ ]?key|(?:access[_-]?|refresh[_-]?|id[_-]?)?token|session[-_]?id|phone|email|ssn)\b['"]?\s*[:=][^\r\n]*/gi,
      "[redacted]",
    )
    .replace(
      /\bbearer\s+\S+|\b[\w.+-]+@[\w.-]+|(?<![\w-])(?!\d{4}-\d{2}-\d{2}\b)(?:\d{3}-\d{2}-\d{4}|\+?\d[\d ()-]{8,18}\d)(?![\w-])/gi,
      "[redacted]",
    )
    .replace(/([/\\](?:Users|home)[/\\])[^/\\\r\n]+/gi, "$1[redacted]");
}
