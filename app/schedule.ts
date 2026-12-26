import guide2026 from "../data/forge-listening-guide-2026.json";
import guide2027 from "../data/forge-listening-guide-2027.json";

export type ScheduleDay = (typeof guide2026)[number] & { reading_note?: string };

export function combineGuides(...guides: ScheduleDay[][]) {
  const entries = guides.flat().sort((a, b) => a.date.localeCompare(b.date));
  if (!entries.length) throw new Error("Missing listening guide");
  entries.forEach((entry, i) => {
    const date = entry.date;
    const time = Date.parse(date + "T00:00:00Z");
    if (!Number.isFinite(time) || new Date(time).toISOString().slice(0, 10) !== date ||
        entries[i - 1]?.date === date || !entry.reading_1.trim()) {
      throw new Error("Invalid or duplicate reading on " + date);
    }
  });
  return entries;
}

// Keep historical dates and passage order intact. The separate draft stays offline.
export const days = combineGuides(guide2026, guide2027);

// Only display Forge attribution for a known source and its matching calendar.
export function isForgeGuideDay(day: ScheduleDay) {
  return (day.date.startsWith("2026-") &&
    day.source === "https://www.theforgehq.org/listening-guide/listening-guide-2026") ||
    (day.date.startsWith("2027-") && day.source === "2027 Forge Listening Guide");
}

export function dayForDate(entries: ScheduleDay[], date: string) {
  const exact = entries.findIndex(day => day.date === date);
  if (exact >= 0) return { index: exact, available: true };
  const next = entries.findIndex(day => day.date > date);
  return { index: next < 0 ? entries.length - 1 : Math.max(next - 1, 0), available: false };
}
