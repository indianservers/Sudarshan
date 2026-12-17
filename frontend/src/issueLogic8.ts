type Edit = { status: string; reviewer: string; due: string; reason: string };
export function reviewBatch(rows: any[], edit: Edit) {
  const patch = Object.fromEntries(
    Object.entries(edit)
      .map(([k, v]) => [k, v.trim()])
      .filter(([, v]) => v),
  );
  if (!patch.reason) return [];
  return rows
    .filter((row) =>
      Object.entries(patch).some(([k, v]) => k !== "reason" && row[k] !== v),
    )
    .map((row) => ({ id: row.id, patch }));
}
export function activity(rows: any[]) {
  return rows
    .flatMap((row) =>
      (row.history || []).map((h: any) => ({
        id: row.id,
        title: row.title,
        t: h.t,
        event: h.event,
        status: h.status,
        severity: h.severity,
        reason: h.reason || "",
      })),
    )
    .sort((a, b) => b.t - a.t);
}
