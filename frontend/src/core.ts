import { createContext, useContext, useState } from "react";
import { create } from "zustand";
export const Context = createContext<any>(null),
  useApp = () => useContext(Context);
export const notice = create<{ message: string }>(() => ({ message: "" }));
let timer: number;
export function toast(message: string) {
  notice.setState({ message });
  clearTimeout(timer);
  timer = window.setTimeout(() => notice.setState({ message: "" }), 3600);
}
if (location.hash) {
  sessionStorage.keyToken = location.hash.slice(1);
  history.replaceState(null, "", "/");
}
export async function api(
  path: string,
  body?: any,
  method = body ? "POST" : "GET",
) {
  const r = await fetch("/api/" + path, {
    method,
    headers: {
      Authorization: "Bearer " + sessionStorage.keyToken,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  if (!r.ok) {
    let msg =
      r.status === 403
        ? "Access denied. Check authorization, scope and application mode."
        : r.status === 401
          ? "Open the workspace from the local launcher."
          : r.status === 409
            ? "Check active jobs, site ownership and remaining projects."
            : "Could not complete request. Check the supplied values.";
    toast(msg);
    throw Error(msg);
  }
  return r.json();
}
export function pref(k: string, initial: any): [any, (value: any) => void] {
  const [v, set] = useState(
    () => JSON.parse(localStorage.getItem(k) ?? "null") ?? initial,
  );
  return [
    v,
    (x: any) => {
      localStorage.setItem(k, JSON.stringify(x));
      set(x);
    },
  ];
}
export const fmt = (n: number) => n.toLocaleString("en-US"),
  time = (t: number) => new Date(t * 1000).toISOString().slice(11, 19),
  date = (t: number) =>
    new Date(t * 1000).toISOString().slice(0, 19).replace("T", " ");
export function download(name: string, value: any) {
  let a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([
      typeof value === "string" ? value : JSON.stringify(value, null, 2),
    ]),
  );
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
export const names = [
  "Overview",
  "Projects",
  "Target Scope",
  "HTTP Inspector",
  "Traffic History",
  "Site Explorer",
  "Request Inspector",
  "WebSocket Inspector",
  "Activity Logs",
  "Settings",
  "Setup wizard",
  "Select project",
  "Request Studio",
  "Request Collections",
  "Request History",
  "Astra Test Lab",
  "Astra Test Results",
  "Astra Test Analytics",
  "Decoder Studio",
  "Diff Intelligence",
  "Token Analyzer",
  "Session Manager",
  "API Studio",
  "WebSocket Studio",
  "Evidence Studio",
  "Finding Details",
  "Security Toolbox",
  "Workflow Designer",
  "Workflow Monitor",
  "Unified Logger",
  "HTTPS Lab",
  "Traffic Analyzer",
  "Security Intelligence",
  "New Assessment",
  "Assessment Profiles",
  "Drishti Discovery",
  "Website Map",
  "Endpoint Coverage",
  "Assessment Monitor",
  "Passive Intelligence",
  "API Security",
  "JavaScript Analyzer",
  "TLS Inspector",
  "Dependency Intelligence",
  "Rule Studio",
  "Vulnerability Center",
  "Finding Workspace",
  "Coverage Map",
  "Remediation Center",
  "Compare Assessments",
  "Assessment History",
  "Assessment Summary",
  "Divya Astra AI Copilot",
  "AI Traffic Intelligence",
  "Anomaly Intelligence",
  "Model Training and Evaluation",
  "AI Finding Analyst",
  "AI Remediation Engineer",
  "Natural Language Search",
  "Security Knowledge Library",
  "Knowledge Document Viewer",
  "Local Model Manager",
  "Cloud Provider Configuration",
  "AI Usage Dashboard",
  "AI Governance Center",
  "Intelligent Workflow Designer",
  "Extension Marketplace",
  "Installed Extensions",
  "Extension Permission Inspector",
  "MCP Gateway Management",
  "Developer Integration Hub",
  "AI Report Generator",
  "Enterprise login",
  "Organization selector",
  "Enterprise Command Center",
  "Workspace management",
  "Team management",
  "Role and permission management",
  "Finding collaboration workspace",
  "Remediation task board",
  "Professional Report Designer",
  "Report preview",
  "Assessment calendar",
  "Schedule configuration",
  "Distributed worker dashboard",
  "Worker details",
  "CI/CD Integration Hub",
  "Developer API portal",
  "Compliance Center",
  "Control details",
  "Notification Center",
  "License Manager",
  "Backup and Restore",
  "System diagnostics",
  "Application updates",
  "Training Academy",
  "Instructor dashboard",
  "Enterprise settings",
  "About Sudarshana",
  "Installation and first-run wizard",
  "Review Organizer",
  "Message Inspector",
  "Sequence Lab",
  "Workspace preferences",
  "Intercept Review",
];
export const initial = {
  q: "",
  method: "",
  status: "",
  host: "",
  hours: 24,
  page: 0,
  star: false,
  path: "",
  minimum: 0,
  mime: "",
};
