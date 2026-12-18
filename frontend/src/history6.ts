// Page exports are suitable for sharing counts and timings without route identifiers.
export function exportRows(rows: any[]) {
  return rows.map(
    ({ t, method, status, ms, size, scheme, source, protocol }) => ({
      t,
      method,
      status,
      ms,
      size,
      scheme,
      source,
      protocol: protocol ?? "",
    }),
  );
}
