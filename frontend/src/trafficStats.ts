type Bucket = { name: number; value: number };

export function trafficStats(codes: Bucket[], latencies: Bucket[]) {
  const count = (code: number) =>
    codes.find(b => Number(b.name) === code)?.value ?? 0;
  const times = latencies.filter(b => Number.isFinite(b.name) && b.name >= 0)
    .sort((a, b) => a.name - b.name);
  let rank = Math.ceil(times.reduce((n, b) => n + b.value, 0) * 0.95);
  const p95 = times.find(b => (rank -= b.value) <= 0)?.name;
  return { client: count(4), server: count(5), p95 };
}
