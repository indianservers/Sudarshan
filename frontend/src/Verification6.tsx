import ArchiveTools from "./ArchiveTools";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api, useApp, download } from "./core";

export function FixtureWalk({ active }: { active: boolean }) {
  const { p, go } = useApp();
  const [result, set] = useState<any>(),
    [busy, lock] = useState(false),
    [error, fail] = useState(false);
  async function run() {
    lock(true);
    set(undefined);
    fail(false);
    try {
      set(await api(p.id + "/fixture-walk", {}));
    } catch {
      fail(true);
    } finally {
      lock(false);
    }
  }
  return (
    <>
      <h2>Verify local HTTPS navigation</h2>
      <p>
        Fetch the two lab homepages and their linked JSON responses. The client
        validates the temporary authority, server identity and certificate
        fingerprint.
      </p>
      <div className="bar">
        <button className="primary" disabled={!active || busy} onClick={run}>
          {busy ? "Verifying…" : "Verify both sites"}
        </button>
        {result && (
          <>
            <button onClick={() => download("loopback-evidence.json", result)}>
              Export last check
            </button>
            <button onClick={() => go(35)}>Explore recorded links</button>
          </>
        )}
      </div>
      {error && (
        <p role="alert">
          Check that both sites are active and in scope. Wait three seconds
          before retrying.
        </p>
      )}
      {result && (
        <>
          <p style={{ overflowWrap: "anywhere" }}>
            Last verified leaf · SHA-256 {result.records[0].fingerprint}
          </p>
          {result.records.map((r: any) => (
            <div key={r.traffic} className="event">
              <b>{r.status}</b>
              <code>
                127.0.0.1:{r.port}
                {r.path}
              </code>
              {r.protocol} · {r.cipher} · {r.bytes} B
            </div>
          ))}
        </>
      )}
      <hr />
    </>
  );
}

export function RecordedMap() {
  const { p } = useApp();
  const [start, pick] = useState(""),
    [depth, level] = useState(4);
  const {
    data: d,
    refetch,
    isError,
  } = useQuery({
    queryKey: [p.id, "map6", start, depth],
    queryFn: () =>
      api(
        p.id + "/map6?depth=" + depth + "&start=" + encodeURIComponent(start),
      ),
    retry: false,
  });
  return (
    <section style={{ marginBottom: 16 }}>
      <h2>Recorded link traversal</h2>
      <p>
        Follow links between saved in-scope pages without contacting the site.
        Metadata alone does not establish links.
      </p>
      <div className="bar" style={{ flexWrap: "wrap" }}>
        <select
          aria-label="Starting record"
          style={{ maxWidth: "45%" }}
          value={start}
          onChange={(e) => pick(e.target.value)}
        >
          <option value="">Automatic starting page</option>
          {d?.nodes.map((n: any) => (
            <option key={n.id} value={n.id}>
              {n.method} {n.url}
            </option>
          ))}
        </select>
        <label>
          Depth{" "}
          <select value={depth} onChange={(e) => level(+e.target.value)}>
            {[0, 1, 2, 3, 4, 5, 10, 20].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <button
          onClick={() => {
            if (start) pick("");
            else refetch();
          }}
        >
          Refresh from latest
        </button>
        {d && (
          <button onClick={() => download("recorded-map.json", d)}>
            Export graph
          </button>
        )}
      </div>
      {isError && (
        <p role="alert">
          Starting record unavailable. Refresh to select a current page.
        </p>
      )}
      {d && (
        <>
          <p>
            {d.visited} reachable · {d.nodes.length} recorded pages ·{" "}
            {d.edges.length} links {d.truncated && "· Input limit reached"}
          </p>
          <ArchiveTools project={p.id} graph={d} />
        </>
      )}
    </section>
  );
}
export function LabChecks() {
  const { p, go } = useApp();
  const [busy, lock] = useState(false),
    [error, fail] = useState(false);
  const path = p.id + "/lab6";
  const { data, refetch, isError } = useQuery({
    queryKey: [p.id, "lab6"],
    queryFn: () => api(path),
    retry: false,
  });
  async function run() {
    if (
      !confirm(
        "Run configuration checks on the built-in local test application and store the responses?",
      )
    )
      return;
    lock(true);
    fail(false);
    try {
      await api(path, { approved: true });
      await refetch();
    } catch {
      fail(true);
    } finally {
      lock(false);
    }
  }
  return (
    <section style={{ marginBottom: 16 }}>
      <h2>Local configuration regression</h2>
      <p>
        Check the running test application against its expected responses. These
        results apply only to the built-in fixtures.
      </p>
      <div className="bar">
        <button className="primary" onClick={run} disabled={busy}>
          {busy ? "Checking…" : "Run lab checks"}
        </button>
        <button onClick={() => go(10)}>Lab setup</button>
        {data && (
          <button onClick={() => download("local-checks.json", data)}>
            Export evidence
          </button>
        )}
      </div>
      {(isError || error) && (
        <p role="alert">
          Check the local lab state and approved HTTP scope for port 8877.
        </p>
      )}
      {data && (
        <>
          <h3>
            {data.passed} / {data.total} passed ·{" "}
            {new Date(data.t * 1000).toLocaleString()}
          </h3>
          {data.checks.map((x: any, i: number) => (
            <details key={i}>
              <summary style={{ padding: 9, cursor: "pointer" }}>
                {x.passed ? "Pass" : "Review"} · {x.path} · {x.rule}
              </summary>
              <p>
                Expected {String(x.expected)} · Observed {String(x.observed)}
              </p>
              <code>Traffic {x.traffic}</code>
            </details>
          ))}
        </>
      )}
    </section>
  );
}
