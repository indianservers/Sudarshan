type Item = {
  due?: string;
  reviewer?: string;
  status?: string;
  synthetic?: boolean;
};
export const windows = [
  "Overdue",
  "Due today",
  "Next 7 days",
  "Later",
  "No date",
  "Invalid date",
] as const;
export const queues = [...windows, "Unassigned", "Retest required"] as const;

export function localDay(now = new Date()) {
  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("-");
}

export function deadline(due: string | undefined, today: string) {
  if (!due) return "No date";
  const time = Date.parse(due);
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(due) ||
    !Number.isFinite(time) ||
    new Date(time).toISOString().slice(0, 10) !== due
  )
    return "Invalid date";
  const days = (time - Date.parse(today)) / 86400000;
  return days < 0
    ? "Overdue"
    : days === 0
      ? "Due today"
      : days <= 7
        ? "Next 7 days"
        : "Later";
}

export function matchesQueue(row: Item, queue: string, today: string) {
  if (!queue) return true;
  if (queue === "Unassigned") return !row.reviewer?.trim();
  if (queue === "Retest required") return row.status === "Retest Required";
  return deadline(row.due, today) === queue;
}

export function summaryCsv(rows: Item[], today: string) {
  const lines = [
    "Local date,Scope,Deadline,Open,Unassigned,Retest required,Synthetic",
  ];
  for (const label of [...windows, "Total"]) {
    const group =
      label === "Total"
        ? rows
        : rows.filter((row) => matchesQueue(row, label, today));
    lines.push(
      [
        today,
        "Filtered remediation view",
        label,
        group.length,
        group.filter((row) => !row.reviewer?.trim()).length,
        group.filter((row) => row.status === "Retest Required").length,
        group.filter((row) => row.synthetic).length,
      ].join(","),
    );
  }
  return lines.join("\r\n") + "\r\n";
}
