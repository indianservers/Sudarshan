import { production } from "./mode";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api, useApp, toast } from "./core";
export default function BrowserControl() {
  const { p, go } = useApp();
  const [host, setHost] = useState("");
  const [ca, setCA] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const hosts = Array.from(
    new Set<string>(
      p.rules
        .filter(
          (r: any) =>
            ["http", "https"].includes(r.scheme) &&
            ["127.0.0.1", "localhost"].includes(r.host.toLowerCase()) &&
            r.port !== Number(location.port) &&
            r.path === "/" &&
            r.state === "Approved",
        )
        .map(
          (r: any) => new URL(r.scheme + "://" + r.host + ":" + r.port).origin,
        ),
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
  const demo =
    !production &&
    target?.startsWith("https://") &&
    new URL(target).port === "8880";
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
        if (!demo && ca && target.startsWith("https://")) {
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
        await api(endpoint, { host: target, certificate });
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
          {data.host} · {data.state} · {data.count} requests
        </small>
      ) : (
        <>
          {hosts.length > 0 && (
            <select
              aria-label="Browser site"
              value={target}
              onChange={(e) => {
                setCA(null);
                setHost(e.target.value);
              }}
            >
              {hosts.map((h) => (
                <option key={h}>{h}</option>
              ))}
            </select>
          )}
          {demo && (
            <small title="Temporary certificate and Firefox profile. Sends two sample POST requests.">
              HTTPS lab · Automatic certificate
            </small>
          )}
          {!demo && target?.startsWith("https://") && (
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
        title="Isolated browser · Local navigation, AJAX and POST metadata. No bodies or cookies stored."
        disabled={!data || busy}
        onClick={toggle}
      >
        {data?.active
          ? "Close Browser"
          : target
            ? "Open Browser"
            : "Set local scope"}
      </button>
    </div>
  );
}
