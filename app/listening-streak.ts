const DAY_MS = 24 * 60 * 60 * 1000;

function offsetDate(date: string, offset: number) {
  // Work with calendar dates in UTC so daylight saving never skips a day.
  const midnight = Date.parse(`${date}T00:00:00Z`);
  return new Date(midnight + offset * DAY_MS).toISOString().slice(0, 10);
}

export function getReadingWeekDates(date: string) {
  const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
  const daysSinceMonday = (weekday + 6) % 7;
  return Array.from({ length: 7 }, (_, index) =>
    offsetDate(date, index - daysSinceMonday),
  );
}

export function countCompletedReadings(
  completedPassages: readonly number[],
  readingCount: number,
) {
  return Array.from({ length: readingCount }, (_, index) => index).filter(
    (index) => completedPassages.includes(index),
  ).length;
}

export function isReadingDayComplete(
  completedPassages: readonly number[],
  readingCount: number,
) {
  return (
    readingCount > 0 &&
    countCompletedReadings(completedPassages, readingCount) === readingCount
  );
}

export function getListeningStreak(
  completedDates: readonly string[],
  today: string,
) {
  const completed = new Set(completedDates);
  let streak = 0;
  let longest = 0;
  let previousDate: string | undefined;

  for (const date of [...completed].sort()) {
    streak = previousDate === offsetDate(date, -1) ? streak + 1 : 1;
    longest = Math.max(longest, streak);
    previousDate = date;
  }

  const yesterday = offsetDate(today, -1);
  let date = completed.has(today) ? today : yesterday;
  let current = 0;

  while (completed.has(date)) {
    current += 1;
    date = offsetDate(date, -1);
  }

  return {
    current,
    longest,
    total: completed.size,
  };
}
