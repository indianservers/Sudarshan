import { useState, useRef } from "react";
import { inventory, matches } from "./inventory";
export function Inventory({ question }: { question: string }) {
  const [data, set] = useState<ReturnType<typeof inventory>>();
  const [error, fail] = useState(false);
  const version = useRef(0);
  const rows = matches(data?.rows ?? [], question);
  return (
    <div className="daAnswer">
      <b>Smart Parameter Inventory</b>
      <p>
        Choose an OpenAPI 3 JSON file up to 5 MB. Reviewed locally in this view.
        Only declared routes are included.
      </p>
      <input
        type="file"
        accept=".json"
        aria-label="OpenAPI inventory"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          const n = ++version.current;
          set(undefined);
          fail(false);
          try {
            if (file.size > 5000000) throw Error();
            const result = inventory(JSON.parse(await file.text()));
            if (n === version.current) set(result);
          } catch {
            if (n === version.current) fail(true);
          }
        }}
      />
      {error && (
        <p role="alert">
          Unable to read inventory. Check OpenAPI version, size and schema
          complexity.
        </p>
      )}
      <p>
        Filter by HTTP method, JSON, form, query, ID or a quoted field name.
        POST defaults to body fields. Other words are ignored.
      </p>
      {data && (
        <>
          <b>
            {new Set(rows.map((r) => r.path)).size} paths · {rows.length}{" "}
            declarations
          </b>
          {data.incomplete && (
            <p>
              Partial results. Some schemas were missing, too deep or
              unresolved.
            </p>
          )}
          <p>
            Plain ID candidates include numeric ID fields and unformatted
            strings. Actual values and access controls are unknown.
          </p>
          <div style={{ overflowX: "auto" }}>
            <table>
              <thead>
                <tr>
                  {["Method", "Path", "Source", "Field", "Type"].map((h) => (
                    <th key={h}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i}>
                    <td>{r.method}</td>
                    <td>{r.path}</td>
                    <td>{r.location}</td>
                    <td>{r.field}</td>
                    <td>{r.type}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
