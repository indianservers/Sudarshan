import { production } from "./mode";
import { useState, useEffect, useRef } from "react";
import { api, useApp, toast, names } from "./core";
import {
  codeReview,
  inventory,
  operations,
  trim,
  type Snapshot,
  type Row,
} from "./reviewLogic";
import {
  Upload,
  ShieldCheck,
  FileCheck,
  Package,
  Braces,
  Lock,
} from "lucide-react";
import "reflect-metadata";
import {
  X509Certificate,
  SubjectAlternativeNameExtension,
} from "@peculiar/x509";
import * as monaco from "monaco-editor/esm/vs/editor/editor.api";
import Worker from "monaco-editor/esm/vs/editor/editor.worker?worker";
import "./reviews.css";
(self as any).MonacoEnvironment = { getWorker: () => new Worker() };
const examples = [
  JSON.stringify({
    openapi: "3.1.0",
    paths: {
      "/products": { get: { responses: { 200: { description: "Products" } } } },
      "/orders": {
        post: {
          security: [{ session: [] }],
          responses: { 201: {}, 400: {}, 429: {} },
        },
      },
      "/cart": { get: { deprecated: true, responses: {} } },
    },
  }),
  "import { view } from 'atlas-ui'\nconst panel: HTMLElement = view()\npanel.innerHTML = displayName\ntry { render() } catch {}\n//# sourceMappingURL=example.map",
  "",
  JSON.stringify({
    dependencies: { "atlas-widget": "1.0.0", "atlas-view": "1.2.1" },
    devDependencies: { "orbit-test": "^2.0" },
  }),
];
const demo = {
  source: "Fictional lab",
  version: "1",
  updated: "2025-01-01",
  items: [
    {
      ecosystem: "npm",
      name: "atlas-widget",
      version: "1.0.0",
      id: "LAB-001",
      fixed: "1.1.0",
    },
  ],
};
function Outline({ value, line }: { value: string; line?: number }) {
  const ref = useRef<HTMLDivElement>(null),
    { dark } = useApp();
  useEffect(() => {
    const e = monaco.editor.create(ref.current!, {
      value,
      theme: dark ? "vs-dark" : "vs",
      readOnly: true,
      links: false,
      automaticLayout: true,
      minimap: { enabled: false },
      fontSize: 12,
    });
    if (line) {
      e.setPosition({ lineNumber: line, column: 1 });
      e.revealLineInCenter(line);
    }
    return () => {
      e.getModel()?.dispose();
      e.dispose();
    };
  }, [value, line, dark]);
  return <div ref={ref} style={{ height: 260 }} />;
}
function File({ label, load }: { label: string; load: (v: string) => void }) {
  return (
    <label className="control">
      <Upload />
      {label}
      <input
        type="file"
        hidden
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (!f) return;
          try {
            if (f.size > 524288) throw Error();
            load(await f.text());
          } catch {
            toast("Check file format and size (512 KiB limit).");
          }
        }}
      />
    </label>
  );
}
function Certificate() {
  const { p, send } = useApp(),
    [cert, set] = useState<any>(),
    [host, change] = useState(production ? "" : "127.0.0.1");
  const revision = useRef(0);
  const [cross, setCross] = useState<any>();
  async function verifyLeaf() {
    const current = revision.current;
    setCross({ loading: true });
    try {
      const result = await api(p.id + "/cert6", { pem: cert.pem });
      if (current === revision.current) setCross({ result });
    } catch (e) {
      if (current === revision.current)
        setCross({
          error:
            e instanceof Error ? e.message : "Unable to check the public leaf.",
        });
    }
  }
  async function inspect(text: string, issuer?: string) {
    const current = ++revision.current;
    set(undefined);
    setCross(undefined);
    try {
      if (
        !/^-----BEGIN CERTIFICATE-----\r?\n[A-Za-z0-9+/=\r\n]+\r?\n-----END CERTIFICATE-----\s*$/.test(
          text.trim(),
        ) ||
        text.includes("PRIVATE KEY") ||
        text.length > 32000
      )
        throw Error();
      const leaf = new X509Certificate(text),
        ca = issuer ? new X509Certificate(issuer) : null;
      const san =
        leaf
          .getExtension(SubjectAlternativeNameExtension)
          ?.names.items.filter((x) => ["ip", "dns"].includes(x.type))
          .map((x) => x.value.toLowerCase()) || [];
      const signature = ca
        ? await leaf.verify({ publicKey: ca.publicKey })
        : null;
      const hash = Array.from(
        new Uint8Array(await leaf.getThumbprint("SHA-256")),
      )
        .map((v) => v.toString(16).padStart(2, "0"))
        .join(":");
      if (current !== revision.current) return;
      set({
        pem: leaf.toString("pem"),
        san,
        signature,
        lab: !!ca,
        metadata: {
          Subject: leaf.subject,
          Issuer: leaf.issuer,
          "Valid from": leaf.notBefore.toISOString(),
          "Valid until": leaf.notAfter.toISOString(),
          "Subject alternatives": san.join(", ") || "None",
          "Public key": leaf.publicKey.algorithm.name,
          "Signature algorithm": leaf.signatureAlgorithm.name,
          "SHA-256": hash,
        },
        valid:
          leaf.notAfter.getTime() < Date.now()
            ? "Expired"
            : leaf.notBefore.getTime() > Date.now()
              ? "Not yet valid"
              : "Within dates",
      });
    } catch {
      toast(
        "Unable to inspect this certificate. Supply a single public PEM certificate.",
      );
    }
  }
  async function lab() {
    const current = revision.current;
    const data = await api(p.id + "/sites");
    if (current !== revision.current) return;
    change("127.0.0.1");
    await inspect(data.leaf, data.certificate);
  }
  useEffect(() => {
    if (!production) lab();
  }, []);
  const match = cert?.san.some(
    (s: string) =>
      s === host.toLowerCase() ||
      (s.startsWith("*.") &&
        host.split(".").length === s.split(".").length &&
        host.toLowerCase().endsWith(s.slice(1))),
  );
  return (
    <>
      <div className="heading">
        <h1>{names[42]}</h1>
        <div className="spacer" />
        {!production && <button onClick={lab}>Lab certificate</button>}
        <File label="Open public PEM" load={(v) => inspect(v)} />
      </div>
      {cert && (
        <div className="split">
          <section>
            <h2>
              <Lock /> {cert.lab ? "Local lab" : "Imported"} certificate
            </h2>
            {Object.entries(cert.metadata).map(([k, v]) => (
              <div key={k} className="rv-field">
                <strong>{k}</strong>
                <code>{String(v)}</code>
              </div>
            ))}
          </section>
          <section>
            <h2>Verification</h2>
            <p>{cert.valid}</p>
            <input
              aria-label="Expected host"
              value={host}
              onChange={(e) => change(e.target.value)}
            />
            <p>
              {!host
                ? "Enter a host to compare SAN text"
                : match
                  ? "SAN text match"
                  : "No SAN text match"}
            </p>
            <p>
              {cert.lab
                ? cert.signature
                  ? "Signature checked against this lab’s issuer."
                  : "Lab verification failed."
                : "Issuer chain not supplied."}
            </p>
            <p>
              Offline metadata only. Host comparison uses exact names and
              one-label wildcards. Browser trust, revocation, negotiated
              protocol and cipher are unverified.
            </p>
            <p>
              Cross-check sends only this public leaf certificate to the
              Sudarshana management server for offline parsing. No target
              connection or certificate storage.
            </p>
            <button disabled={cross?.loading} onClick={verifyLeaf}>
              Cross-check public PEM
            </button>
            {cross?.loading && <p>Parsing certificate…</p>}
            {cross?.error && <p role="alert">{cross.error}</p>}
            {cross?.result && (
              <details open>
                <summary>
                  {cross.result.sha256 === cert.metadata["SHA-256"]
                    ? "SHA-256 fingerprints match"
                    : "Fingerprint mismatch"}
                </summary>
                <pre
                  style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}
                >
                  {JSON.stringify(cross.result, null, 2)}
                </pre>
              </details>
            )}
            <button
              onClick={() =>
                send(24, {
                  text:
                    "Certificate review · " +
                    cert.valid +
                    " · SAN match " +
                    (host ? !!match : "not compared") +
                    " · " +
                    cert.metadata["SHA-256"],
                })
              }
            >
              Save observation
            </button>
          </section>
        </div>
      )}
    </>
  );
}
function Local({ page }: { page: number }) {
  const { send, d, docs, bridge } = useApp(),
    i = page - 40;
  const [source, set] = useState(production ? "" : examples[i]),
    [sample, flag] = useState(!production),
    [snap, snapshot] = useState<Snapshot>(),
    [q, search] = useState(""),
    [chosen, select] = useState<Row>(),
    [group, filter] = useState(""),
    [host, target] = useState(""),
    [pos, move] = useState(0);
  const feed = sample ? demo : snap;
  const [view, update] = useState<{ rows: Row[]; outline?: string }>({
    rows: [],
  });
  function review(text = source, example = sample, advisory = snap, h = host) {
    try {
      const result =
        i === 1
          ? codeReview(text)
          : {
              rows:
                i === 3
                  ? inventory(text, example ? demo : advisory)
                  : operations(
                      text,
                      h ? d.items.filter((x: any) => x.host === h) : [],
                    ),
            };
      if (!result.rows.length && i !== 1) throw Error();
      set(text);
      flag(example);
      update(result);
      select(result.rows[0]);
      search("");
      filter("");
      move(0);
      target(h);
    } catch {
      toast("Review could not parse input. The previous result is unchanged.");
    }
  }
  useEffect(() => {
    if (i === 0 && Array.isArray(bridge?.ops) && bridge.ops.length) {
      const paths = Object.create(null);
      for (const op of bridge.ops)
        (paths[op.path] ??= {})[op.method.toLowerCase()] = {};
      review(JSON.stringify({ paths }), false);
    } else if (!production) review();
  }, []);
  const rows = view.rows.filter(
    (x) =>
      (!group || x.group === group) &&
      JSON.stringify(x).toLowerCase().includes(q.toLowerCase()),
  );
  const groups = [...new Set(view.rows.map((x) => x.group))];
  const Icon = [FileCheck, Braces, Lock, Package][i];
  return (
    <>
      <div className="heading">
        <h1>{names[page]}</h1>
        <span className="badge">
          {sample ? "Synthetic example" : "Local input"}
        </span>
        <div className="spacer" />
        {!production && (
          <button onClick={() => review(examples[i], true)}>Example</button>
        )}
        <File label="Import file" load={(v) => review(v, false)} />
      </div>
      <section>
        <div className="bar">
          <Icon />
          {
            [
              "OpenAPI JSON or YAML · GraphQL SDL · WSDL · JSON Schema",
              "JS / TS / JSX · Static syntax tree · Redacted outline",
              "",
              "npm · requirements · Python lock · CycloneDX / SPDX JSON",
            ][i]
          }
          <div className="spacer" />
          {i === 0 && (
            <>
              <select
                aria-label="Observation sample"
                value={host}
                onChange={(e) => review(source, sample, snap, e.target.value)}
              >
                <option value="">Definition only</option>
                {d.hosts.map((x: any) => (
                  <option key={x.host}>{x.host}</option>
                ))}
              </select>
              <select
                aria-label="Saved API preview"
                value=""
                onChange={(e) => {
                  const x = docs.find((r: any) => r.id === e.target.value);
                  const paths: any = Object.create(null);
                  for (const op of x.data.ops)
                    (paths[op.path] ??= {})[op.method.toLowerCase()] = {};
                  review(JSON.stringify({ paths }), false);
                }}
              >
                <option value="" disabled>
                  Saved paths only
                </option>
                {docs
                  .filter(
                    (x: any) =>
                      x.kind === "definition" && Array.isArray(x.data.ops),
                  )
                  .map((x: any) => (
                    <option key={x.id} value={x.id}>
                      {x.title}
                    </option>
                  ))}
              </select>
            </>
          )}
          {i === 3 && (
            <File
              label="Load snapshot"
              load={(v) => {
                const obj = JSON.parse(v);
                if (
                  !Array.isArray(obj.items) ||
                  obj.items.length > 1000 ||
                  obj.items.some(
                    (a: any) => !a?.id || !a.name || !a.version || !a.ecosystem,
                  ) ||
                  !obj.source ||
                  !obj.version ||
                  !Number.isFinite(Date.parse(obj.updated))
                )
                  throw Error();
                snapshot(obj);
                if (!sample) review(source, false, obj);
                else
                  toast("Snapshot loaded. Import a real manifest to apply it.");
              }}
            />
          )}
        </div>
        {i === 0 && (
          <p>
            Review exact paths in the selected host’s current traffic page.
            Saved path previews omit security and schema fields. Import the
            original definition to check declarations.
          </p>
        )}
        {i === 3 && (
          <details>
            <summary>
              {feed
                ? trim(feed.source) +
                  " · v" +
                  trim(feed.version) +
                  " · " +
                  trim(feed.updated) +
                  " · " +
                  (Date.now() - Date.parse(feed.updated) > 2592000000
                    ? "Over 30 days old"
                    : "Check freshness")
                : "Inventory only · Supply a trusted offline advisory snapshot"}
            </summary>
            <p>
              Exact package, ecosystem and version matches require manual review
              of affected conditions. Ranges are not evaluated. Snapshot JSON
              format
            </p>
            <code>
              {JSON.stringify(
                production
                  ? {
                      source: "",
                      version: "",
                      updated: "",
                      items: [
                        {
                          ecosystem: "",
                          name: "",
                          version: "",
                          id: "",
                          fixed: "",
                        },
                      ],
                    }
                  : demo,
              )}
            </code>
          </details>
        )}
        <p>
          Review notes indicate questions for an owner. No endpoints are
          contacted.{" "}
          {i === 1
            ? "Code is never executed. First 1,000 references shown."
            : i === 0
              ? "First 1,000 operations shown."
              : "First 2,000 components shown."}
        </p>
      </section>
      <div className="split">
        <section>
          <div className="bar">
            <input
              placeholder="Filter records"
              value={q}
              onChange={(e) => {
                search(e.target.value);
                move(0);
              }}
            />
            <select
              value={group}
              onChange={(e) => {
                filter(e.target.value);
                move(0);
              }}
            >
              <option value="">All groups</option>
              {groups.map((g) => (
                <option key={g}>{g}</option>
              ))}
            </select>
            <b>{rows.length} records</b>
          </div>
          <table>
            <thead>
              <tr>
                <th>{["Operation", "Reference", "", "Package"][i]}</th>
                <th>Group</th>
                <th>Notes</th>
              </tr>
            </thead>
            <tbody>
              {rows.slice(pos, pos + 15).map((r, j) => (
                <tr
                  key={j}
                  className={r === chosen ? "chosen" : ""}
                  onClick={() => select(r)}
                >
                  <td>
                    <button>
                      {r.line ? "L" + r.line + " · " : ""}
                      {r.label}
                    </button>
                  </td>
                  <td>{r.group}</td>
                  <td>{r.notes.length}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="bar pager">
            <button disabled={!pos} onClick={() => move(pos - 15)}>
              Previous
            </button>
            <button
              disabled={pos + 15 >= rows.length}
              onClick={() => move(pos + 15)}
            >
              Next
            </button>
          </div>
        </section>
        <section>
          <h2>
            <ShieldCheck />
            Review details
          </h2>
          {chosen ? (
            <>
              <strong>{chosen.label}</strong>
              <p>
                {chosen.group} · {chosen.detail}
              </p>
              {chosen.notes.map((n, k) => (
                <p key={k}>{n}</p>
              ))}
              <button
                className="primary"
                onClick={() =>
                  send(24, {
                    text: [
                      names[page],
                      sample ? "Synthetic example" : "Local review",
                      chosen.group,
                      chosen.label,
                      chosen.detail,
                      chosen.line ? "Line " + chosen.line : "",
                      ...chosen.notes,
                    ].join(" · "),
                  })
                }
              >
                Record observation
              </button>
            </>
          ) : (
            <p>No supported references.</p>
          )}
          {view.outline && <Outline value={view.outline} line={chosen?.line} />}
        </section>
      </div>
    </>
  );
}
export default function Reviews() {
  const { page } = useApp();
  return (
    <div className="rv">
      {page === 42 ? <Certificate /> : <Local key={page} page={page} />}
    </div>
  );
}
