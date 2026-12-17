import { SlidersHorizontal } from "lucide-react";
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
      <small>Review tools</small>
      {[Files, Braces, ChartColumn, SlidersHorizontal].map((Icon, i) => (
        <button
          key={i}
          title={names[100 + i]}
          className={page === 100 + i ? "active" : ""}
          onClick={() => go(100 + i)}
        >
          <Icon />
          {names[100 + i]}
        </button>
      ))}
      <small>Enterprise</small>
      {[
        [74, 75, "Command Center"],
        [76, 77, "People & roles"],
        [78, 79, "Remediation"],
        [80, 81, "Report studio"],
        [82, 85, "Operations"],
        [86, 87, "Integrations"],
        [88, 89, "Compliance"],
        [90, 90, "Notifications"],
        [91, 94, "System"],
        [95, 96, "Academy"],
        [97, 99, "Administration"],
      ].map(([n, end, label]: any, i) => {
        const Icon = [
          ChartColumn,
          KeyRound,
          ClipboardCheck,
          Files,
          Workflow,
          Boxes,
          ShieldCheck,
          RadioTower,
          Wrench,
          Map,
          SlidersHorizontal,
        ][i];
        return (
          <button
            key={n}
            title={names[n]}
            className={page >= n && page <= end ? "active" : ""}
            onClick={() => go(n)}
          >
            <Icon />
            {label}
          </button>
        );
      })}
      <small>Divya Astra</small>
      {[
        [52, 52, "AI Copilot"],
        [53, 55, "Traffic intelligence"],
        [56, 58, "Analyst tools"],
        [59, 60, "Knowledge library"],
        [61, 64, "Models & governance"],
        [65, 65, "AI workflows"],
        [66, 70, "Extensions & MCP"],
        [71, 71, "AI reports"],
      ].map(([n, end, title]: any, i) => {
        const Icon = [
          ScanEye,
          ChartColumn,
          ShieldAlert,
          Files,
          SlidersHorizontal,
          Workflow,
          Boxes,
          ClipboardCheck,
        ][i];
        return (
          <button
            key={n}
            title={names[n]}
            className={page >= n && page <= end ? "active" : ""}
            onClick={() => go(n)}
          >
            <Icon />
            {title}
          </button>
        );
      })}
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
