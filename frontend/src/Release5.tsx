import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ShieldCheck, HardDrive, RefreshCw, Lock } from "lucide-react";
import { api, useApp, names, download, date } from "./core";
import "./release5.css";

export default function Release5() {
  const { page } = useApp();
  return <HostPanel key={page} page={page} />;
}

function HostPanel({ page }: { page: number }) {
  const {
    data: d,
    refetch,
    isError,
  } = useQuery({
    queryKey: ["release5"],
    queryFn: () => api("release5"),
    gcTime: 0,
    retry: false,
  });
  const [result, set] = useState<any>(),
    [busy, B] = useState(false),
    [error, E] = useState(""),
    [keep, K] = useState(5);
  if (isError || !d)
    return (
      <section>
        {isError
          ? "Host administrator access required."
          : "Checking local service…"}
      </section>
    );
  async function run(route: string, payload: any) {
    B(true);
    set(null);
    E("");
    try {
      const x = await api("release5/" + route, payload);
      set({ ...x, source: payload.name });
      await refetch();
    } catch {
      E(
        "Operation rejected. Check configured keys, archive integrity and schema compatibility.",
      );
    } finally {
      B(false);
    }
  }
  const kind = page === 91 ? "license" : "update",
    ready = kind === "license" ? d.licenseReady : d.updateReady;
  return (
    <div className="rel5">
      <div className="bar">
        <h1>{names[page]}</h1>
        <div className="spacer" />
        <span className="badge">{d.version}</span>
        <button onClick={() => refetch()}>
          <RefreshCw /> Refresh
        </button>
      </div>
      <div className="rg5">
        {[
          ["Management API", "Online"],
          ["Database", d.schema],
          ["Backup key", d.backupReady ? "Configured" : "Missing"],
          ["Storage free", (d.freeBytes / 2 ** 30).toFixed(1) + " GiB"],
        ].map(([a, b]) => (
          <section key={a}>
            {a}
            <h2>{b}</h2>
          </section>
        ))}
      </div>
      {page === 93 ? (
        <section>
          <div className="bar">
            <h2>Service health</h2>
            <div className="spacer" />
            <button
              onClick={() =>
                download("diagnostics.json", {
                  ...d,
                  archives: d.archives.length,
                })
              }
            >
              Export diagnostics
            </button>
          </div>
          {[
            ["Database query", d.queryMs + " ms"],
            ["Database size", (d.databaseBytes / 2 ** 20).toFixed(2) + " MiB"],
            ["Host CPU", d.cpuPercent + "%"],
            ["Service memory", d.memoryMiB + " MiB"],
            ["Inspection proxy", "Unavailable"],
            ["Model health", "Test on demand in Model Manager"],
            [
              "Latest archive (UTC)",
              d.archives.length ? date(d.archives[0].time) : "No backups",
            ],
            ...Object.entries(d.assessmentStates).map(([k, n]) => [
              "Assessments · " + k,
              n,
            ]),
          ].map(([k, v]: any) => (
            <div className="row5" key={k}>
              <span>{k}</span>
              <strong>{v}</strong>
            </div>
          ))}
        </section>
      ) : page === 92 ? (
        <section>
          <h2>
            <HardDrive /> Database recovery
          </h2>
          <p>
            Full local SQLite snapshots up to 256 MiB. Configure SUD_BACKUP_KEY
            outside the workspace before launch. Keep the key separate from all
            archives.
          </p>
          <button
            className="primary"
            disabled={busy || !d.backupReady}
            onClick={() => run("backup", { action: "create" })}
          >
            Create encrypted backup
          </button>
          <p role="status">
            {!d.backupReady
              ? "Backup key unavailable. Configure SUD_BACKUP_KEY and restart the service to enable backups."
              : !d.archives.length
                ? "No encrypted archives in this mode. Create an encrypted backup to get started."
                : d.archives.length + " encrypted archives available."}
          </p>
          {d.archives.map((x: any) => (
            <div className="row5" key={x.name}>
              <span id={"archive-" + x.name}>
                {date(x.time)} UTC · {Math.ceil(x.size / 1024)} KiB ·{" "}
                {x.name.slice(0, 8)}
              </span>
              <button
                aria-describedby={"archive-" + x.name}
                disabled={busy || !d.backupReady}
                onClick={() =>
                  run("backup", { action: "preview", name: x.name })
                }
              >
                Verify & preview
              </button>
            </div>
          ))}
          {result?.digest && !result.database && (
            <button
              disabled={busy}
              onClick={() =>
                confirm(
                  "Create a separate unencrypted database in the recovery directory? Protect it before use.",
                ) &&
                run("backup", {
                  action: "restore",
                  digest: result.digest,
                  name: result.source,
                })
              }
            >
              Restore to new database
            </button>
          )}
          {result?.database && (
            <p>
              Recovery copy created. Stop the service before selecting this file
              with SUD_DB. The active database has not changed.
            </p>
          )}
          <div className="bar">
            <label>
              Keep newest{" "}
              <input
                type="number"
                min={1}
                max={1000}
                value={keep}
                onChange={(e) => K(+e.target.value)}
              />
            </label>
            <button
              disabled={
                busy || !d.backupReady || keep < 1 || keep >= d.archives.length
              }
              onClick={() =>
                confirm(
                  "Permanently delete " +
                    (d.archives.length - keep) +
                    " older archives?",
                ) && run("backup", { action: "prune", keep })
              }
            >
              Apply retention
            </button>
          </div>
        </section>
      ) : (
        <section>
          <h2>
            <ShieldCheck />
            {kind === "license"
              ? "Offline entitlement verification"
              : "Offline package verification"}
          </h2>
          <p>
            {kind === "license"
              ? "Development mode · Community, Professional, Enterprise and Academic policies are advisory. Verification preserves access to all existing records."
              : "Manual updates only. Verify a signed manifest and package before reviewing release notes. Create a backup before installation. No installer runs here."}
          </p>
          <p>
            <Lock size={14} />{" "}
            {ready
              ? "Ed25519 trust anchor configured"
              : "Configure SUD_" +
                kind.toUpperCase() +
                "_PUBLIC before launch."}
          </p>
          <form
            onChange={() => {
              set(null);
              E("");
            }}
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              B(true);
              set(null);
              E("");
              try {
                const signed = f.get("manifest") as File;
                if (signed.size > 16000) throw Error();
                const { payload, signature } = JSON.parse(await signed.text());
                let packageHash = "";
                if (kind === "update") {
                  const pkg = f.get("package") as File;
                  if (!pkg.size || pkg.size > 256 * 1024 ** 2) throw Error();
                  packageHash = Array.from(
                    new Uint8Array(
                      await crypto.subtle.digest(
                        "SHA-256",
                        await pkg.arrayBuffer(),
                      ),
                    ),
                    (b) => b.toString(16).padStart(2, "0"),
                  ).join("");
                }
                await run("verify", { kind, payload, signature, packageHash });
              } catch {
                E("Check the signed JSON file and package size.");
              } finally {
                B(false);
              }
            }}
          >
            <label>
              Signed JSON{" "}
              <input
                disabled={busy}
                required
                type="file"
                name="manifest"
                accept=".json"
              />
            </label>
            {kind === "update" && (
              <label>
                Package (maximum 256 MiB){" "}
                <input disabled={busy} type="file" name="package" required />
              </label>
            )}
            <button className="primary" disabled={busy || !ready}>
              Verify {kind}
            </button>
          </form>
        </section>
      )}
      {error && <p role="alert">{error}</p>}
      {result && (
        <section>
          <h2>Operation result</h2>
          <pre>{JSON.stringify(result, null, 2)}</pre>
        </section>
      )}
    </div>
  );
}
