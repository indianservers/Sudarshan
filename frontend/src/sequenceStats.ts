export function readPattern(raw: string) {
  if (raw.length > 131072) throw Error("Limit input to 131,072 characters.");
  const rows = raw.split(/\r?\n/).filter((x) => x.length > 0);
  if (rows.length < 4 || rows.length > 4096)
    throw Error("Enter 4 to 4,096 nonempty rows.");
  if (
    rows[0].length > 64 ||
    rows.some((x) => x.length !== rows[0].length || !/^[01]+$/.test(x))
  )
    throw Error("Use equal widths of 1 to 64 bits. Only 0 and 1 are accepted.");
  return rows;
}
export function summarizePattern(
  rows: string[],
  first: number,
  last: number,
  lag: number,
) {
  if (
    ![first, last, lag].every(Number.isInteger) ||
    first < 1 ||
    last > rows.length ||
    last - first < 3
  )
    throw Error("Choose a range of at least four rows within the sample.");
  const selected = rows.slice(first - 1, last),
    n = selected.length;
  if (lag < 1 || lag > n - 2) throw Error("Lag must leave at least two pairs.");
  return Array.from(selected[0], (_, i) => {
    const values = selected.map((x) => Number(x[i])),
      half = Math.floor(n / 2);
    let ones = 0,
      left = 0,
      longest = 0,
      run = 0,
      runs = 0,
      x = 0,
      y = 0,
      xy = 0;
    const pairs = [0, 0, 0, 0];
    values.forEach((v, k) => {
      ones += v;
      if (k < half) left += v;
      if (k) pairs[2 * values[k - 1] + v]++;
      if (values[k - 1] !== v) {
        runs++;
        run = 0;
      }
      longest = Math.max(longest, ++run);
      if (k >= lag) {
        const prior = values[k - lag];
        x += prior;
        y += v;
        xy += v * prior;
      }
    });
    const m = n - lag,
      den = Math.sqrt(x * (m - x) * y * (m - y));
    return {
      bit: i + 1,
      rate: (100 * ones) / n,
      runs,
      longest,
      pairs,
      correlation: den ? (m * xy - x * y) / den : null,
      drift: 100 * ((ones - left) / (n - half) - left / half),
    };
  });
}
export function statsCSV(
  stats: ReturnType<typeof summarizePattern>,
  first: number,
  last: number,
  lag: number,
) {
  return [
    "first,last,lag,bit,ones_percent,runs,longest_run,count_00,count_01,count_10,count_11,correlation,drift_pp",
    ...stats.map((r) =>
      [
        first,
        last,
        lag,
        r.bit,
        r.rate,
        r.runs,
        r.longest,
        ...r.pairs,
        r.correlation ?? "NA",
        r.drift,
      ].join(","),
    ),
  ].join("\r\n");
}
