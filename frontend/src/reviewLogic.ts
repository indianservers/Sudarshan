import { parse } from "@babel/parser";
import { parse as yaml } from "yaml";
import { parse as gql, Kind } from "graphql";
export type Row = {
  label: string;
  group: string;
  detail: string;
  notes: string[];
  line?: number;
};
export const trim = (s: any) =>
  typeof s === "string" && /^[\w@. :/+{}*-]{1,150}$/.test(s) ? s : "—";
export function read(text: string) {
  if (text.length > 524288) throw Error();
  return yaml(text, { maxAliasCount: 0, schema: "core" });
}
export function codeReview(text: string) {
  if (text.length > 150000) throw Error();
  const tree = parse(text, {
    sourceType: "unambiguous",
    plugins: ["typescript", "jsx"],
  });
  const rows: Row[] = [];
  const lines = text.split("\n").map(() => "");
  let n = 0;
  function walk(node: any) {
    if (!node || typeof node !== "object") return;
    if (++n > 75000) throw Error();
    const line = node.loc?.start?.line;
    const add = (label: string, group: string, detail: string, note = "") => {
      if (rows.length >= 1000) return;
      rows.push({ label, group, detail, line, notes: note ? [note] : [] });
      if (line) lines[line - 1] = label + " · " + group;
    };
    if (
      node.type === "ImportDeclaration" ||
      (node.type === "ExportNamedDeclaration" && node.source)
    )
      add("Module dependency", "Dependency", trim(node.source.value));
    if (node.type === "CatchClause" && !node.body.body.length)
      add(
        "Empty error handler",
        "Reliability",
        "Catch clause",
        "Handle or propagate errors without logging sensitive values.",
      );
    if (
      node.type === "AssignmentExpression" &&
      ["outerHTML", "innerHTML"].includes(node.left?.property?.name)
    )
      add(
        "HTML assignment",
        "Rendering",
        "DOM",
        "Prefer textContent for text and sanitize trusted markup.",
      );
    if (node.type === "CallExpression") {
      let fn = node.callee.name || node.callee.property?.name;
      if (["eval", "Function"].includes(fn))
        add(
          "Dynamic evaluation",
          "Execution",
          "Call expression",
          "Replace dynamic code evaluation with structured parsing.",
        );
      if (fn === "fetch") add("Request reference", "Client", "Address omitted");
      if (fn === "require")
        add("Dependency", "Dependency", trim(node.arguments[0]?.value));
    }
    if (node.type === "StringLiteral" && /^http:\/\//i.test(node.value))
      add(
        "Plain HTTP literal",
        "Transport",
        "Address omitted",
        "Use HTTPS where transport protection is required.",
      );
    if (
      ["VariableDeclarator", "ObjectProperty"].includes(node.type) &&
      /password|token|secret|api_?key/i.test(
        node.id?.name || node.key?.name || node.key?.value || "",
      ) &&
      (node.init || node.value)?.type === "StringLiteral"
    )
      add(
        "Sensitive configuration name",
        "Configuration",
        "Literal omitted",
        "Review storage. Keep credentials out of client bundles.",
      );
    if (node.type === "CommentLine" && node.value.includes("sourceMappingURL"))
      add(
        "Source map declaration",
        "Build",
        "Location omitted",
        "Review release publication settings.",
      );
    for (const [k, v] of Object.entries(node))
      if (
        ![
          "loc",
          "extra",
          "leadingComments",
          "trailingComments",
          "innerComments",
        ].includes(k)
      )
        walk(v);
  }
  walk(tree);
  return { rows, outline: lines.join("\n") };
}
export function operations(text: string, observed: any[] = []) {
  const rows: Row[] = [];
  if (/^\s*(type|schema|query|mutation)\s/m.test(text)) {
    const ast = gql(text, { maxTokens: 10000 });
    for (const x of ast.definitions)
      if (
        x.kind === Kind.OBJECT_TYPE_DEFINITION ||
        x.kind === Kind.OPERATION_DEFINITION
      )
        rows.push({
          label: trim(x.name?.value),
          group: "GraphQL",
          detail: x.kind,
          notes: ["Review resolver authorization manually."],
        });
    return rows;
  }
  if (text.trim().startsWith("<")) {
    if (/<!DOCTYPE|<!ENTITY/i.test(text)) throw Error();
    const doc = new DOMParser().parseFromString(text, "application/xml");
    if (doc.querySelector("parsererror")) throw Error();
    return [...doc.getElementsByTagNameNS("*", "operation")]
      .slice(0, 500)
      .map((x) => ({
        label: trim(x.getAttribute("name")),
        group: "SOAP",
        detail: "WSDL operation",
        notes: ["Review service policy manually."],
      }));
  }
  const doc = read(text);
  if (doc.properties)
    return Object.entries(doc.properties).map(([name, p]: any) => ({
      label: trim(name),
      group: "JSON schema",
      detail: trim(p?.type),
      notes: p?.type ? [] : ["Type unspecified"],
    }));
  if (!doc.paths) throw Error();
  const seen = new Set<string>();
  for (const [path, item] of Object.entries(doc.paths) as any) {
    for (const [verb, op] of Object.entries(item) as any) {
      if (!/^(get|post|patch|put|delete|options|head)$/i.test(verb)) continue;
      const method = verb.toUpperCase(),
        auth = op.security ?? doc.security,
        notes: string[] = [];
      if (!auth?.length || auth.some((a: any) => !Object.keys(a).length))
        notes.push("Verify intended public access.");
      if (op.deprecated) notes.push("Deprecated operation");
      if (
        (op.servers ?? doc.servers ?? []).some((s: any) =>
          s.url?.startsWith("http:"),
        )
      )
        notes.push("Plain HTTP server declaration");
      if (
        !Object.keys(op.responses || {}).some((k) => /^([45]|default)/.test(k))
      )
        notes.push("No error contract observed");
      if (!op.responses?.["429"] && !op["x-rate-limit"])
        notes.push("Rate limit not documented");
      const sample = observed.filter(
        (x) => x.method === method && x.path === path,
      );
      for (const x of sample) {
        const response = op.responses?.[String(x.status)];
        if (!response && !op.responses?.default)
          notes.push("Undocumented status");
        const schema = response?.content?.["application/json"]?.schema;
        if (schema?.properties)
          try {
            const obj = JSON.parse(x.body);
            if (
              Object.keys(obj).some((k) => !Object.hasOwn(schema.properties, k))
            )
              notes.push("Additional response fields");
            if (schema.required?.some((k: string) => !Object.hasOwn(obj, k)))
              notes.push("Missing required fields");
          } catch {
            notes.push("Check JSON response shape");
          }
      }
      seen.add(method + " " + path);
      rows.push({
        label: trim(method + " " + path),
        group: auth?.length ? "Declared" : "Public / unset",
        detail: sample.length + " sampled",
        notes: [...new Set(notes)],
      });
    }
  }
  for (const x of observed) {
    const id = x.method + " " + x.path;
    if (!seen.has(id)) {
      seen.add(id);
      rows.push({
        label: trim(id),
        group: "Observed",
        detail: "Exact path only",
        notes: ["No exact definition match. Check route templates and host."],
      });
    }
  }
  return rows.slice(0, 1000);
}
export type Snapshot = {
  source: string;
  version: string;
  updated: string;
  items: {
    name: string;
    version: string;
    id: string;
    fixed: string;
    ecosystem: string;
  }[];
};
export function inventory(text: string, snapshot?: Snapshot) {
  if (text.length > 524288) throw Error();
  const rows: Row[] = [];
  function add(
    name: string,
    version: string,
    group: string,
    license?: string,
    ecosystem = "unknown",
  ) {
    name = trim(name);
    version = trim(version);
    if (name === "—" || rows.length >= 2000) return;
    const notes: string[] = [];
    if (!/^\d+(\.\d+)+([+-][\w.-]+)?$/.test(version))
      notes.push("Exact version not established");
    else
      for (const a of snapshot?.items || [])
        if (
          a.ecosystem === ecosystem &&
          a.name === name &&
          a.version === version
        )
          notes.push(
            trim(a.id) +
              " · exact version match · review conditions · suggested " +
              trim(a.fixed),
          );
    rows.push({
      label: name,
      group,
      detail: version + " · " + trim(license),
      notes,
    });
  }
  if (text.trim().startsWith("{")) {
    const x = JSON.parse(text);
    if (x.components)
      for (const c of x.components)
        add(
          c.name,
          c.version,
          "CycloneDX",
          c.licenses?.[0]?.license?.id,
          c.purl?.split(":")[1]?.split("/")[0],
        );
    else if (Array.isArray(x.packages))
      for (const c of x.packages)
        add(c.name, c.versionInfo, "SPDX", c.licenseConcluded);
    else if (x.packages) {
      const root = x.packages[""] || {};
      for (const [path, v] of Object.entries(x.packages) as any)
        if (path) {
          let name = path.split("node_modules/").pop()!;
          add(
            name,
            v.version,
            !path.includes("/node_modules/") &&
              (root.dependencies?.[name] || root.devDependencies?.[name])
              ? "Direct"
              : "Transitive",
            v.license,
            "npm",
          );
        }
    } else
      for (const src of [
        "dependencies",
        "devDependencies",
        "default",
        "develop",
      ])
        for (const [name, v] of Object.entries(x[src] || {}) as any)
          add(
            name,
            v.version?.replace(/^==/, "") || v,
            src,
            undefined,
            ["default", "develop"].includes(src) ? "pypi" : "npm",
          );
  } else if (text.includes("[[package]]")) {
    for (const block of text.split("[[package]]").slice(1))
      add(
        block.match(/name\s*=\s*"([^"]+)"/)?.[1] || "",
        block.match(/version\s*=\s*"([^"]+)"/)?.[1] || "",
        "Python lock",
        undefined,
        "pypi",
      );
  } else
    for (const line of text.split("\n")) {
      const m = line.trim().match(/^([\w.-]+)\s*(?:==)?([^\s;#]*)/);
      if (m) add(m[1], m[2], "Python", undefined, "pypi");
    }
  return rows;
}
