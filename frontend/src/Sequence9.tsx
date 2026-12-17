import { useState, useMemo } from "react";
import { download } from "./core";
import { readPattern, summarizePattern, statsCSV } from "./sequenceStats";
import "./sequence9.css";

export default function Sequence9() {
  const [text, put] = useState(""),
    [first, start] = useState(1),
    [last, end] = useState(0),
    [lag, setLag] = useState(1);
  function load(s: string) {
    put(s);
    start(1);
    end(s.split(/\r?\n/).filter(Boolean).length);
    setLag(1);
  }
  const result = useMemo(() => {
    try {
      return { stats: summarizePattern(readPattern(text), first, last, lag) };
    } catch (error) {
      return { error: (error as Error).message };
    }
  }, [text, first, last, lag]);
  const stats = result.stats;
  return (
    <div className="seq9">
      <div className="bar">
        <h1>Sequence Lab</h1>
        <div className="spacer" />
        <button
          disabled={!stats}
          onClick={() =>
            stats &&
            download(
              "sequence-statistics.csv",
              statsCSV(stats, first, last, lag),
            )
          }
        >
          Export statistics
        </button>
      </div>
      <section>
        <h2>Ordered test samples</h2>
        <p>
          Use synthetic binary rows only. Paste one fixed-width observation per
          line, oldest first. Blank lines are ignored. Data stays in this tab.
        </p>
        <textarea
          spellCheck={false}
          aria-label="Synthetic binary rows"
          value={text}
          maxLength={131072}
          placeholder={"0011\n0110\n1001\n1100"}
          onChange={(e) => load(e.target.value)}
        />
        <div className="bar">
          <button
            className="primary"
            onClick={() =>
              load(
                Array.from({ length: 32 }, (_, i) =>
                  i.toString(2).padStart(8, "0"),
                ).join("\n"),
              )
            }
          >
            Load test pattern
          </button>
          <button onClick={() => load("")}>Clear</button>
          <div className="spacer" />
          <label>
            First row{" "}
            <input
              type="number"
              min={1}
              value={first || ""}
              onChange={(e) => start(+e.target.value)}
            />
          </label>
          <label>
            Last row{" "}
            <input
              type="number"
              min={4}
              value={last || ""}
              onChange={(e) => end(+e.target.value)}
            />
          </label>
          <label>
            Lag{" "}
            <input
              type="number"
              min={1}
              value={lag || ""}
              onChange={(e) => setLag(+e.target.value)}
            />
          </label>
        </div>
        {!stats && <p role="status">{result.error}</p>}
      </section>
      {stats && (
        <section>
          <h2>Bit balance</h2>
          <p>
            {last - first + 1} rows · {stats.length} positions, numbered from
            the left · Entries show observed patterns only. These statistics
            cannot establish randomness.
          </p>
          <div className="seqTable">
            <table>
              <thead>
                <tr>
                  {[
                    "Bit",
                    "Ones",
                    "Runs",
                    "Longest",
                    "00",
                    "01",
                    "10",
                    "11",
                    "Lag " + lag + " r",
                    "Drift (pp)",
                  ].map((k) => (
                    <th key={k}>{k}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {stats.map((r) => (
                  <tr key={r.bit}>
                    <td>{r.bit}</td>
                    <td>
                      <span className="seqRate">
                        <i style={{ width: r.rate + "%" }} />
                      </span>
                      {r.rate.toFixed(1)}%
                    </td>
                    <td>{r.runs}</td>
                    <td>{r.longest}</td>
                    {r.pairs.map((x, i) => (
                      <td key={i}>{x}</td>
                    ))}
                    <td>{r.correlation?.toFixed(3) ?? "N/A"}</td>
                    <td>{r.drift.toFixed(1)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p>
            Runs count consecutive groups of identical bits down each column.
            Longest gives the maximum group length. The four pair counts
            summarize adjacent rows, independent of lag.
          </p>
          <p>
            Pearson r compares each column with itself shifted by the selected
            number of rows. N/A means at least one side is constant. Drift is
            the change in the percentage of ones from the first half to the
            second, which includes any extra row.
          </p>
        </section>
      )}
    </div>
  );
}
