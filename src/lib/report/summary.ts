import type { Check, ReportSummary } from "./types";

const ORDER = { red: 0, amber: 1, green: 2, unknown: 3 } as const;

export function summarize(checks: Check[]): ReportSummary {
  const count = (l: Check["level"]) => checks.filter((c) => c.level === l).length;
  const issues = [...checks]
    .filter((c) => c.level !== "unknown")
    .sort((a, b) => ORDER[a.level] - ORDER[b.level])
    .slice(0, 6)
    .map((c) => ({ level: c.level, text: `${c.title}: ${c.detail}` }));
  return { red: count("red"), amber: count("amber"), green: count("green"), unknown: count("unknown"), issues };
}
