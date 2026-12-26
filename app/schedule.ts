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

// The 2027 guide's first season includes the final three days of Forge 90.
const guide2027Themes = [
  { quarter: 1, title: "Follow the King", subtitle: "The four Gospels through Forge 90" },
  { quarter: 2, title: "The Story of Israel", subtitle: "Creation, covenant, kingdom, exile and return" },
  { quarter: 3, title: "Kingdom Living", subtitle: "The New Testament in 90 days" },
  { quarter: 4, title: "The Promise of a King", subtitle: "The prophets, Advent and Christ’s return" },
] as const;

export function getGuideTheme(day: ScheduleDay) {
  if (!day.date.startsWith("2027-") || !isForgeGuideDay(day)) return null;
  const index = day.date < "2027-04-04" ? 0
    : day.date < "2027-07-01" ? 1
    : day.date < "2027-10-01" ? 2 : 3;
  return guide2027Themes[index];
}
