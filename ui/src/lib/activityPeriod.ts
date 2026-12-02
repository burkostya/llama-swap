export const periodLabels = {
  all: "All time",
  hour: "Last hour",
  day: "Last 24 hours",
  week: "Last 7 days",
  custom: "Custom",
} as const;

export type ActivityPeriod =
  | { kind: "all" | "hour" | "day" | "week" }
  | { kind: "custom"; start: string; end: string };

export function periodBounds(period: ActivityPeriod, now = Date.now()): { start?: string; end?: string } {
  if (period.kind === "all") return {};
  if (period.kind === "custom") return { start: period.start, end: period.end };
  const hours = { hour: 1, day: 24, week: 168 }[period.kind];
  return { start: new Date(now - hours * 3600000).toISOString(), end: new Date(now).toISOString() };
}
