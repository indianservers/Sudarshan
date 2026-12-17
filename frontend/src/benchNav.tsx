import { production } from "./mode";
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
import {
  Radar,
  ShieldAlert,
  ScanEye,
  ClipboardList,
  Map,
  History,
  ShieldCheck as Check,
  SquareCode,
  ChartNetwork,
  ClipboardCheck,
} from "lucide-react";
import { labOnly } from "./mode";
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
      <small>Intelligence</small>
      {[
        [32, 51],
        [33, 34],
        [35, 36, 37],
        [38, 50],
        [39],
        [40, 41, 42, 43],
        [44],
        [45, 46],
        [47, 49],
        [48],
      ].map((g, i) => {
        if (labOnly(g[0])) return null;
        const Icon = [
          Radar,
          ClipboardList,
          ChartNetwork,
          History,
          ScanEye,
          SquareCode,
          Check,
          ShieldAlert,
          Map,
          ClipboardCheck,
        ][i];
        return (
          <button
            key={i}
            title={names[g[0]]}
            className={g.includes(page) ? "active" : ""}
            onClick={() => go(g[0])}
          >
            <Icon />
            {i === 0 ? "Intelligence" : i === 5 ? "Local reviews" : names[g[0]]}
          </button>
        );
      })}
      <small>Workbench</small>
      {groups.map((g, i) => {
        if (production && labOnly(g[0])) return null;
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
