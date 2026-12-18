export const categories = [
  "Access control",
  "Cryptography",
  "Injection",
  "Insecure design",
  "Configuration",
  "Outdated components",
  "Authentication",
  "Software and data integrity",
  "Logging and monitoring",
  "Server-side request forgery",
  "Unmapped",
];
export const levels = ["Critical", "High", "Medium", "Low", "Info", "Unrated"];
const advice: Record<string, [number, string]> = {
  "352": [
    0,
    "Require CSRF tokens on state changes and validate the request origin. Set appropriate SameSite cookie policies.",
  ],
  "22": [
    0,
    "Use server-defined file identifiers. Resolve paths under a fixed directory and enforce containment.",
  ],
  "98": [
    2,
    "Load only server-selected local modules. Disable remote file inclusion and keep configuration outside public directories.",
  ],
  "73": [
    0,
    "Map file selections to approved local resources and enforce access checks on every file operation.",
  ],
  "472": [
    3,
    "Recompute prices and privileges from authoritative records. Validate allowed changes on the server.",
  ],
  "639": [
    0,
    "Scope each object lookup to the authenticated principal and check tenant ownership.",
  ],
  "611": [
    4,
    "Disable external entities, DTD loading and network access in XML parsers.",
  ],
  "78": [
    2,
    "Replace shell commands with dedicated APIs. Keep arguments separate from executable names.",
  ],
  "601": [
    0,
    "Map redirect choices to approved destinations and validate the final origin.",
  ],
  "1021": [
    4,
    "Restrict framing with CSP frame-ancestors. Verify legitimate embedding flows.",
  ],
  "200": [
    0,
    "Return only fields authorized for this role. Remove internal details from errors.",
  ],
  "384": [
    6,
    "Rotate session identifiers at authentication and privilege changes. Invalidate prior sessions.",
  ],
  "287": [
    6,
    "Centralize authentication checks and require strong verification for sensitive actions.",
  ],
  "434": [
    3,
    "Validate file content and size. Store uploads outside executable paths and restrict downloads.",
  ],
  "502": [
    7,
    "Use schema-validated data formats with no arbitrary type construction.",
  ],
  "1336": [
    2,
    "Keep templates fixed and pass user content as data using escaped bindings.",
  ],
  "235": [
    2,
    "Define parameter cardinality and reject ambiguous duplicate values consistently across layers.",
  ],
  "915": [
    7,
    "Bind only explicitly writable fields. Protect ownership and role attributes on the server.",
  ],
  "863": [
    0,
    "Enforce deny-by-default authorization for each API operation and object.",
  ],
  "841": [
    3,
    "Validate workflow transitions on the server and enforce state changes atomically.",
  ],
  "327": [
    1,
    "Use supported cryptographic libraries and approved algorithms. Plan migration of existing data.",
  ],
  "209": [
    4,
    "Replace detailed client errors with reference IDs and keep diagnostics in restricted logs.",
  ],
  "1104": [
    5,
    "Replace unsupported dependencies and verify compatibility before deployment.",
  ],
  "770": [
    3,
    "Bound per-user and per-tenant resource consumption and monitor rejected requests.",
  ],
  "307": [
    6,
    "Throttle repeated login attempts and review recovery and lockout behavior.",
  ],
  "89": [
    2,
    "Bind values through prepared statements. Allowlist dynamic identifiers. Add regression tests for literal input and review database permissions.",
  ],
  "79": [
    2,
    "Use context-aware output encoding and safe rendering APIs. Add rendering regression tests.",
  ],
  "942": [
    4,
    "Restrict CORS to approved origins and methods. Review credential sharing and verify policy in staging.",
  ],
  "693": [
    4,
    "Review response headers. Trial a restrictive Content Security Policy in report-only mode before enforcing it. Verify required resources still load.",
  ],
  "319": [
    1,
    "Require HTTPS throughout the application. Verify certificate validation and enable HSTS after checking subdomain readiness.",
  ],
  component: [
    5,
    "Review the advisory and dependency path. Upgrade to a supported patched version, regenerate the lockfile and run compatibility tests. Confirm with a fresh dependency report.",
  ],
  cookie: [
    6,
    "For session cookies set Secure, HttpOnly and an appropriate SameSite policy. Rotate session IDs after login and verify logout invalidates sessions.",
  ],
  "862": [
    0,
    "Enforce server-side authorization for each resource. Add tests for allowed and denied roles.",
  ],
  "918": [
    9,
    "Restrict outbound destinations to approved services and apply network egress controls. Review redirect handling.",
  ],
  generic: [
    10,
    "Review the original rule with the service owner. Document the corrective change and attach verification evidence before closure.",
  ],
};
export type Item = {
  rule: string;
  summary: string;
  location: string;
  severity: string;
  category: number;
  action: string;
  tool: string;
};
function required(x: unknown) {
  if (typeof x !== "string" || !x.trim() || x.length > 4000) throw Error();
  return x;
}
export function parseReport(data: any) {
  const items: Item[] = [];
  function add(
    tool: string,
    rule: string,
    summary: string,
    location: string,
    severity: string,
    key: string,
  ) {
    const [category, action] = Object.hasOwn(advice, key)
      ? advice[key]
      : advice.generic;
    items.push({
      tool: required(tool),
      rule: required(rule),
      summary: required(summary),
      location: required(location),
      severity,
      category,
      action,
    });
    if (items.length > 500) throw Error();
  }
  if (
    data?.version === "2.1.0" &&
    Array.isArray(data.runs) &&
    data.runs.length
  ) {
    for (const run of data.runs) {
      const driver = run.tool.driver;
      required(driver.name);
      if (!Array.isArray(run.results)) throw Error();
      const rules = new Map<string, any>(
        (driver.rules ?? []).map((r: any) => [r.id, r]),
      );
      for (const r of run.results) {
        if (r.kind && !["fail", "review", "open"].includes(r.kind)) continue;
        const id = required(r.ruleId),
          meta = rules.get(id)?.properties;
        const code =
          [id, ...(Array.isArray(meta?.tags) ? meta.tags : [])]
            .join(" ")
            .match(/\bcwe-0*(\d+)\b/i)?.[1] ?? "";
        const loc = r.locations?.[0]?.physicalLocation;
        const score = Number.parseFloat(
          r.properties?.["security-severity"] ?? meta?.["security-severity"],
        );
        const severity =
          score >= 0 && score <= 10
            ? levels[
                score >= 9
                  ? 0
                  : score >= 7
                    ? 1
                    : score >= 4
                      ? 2
                      : score > 0
                        ? 3
                        : 4
              ]
            : r.level === "error"
              ? "High"
              : r.level === "warning"
                ? "Medium"
                : r.level === "note"
                  ? "Info"
                  : "Unrated";
        add(
          driver.name,
          id,
          r.message.text ?? r.message.markdown,
          (loc?.artifactLocation?.uri ?? "Location unspecified") +
            (loc?.region?.startLine ? " #" + loc.region.startLine : ""),
          severity,
          ["614", "1004", "1275"].includes(code) ? "cookie" : code,
        );
      }
    }
  } else if (
    data?.auditReportVersion === 2 &&
    data.vulnerabilities &&
    typeof data.vulnerabilities === "object" &&
    !Array.isArray(data.vulnerabilities) &&
    !data.error
  ) {
    for (const v of Object.values<any>(data.vulnerabilities)) {
      const severity =
        levels[
          ["critical", "high", "moderate", "low", "info"].indexOf(v.severity)
        ] ?? "Unrated";
      const titles = v.via.map((x: any) =>
        required(typeof x === "string" ? x : x.title),
      );
      add(
        "npm audit",
        v.name,
        titles.join(" • "),
        required(v.range),
        severity,
        "component",
      );
    }
  } else throw Error();
  return items.sort(
    (a, b) => levels.indexOf(a.severity) - levels.indexOf(b.severity),
  );
}
export function counts(items: Item[]) {
  return {
    severity: Object.fromEntries(
      levels.map((l) => [l, items.filter((i) => i.severity === l).length]),
    ),
    owasp2021: Object.fromEntries(
      categories.map((c, n) => [
        c,
        items.filter((i) => i.category === n).length,
      ]),
    ),
  };
}
