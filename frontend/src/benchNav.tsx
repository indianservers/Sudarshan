import {
  Send,
  FlaskConical,
  Braces,
  GitCompare,
  ChartColumn,
  KeyRound,
  Boxes,
  RadioTower,
  Files,
  Wrench,
  Workflow,
  Logs,
  ShieldCheck,
} from "lucide-react";
import { names } from "./core";
export const groups = [
  [12, 13, 14],
  [15, 16, 17],
  [18],
  [19],
  [20],
  [21],
  [22],
  [23],
  [24, 25],
  [26],
  [27, 28],
  [29],
  [30],
];
const icons = [
  Send,
  FlaskConical,
  Braces,
  GitCompare,
  ChartColumn,
  KeyRound,
  Boxes,
  RadioTower,
  Files,
  Wrench,
  Workflow,
  Logs,
  ShieldCheck,
];
export function WorkbenchNav({ go, page }: any) {
  return (
    <>
      <small>Workbench</small>
      {groups.map((g, i) => {
        let Icon = icons[i];
        return (
          <button
            key={i}
            title={names[g[0]]}
            onClick={() => go(g[0])}
            className={g.includes(page) ? "active" : ""}
          >
            <Icon />
            {names[g[0]]}
          </button>
        );
      })}
    </>
  );
}
