import { production } from "./mode";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api, useApp, toast } from "./core";
export default function BrowserControl() {
  const { p, go } = useApp();
  const [host, setHost] = useState("");
  const [ca, setCA] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [labTarget, setLabTarget] = useState("");
  const hosts = Array.from(
    new Set<string>(
      p.rules.flatMap((r: any) => {
        if (
          !["http", "https"].includes(r.scheme) ||
          r.state !== "Approved" ||
          [8765, 8766, 8767, Number(location.port)].includes(Number(r.port))
        )
          return [];
        try {
          const u = new URL(r.scheme + "://" + r.host + ":" + r.port);
          if (u.hostname !== r.host.toLowerCase()) return [];
          const local = ["127.0.0.1", "localhost"].includes(u.hostname);
          return [local && r.path === "/" ? u.origin : u.origin + r.path];
        } catch {
          return [];
        }
      }),
    ),
  );
  const endpoint = p.id + "/browser";
  const { data, refetch, isError } = useQuery({
    queryKey: [p.id, "browser"],
    queryFn: () => api(endpoint),
    retry: false,
    refetchInterval: (q) => (q.state.data?.active ? 1500 : false),
  });
  const target = hosts.includes(host) ? host : hosts[0];
  const performance = !!target && new URL(target).origin !== target;
  const canDemo =
    !performance &&
    !production &&
    target?.startsWith("https://") &&
    new URL(target).port === "8880";
  const demo = !!canDemo && labTarget === target;
  async function toggle() {
    if (!data?.active && !target) {
      go(2);
      return;
    }
    setBusy(true);
    try {
      if (data?.active) await api(endpoint, undefined, "DELETE");
      else {
        let certificate = "";
        if (!performance && !demo && ca && target.startsWith("https://")) {
          if (ca.size > 16384) {
            toast("Choose a PEM CA under 16 KB.");
            return;
          }
          certificate = await ca.text();
          if (
            !/^-----BEGIN CERTIFICATE-----[a-z0-9+/=\r\n]+-----END CERTIFICATE-----$/i.test(
              certificate.trim(),
            )
          ) {
            toast("Choose one public PEM certificate only.");
            return;
          }
        }
        const url = new URL(target);
        await api(endpoint, {
          host: url.origin,
          path: url.pathname,
          performance,
          demo,
          certificate,
        });
        setLabTarget("");
        setCA(null);
      }
      await refetch();
    } catch {
    } finally {
      setBusy(false);
    }
  }
  if (isError) return null;
  return (
    <div className="bar">
      {data?.active ? (
        <small>
          {data.host} · {data.state} · {data.count}{" "}
          {data.performance ? "page loads" : "requests"}
        </small>
      ) : (
        <>
          {hosts.length > 0 && (
            <select
              aria-label="Browser site"
              value={target}
              onChange={(e) => {
                setCA(null);
                setLabTarget("");
                setHost(e.target.value);
              }}
            >
              {hosts.map((h) => (
                <option key={h}>{h}</option>
              ))}
            </select>
          )}
          {performance && (
            <small>
              Page timings only · Open the link in the new browser window.
              Reports appear in Website history.
            </small>
          )}
          {canDemo && (
            <label>
              <input
                type="checkbox"
                checked={demo}
                onChange={(e) => {
                  setLabTarget(e.target.checked ? target : "");
                  setCA(null);
                }}
              />
              Use bundled HTTPS lab
            </label>
          )}
          {demo && (
            <small title="Temporary certificate and Firefox profile. Sends two sample POST requests.">
              HTTPS lab · Automatic certificate
            </small>
          )}
          {!performance && !demo && target?.startsWith("https://") && (
            <label title="Optional PEM CA with critical name constraints for this loopback host. Temporary Firefox profile only.">
              {ca ? "Firefox · " + ca.name : "Local CA (optional)"}
              <input
                key={target + Boolean(ca)}
                type="file"
                accept=".pem,.crt"
                aria-label="Local HTTPS CA"
                style={{ maxWidth: 120 }}
                onChange={(e) => setCA(e.target.files?.[0] || null)}
              />
              {ca && <button onClick={() => setCA(null)}>Clear CA</button>}
            </label>
          )}
          {data?.state === "launch failed" && (
            <small role="alert">
              Browser unavailable. Check browser installation and local CA
              constraints.
            </small>
          )}
        </>
      )}
      <button
        className="primary"
        title={
          performance
            ? "Temporary browser for approved page load timings"
            : "Local browser diagnostics. No response bodies or cookie values stored."
        }
        disabled={!data || busy}
        onClick={toggle}
      >
        {data?.active
          ? "Close Browser"
          : target
            ? performance
              ? "Open performance browser"
              : "Open Browser"
            : "Set local scope"}
      </button>
      {data?.count > 0 && (
        <button onClick={() => go(80)}>Website history</button>
      )}
    </div>
  );
}
