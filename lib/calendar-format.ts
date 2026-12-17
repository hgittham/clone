// Pure helpers for turning Google Calendar events into daily entries.

export type GEvent = {
  id: string;
  status?: string;
  summary?: string;
  location?: string;
  start?: { date?: string; dateTime?: string };
  end?: { date?: string; dateTime?: string };
  attendees?: { self?: boolean; responseStatus?: string; displayName?: string }[];
  recurringEventId?: string;
};

export type DayEntry = { external_id: string; date: string; title: string; text: string };

export function eventsToDays(events: GEvent[]): DayEntry[] {
  const days = new Map<string, string[]>();
  for (const e of events) {
    if (e.status === "cancelled" || !e.summary?.trim()) continue;
    const me = e.attendees?.find((a) => a.self);
    if (me?.responseStatus === "declined") continue;
    const day = (e.start?.date ?? e.start?.dateTime ?? "").slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) continue;
    const time = e.start?.dateTime ? `${e.start.dateTime.slice(11, 16)}${e.end?.dateTime ? `–${e.end.dateTime.slice(11, 16)}` : ""}` : "All day";
    const others = (e.attendees ?? []).filter((a) => !a.self && a.responseStatus !== "declined").length;
    const line = `${time} ${e.summary.trim()}${e.location ? ` @ ${e.location.trim().slice(0, 80)}` : ""}${others ? ` (with ${others} other${others === 1 ? "" : "s"})` : ""}${e.recurringEventId ? " [recurring]" : ""}`;
    if (!days.has(day)) days.set(day, []);
    days.get(day)!.push(line);
  }
  return [...days.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, lines]) => ({
      external_id: `gcal:${date}`,
      date,
      title: `Calendar · ${date}`,
      text: lines.sort().map((l) => `- ${l}`).join("\n").slice(0, 6000),
    }));
}
