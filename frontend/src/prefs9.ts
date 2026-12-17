import { names } from "./core";
import { labOnly } from "./mode";
export type Config9 = {
  favorites: number[];
  keys: (number | null)[];
  home: number | null;
  scale: number;
};
export const defaults9: Config9 = {
  favorites: [],
  keys: Array(9).fill(null),
  home: null,
  scale: 100,
};
export const usable9 = (n: unknown): n is number =>
  typeof n === "number" &&
  Number.isInteger(n) &&
  n >= 0 &&
  n < names.length &&
  !labOnly(n);
export function transfer9(raw: string): Config9 {
  const x = JSON.parse(raw);
  if (
    !x ||
    x.version !== 1 ||
    !Array.isArray(x.favorites) ||
    x.favorites.length > 8 ||
    !x.favorites.every(usable9) ||
    new Set(x.favorites).size !== x.favorites.length ||
    !Array.isArray(x.keys) ||
    x.keys.length !== 9 ||
    !x.keys.every((n: unknown) => n === null || usable9(n)) ||
    !(x.home === null || usable9(x.home)) ||
    ![90, 100, 110, 120].includes(x.scale)
  )
    throw Error("Unsupported preferences or unavailable tools");
  return { favorites: x.favorites, keys: x.keys, home: x.home, scale: x.scale };
}
