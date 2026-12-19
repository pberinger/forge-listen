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

export function getCompletedPassages(
  completionMap: Record<string, number[]>,
  date: string,
) {
  const passages = completionMap[date];
  return Array.isArray(passages) ? passages : [];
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
  scheduledDates: Iterable<string>,
) {
  const completed = new Set(completedDates);
  let streak = 0;
  let longest = 0;
  let current = 0;
  let total = 0;

  // The guide supplies unique ISO dates in order. Unpublished days are neutral.
  for (const date of scheduledDates) {
    const done = completed.has(date);
    if (done) {
      total += 1;
      streak += 1;
      longest = Math.max(longest, streak);
    } else {
      streak = 0;
    }

    // Today can still be completed. Future readings only affect all-time stats.
    if (date < today || (date === today && done)) current = streak;
  }

  return { current, longest, total };
}

export function getListeningProgress(
  schedule: readonly { date: string; total: number }[],
  completionMap: Record<string, number[]>,
  today: string,
) {
  const progressByDate = new Map<string, { finished: number; total: number }>();
  const completedDates: string[] = [];
  for (const { date, total } of schedule) {
    const finished = countCompletedReadings(
      getCompletedPassages(completionMap, date),
      total,
    );
    progressByDate.set(date, { finished, total });
    if (total > 0 && finished === total) completedDates.push(date);
  }
  return {
    ...getListeningStreak(completedDates, today, progressByDate.keys()),
    progressByDate,
  };
}
