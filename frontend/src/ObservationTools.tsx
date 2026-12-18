import { useState } from "react";
import { api, download, toast } from "./core";

import { postFlag } from "./historyCount";
function reduceEntry(entry: any) {
  const { request, response } = entry;
  const url = new URL(request.url);
  if (
    !/^https?:$/.test(url.protocol) ||
    url.username ||
    url.password ||
    /%|\\|\/\.\.?(?:\/|$)/.test(request.url.split(/[?#]/)[0])
  )
    throw Error();
  const headers = response.headers.flatMap(({ name, value }: any) => {
    const key = name.toLowerCase();
    if (key === "set-cookie")
      return [
        [
          key,
          "omitted=" +
            value
              .split(";")
              .slice(1)
              .map((s: string) => ";" + s.trim())
              .join(""),
        ],
      ];
    if (
      !/^(content-security-policy|x-frame-options|x-content-type-options|referrer-policy|permissions-policy|strict-transport-security|server|x-powered-by|cache-control|access-control-allow-origin|location|deprecation|sunset|content-type)$/.test(
        key,
      )
    )
      return [];
    return [
      [
        key,
        value.replace(/'nonce-[^']*'/g, "'nonce-omitted'").split(/[?#]/)[0],
      ],
    ];
  });
  const version = String(response.httpVersion ?? "").toLowerCase();
  const protocol: Record<string, string> = {
    "http/1.0": "HTTP/1.0",
    "http/1.1": "HTTP/1.1",
    "http/2": "HTTP/2",
    "http/2.0": "HTTP/2",
    "http/3": "HTTP/3",
    h2: "h2",
    h3: "h3",
  };
  return {
    numericId:
      request.method === "POST" ? postFlag(request.postData) : undefined,
    protocol: Object.hasOwn(protocol, version) ? protocol[version] : "",
    requestHeaders: (request.headers ?? []).flatMap(({ name, value }: any) => {
      const key = name.toLowerCase();
      if (
        (key === "sec-fetch-site" &&
          /^(same-origin|same-site|cross-site|none)$/i.test(value)) ||
        (key === "sec-fetch-mode" &&
          /^(navigate|cors|no-cors|same-origin|websocket)$/i.test(value)) ||
        (key === "content-type" &&
          /^(application\/(json|xml|soap\+xml|x-www-form-urlencoded)|text\/(plain|xml))(; *charset=utf-8)?$/i.test(
            value,
          ))
      )
        return [[key, value]];
      return [];
    }),
    host: url.host,
    path: url.pathname,
    scheme: url.protocol.slice(0, -1),
    method: request.method,
    status: response.status,
    ms: Math.round(entry.time),
    size: response.content.size,
    mime: response.content.mimeType.split(";")[0].trim().toLowerCase(),
    captured: entry.startedDateTime,
    headers,
  };
}

export function ObservationTools({ projectId }: { projectId: string }) {
  const [pending, setPending] = useState(false);
  async function intake(file: File) {
    setPending(true);
    try {
      if (file.size > 10000000) throw Error();
      const records = JSON.parse(await file.text()).log.entries.map(
        reduceEntry,
      );
      const body = { records, authorized: true, completeHeaders: true };
      if (
        !records.length ||
        records.length > 100 ||
        new Blob([JSON.stringify(body)]).size > 65536
      )
        throw Error();
      if (
        !window.confirm(
          "Import " +
            records.length +
            " records from " +
            Array.from(new Set(records.map((r: any) => r.host))).join(", ") +
            "? Confirm this is an authorized capture with complete response headers and no sensitive paths. Only use genuine captures in production. This computes built-in policy checks locally and stores selected standardized headers and metadata including a numeric ID indicator for supported POST requests, without bodies.",
        )
      )
        return;
      const ids = await api(projectId + "/observations", body);
      toast(
        ids.length + " imported. Choose Stored HTTP traffic in New Assessment.",
      );
    } catch {
      toast(
        "Import rejected. Check scope, timestamps, MIME and headers. Limit 100 entries and 64 KiB reduced data.",
      );
    } finally {
      setPending(false);
    }
  }
  async function report() {
    const { assessments } = await api(projectId + "/assess");
    const run = assessments.find(
      (a: any) => a.finished && a.state === "Completed",
    );
    if (!run) return toast("Complete an assessment to export its report.");
    download(
      "assessment-" + run.id + ".json",
      await api(projectId + "/reports/" + run.id),
    );
  }
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 10,
        flexWrap: "wrap",
        marginBottom: 8,
      }}
    >
      <input
        hidden
        id="har-source"
        type="file"
        accept=".har,.json"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void intake(file);
        }}
      />
      <button
        disabled={pending}
        onClick={() => document.getElementById("har-source")?.click()}
      >
        Import HAR metadata
      </button>
      <button onClick={report}>Latest assessment report</button>
      <small>Offline · Selected headers and timing · No live proxy</small>
    </div>
  );
}
