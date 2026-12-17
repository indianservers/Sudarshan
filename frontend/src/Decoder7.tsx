import { useState } from "react";
import {
  parseHex,
  printHex,
  readBytes,
  smartLayers,
  textValue,
} from "./byteLayers";
import { toast } from "./core";
export default function Decoder7({
  text,
  apply,
}: {
  text: string;
  apply: (v: string) => void;
}) {
  return <Panel key={text} text={text} apply={apply} />;
}
function Panel({ text, apply }: { text: string; apply: (v: string) => void }) {
  const [layers, set] = useState<ReturnType<typeof smartLayers>>();
  const [hex, edit] = useState<string>();
  function open(binary: boolean) {
    try {
      if (binary) {
        edit(printHex(readBytes(text)));
        set(undefined);
      } else {
        set(smartLayers(text));
        edit(undefined);
      }
    } catch {
      toast("Input exceeds 128 KiB");
    }
  }
  let bytes: Uint8Array | undefined,
    issue = "";
  if (hex !== undefined)
    try {
      bytes = parseHex(hex);
    } catch (e) {
      issue = (e as Error).message;
    }
  const value = bytes ? textValue(bytes) : null;
  return (
    <div style={{ marginBlock: 12 }}>
      <div className="bar">
        <button disabled={!text} onClick={() => open(false)}>
          Smart decode
        </button>
        <button onClick={() => open(true)}>Edit hex</button>
        {(layers || hex !== undefined) && (
          <button
            onClick={() => {
              set(undefined);
              edit(undefined);
            }}
          >
            Dismiss
          </button>
        )}
      </div>
      {layers && (
        <div className="utMetric">
          <small>
            {layers.length
              ? "Suggested layers · inspect before applying"
              : "No supported text encoding detected"}
          </small>
          {layers.map(({ kind, value }, i) => (
            <div key={i} className="bar">
              <strong>
                {i + 1} · {kind}
              </strong>
              <code
                style={{
                  flex: 1,
                  overflowWrap: "anywhere",
                  whiteSpace: "pre-wrap",
                }}
              >
                {value.slice(0, 250)}
                {value.length > 250 ? "…" : ""}
              </code>
              <button onClick={() => apply(value)}>Use layer {i + 1}</button>
            </div>
          ))}
        </div>
      )}
      {hex !== undefined && (
        <div className="utMetric">
          <textarea
            aria-label="Hexadecimal bytes"
            className="short"
            spellCheck={false}
            value={hex}
            maxLength={524288}
            onChange={(e) => edit(e.target.value)}
          />
          <div className="bar">
            <small role="status">
              {issue ||
                bytes?.length +
                  " bytes · " +
                  (value === null ? "Invalid UTF-8" : "UTF-8")}
            </small>
            <button
              disabled={value === null}
              onClick={() => value !== null && apply(value)}
            >
              Apply UTF-8
            </button>
            <button
              disabled={!bytes?.length}
              onClick={() => {
                if (!bytes) return;
                const a = document.createElement("a");
                a.href = URL.createObjectURL(new Blob([new Uint8Array(bytes)]));
                a.download = "edited.bin";
                a.click();
                setTimeout(() => URL.revokeObjectURL(a.href), 1000);
              }}
            >
              Save bytes
            </button>
          </div>
          {value !== null && (
            <pre
              style={{
                whiteSpace: "pre-wrap",
                overflowWrap: "anywhere",
                maxHeight: 100,
                overflow: "auto",
              }}
            >
              {value.slice(0, 1024)}
              {value.length > 1024 ? "…" : ""}
            </pre>
          )}
        </div>
      )}
    </div>
  );
}
