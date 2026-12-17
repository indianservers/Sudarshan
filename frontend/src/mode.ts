export let mode = "unknown";
export let production = true;
export function configure(value: string) {
  if (!["production", "demo", "test"].includes(value))
    throw Error("Unknown mode");
  mode = value;
  production = mode === "production";
}
export function labOnly(page: number) {
  return (
    production &&
    [7, 12, 13, 14, 15, 16, 17, 21, 22, 23, 27, 28, 30, 44].includes(page)
  );
}
