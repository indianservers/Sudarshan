import { useMemo, useState, useRef, useLayoutEffect } from "react";
import { byteRows, maxBytes } from "./byteRows";
import { toast } from "./core";
export default function ByteView({
  a,
  b,
  close,
}: {
  a: string;
  b: string;
  close: () => void;
}) {
  const [inputs, set] = useState(() =>
    [a, b].map((s) => ({
      name: "UTF-8 text",
      data: new TextEncoder().encode(s),
    })),
  );
  const result = useMemo(
    () => byteRows(inputs[0].data, inputs[1].data),
    [inputs],
  );
  const [index, choose] = useState(-1),
    [page, flip] = useState(0);
  const grid = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = grid.current,
      active = el?.querySelector<HTMLElement>('[aria-current="true"]');
    if (el && active) el.scrollTop = active.offsetTop - el.clientHeight / 2;
  }, [index, page]);
  const count = result?.changes.length || 0;
  function jump(dir: number) {
    if (!result || !count) return;
    const n = ((index < 0 && dir < 0 ? 0 : index) + dir + count) % count;
    choose(n);
    flip(Math.floor(result.changes[n] / 32));
  }
  return (
    <section>
      <div className="bar">
        <h2>Byte comparison</h2>
        <div className="spacer" />
        <button onClick={close}>Return to text</button>
      </div>
      <p>
        Hex offsets · 8 bytes per row · ASCII preview. Local files stay in this
        view and are discarded on return.
      </p>
      <div className="utPair">
        {inputs.map(({ name, data }, i) => (
          <div key={i}>
            <h2>
              {i ? "Revised" : "Original"} · {data.length} B
            </h2>
            <input
              type="file"
              aria-label={i ? "Revised binary" : "Original binary"}
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                e.target.value = "";
                if (file.size > maxBytes)
                  return toast("Maximum binary file 128 KiB");
                try {
                  const data = new Uint8Array(await file.arrayBuffer());
                  set((prev) =>
                    prev.map((v, k) =>
                      i === k ? { name: file.name, data } : v,
                    ),
                  );
                  choose(-1);
                  flip(0);
                } catch {
                  toast("File unavailable");
                }
              }}
            />
            <p>{name}</p>
          </div>
        ))}
      </div>
      {!result ? (
        <p>
          Input or edit limit reached. Compare smaller samples up to 128 KiB.
        </p>
      ) : (
        <>
          <div className="bar">
            <strong aria-live="polite">
              {count
                ? index < 0
                  ? count + " changes"
                  : "Change " + (index + 1) + " of " + count
                : "Identical bytes"}
            </strong>
            <button disabled={!count} onClick={() => jump(-1)}>
              Previous change
            </button>
            <button disabled={!count} onClick={() => jump(1)}>
              Next change
            </button>
            <div className="spacer" />
            <button disabled={!page} onClick={() => flip(page - 1)}>
              Previous page
            </button>
            {page + 1} / {Math.max(1, Math.ceil(result.rows.length / 32))}
            <button
              disabled={(page + 1) * 32 >= result.rows.length}
              onClick={() => flip(page + 1)}
            >
              Next page
            </button>
          </div>
          <div ref={grid} className="byteGrid" key={page + "-" + index}>
            {result.rows.slice(page * 32, page * 32 + 32).map((x, i) => (
              <div
                key={i}
                className={x.change ? "byteChanged" : ""}
                aria-current={x.change > 0 && x.change === index + 1}
              >
                <span>{x.left}</span>
                <span>{x.right}</span>
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
