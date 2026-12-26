import { days } from "./schedule";
import { getCompletedPassages, isReadingDayComplete } from "./listening-streak";

const VERSION_KEY = "forge-guide-2027-version";
const VERSION = "official-2027";
const COMPLETION_KEY = "forge-completion-map";
const LAST_KEY = "forge-last-completed-day";
const PROGRESS_KEY = "forge-player-progress";

// No draft passage matches the official passage on the same date.
// Discard only obsolete 2027 indexes; preserve all other years and preferences.
export function migrate2027Progress(storage: Pick<Storage, "getItem" | "setItem" | "removeItem">) {
  if (storage.getItem(VERSION_KEY) === VERSION) return;

  let completion: Record<string, number[]> = {};
  const savedCompletion = storage.getItem(COMPLETION_KEY);
  if (savedCompletion) {
    try {
      const parsed = JSON.parse(savedCompletion);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) completion = parsed;
    } catch {
      // Malformed history is ignored by the player as well.
    }
  }
  let changed = false;
  for (const date of Object.keys(completion)) {
    if (date.startsWith("2027-")) {
      delete completion[date];
      changed = true;
    }
  }
  if (changed) storage.setItem(COMPLETION_KEY, JSON.stringify(completion));

  if (storage.getItem(LAST_KEY)?.startsWith("2027-")) {
    const last = days.findLast(day =>
      !day.date.startsWith("2027-") &&
      isReadingDayComplete(
        getCompletedPassages(completion, day.date),
        [day.reading_1, day.reading_2, day.reading_3].filter(Boolean).length,
      )
    );
    if (last) storage.setItem(LAST_KEY, last.date);
    else storage.removeItem(LAST_KEY);
  }

  const savedProgress = storage.getItem(PROGRESS_KEY);
  if (savedProgress) {
    try {
      if (JSON.parse(savedProgress)?.date?.startsWith("2027-")) {
        storage.removeItem(PROGRESS_KEY);
      }
    } catch {
      // Malformed resume data is ignored by the player.
    }
  }
  storage.setItem(VERSION_KEY, VERSION);
}
