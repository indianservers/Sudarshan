import { checked, transform, steps } from "./toolLogic";
export type Stage = { name: string; enabled: boolean };
export const stage = (name: string): Stage => ({ name, enabled: true });
export function readRecipe(raw: string): Stage[] {
  if (raw.length > 4096) throw Error("Invalid recipe");
  const v = JSON.parse(raw);
  if (
    v.version !== 1 ||
    !Array.isArray(v.steps) ||
    v.steps.length < 1 ||
    v.steps.length > 10
  )
    throw Error("Invalid recipe");
  return v.steps.map(({ name, enabled }: Stage) => {
    if (!steps.includes(name) || typeof enabled !== "boolean")
      throw Error("Invalid step");
    return { name, enabled };
  });
}
export async function trace(text: string, list: Stage[]) {
  let value = checked(text);
  const outputs: string[] = [];
  for (const s of list) {
    try {
      if (s.enabled) value = checked(await transform(s.name, value));
      outputs.push(value);
    } catch {
      return {
        outputs,
        error:
          "Step " + (outputs.length + 1) + " failed. Check the input and size.",
      };
    }
  }
  return { outputs, error: "" };
}
