"use client";

import { useMemo, useState } from "react";
import schedule from "../data/forge-listening-guide-2026.json";

type ScheduleDay = {
  date: string;
  week: string;
  day_of_week: string;
  reading_1: string;
  reading_2: string;
  reading_3: string;
  display_reading: string;
  source: string;
};

const days = schedule as ScheduleDay[];

function formatDisplayDate(dateValue: string) {
  return new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${dateValue}T12:00:00Z`));
}

function localDateKey() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export default function Home() {
  const initialIndex = useMemo(() => {
    const todayIndex = days.findIndex((entry) => entry.date === localDateKey());
    return todayIndex >= 0 ? todayIndex : 0;
  }, []);

  const [selectedIndex, setSelectedIndex] = useState(initialIndex);
  const selectedDay = days[selectedIndex];

  const readings = [
    selectedDay.reading_1,
    selectedDay.reading_2,
    selectedDay.reading_3,
  ].filter(Boolean);

  function moveDay(amount: number) {
    setSelectedIndex((current) =>
      Math.min(Math.max(current + amount, 0), days.length - 1),
    );
  }

  return (
    <main className="min-h-screen bg-black px-5 py-8 text-white">
      <div className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-lg flex-col">
        <header className="mb-10 text-center">
          <p className="text-sm font-semibold uppercase tracking-[0.28em] text-red-500">
            The Forge
          </p>
          <h1 className="mt-2 text-3xl font-black tracking-tight">
            Listening Guide
          </h1>
          <p className="mt-2 text-sm text-zinc-400">
            Unofficial private prototype
          </p>
        </header>

        <section className="rounded-3xl border border-zinc-800 bg-zinc-950 p-6 shadow-2xl">
          <div className="text-center">
            <p className="text-sm font-semibold uppercase tracking-wider text-zinc-500">
              Week {selectedDay.week}
            </p>
            <h2 className="mt-2 text-2xl font-bold">
              {formatDisplayDate(selectedDay.date)}
            </h2>
          </div>

          <div className="my-7 h-px bg-zinc-800" />

          <p className="mb-3 text-sm font-semibold uppercase tracking-wider text-zinc-500">
            Today&apos;s readings
          </p>

          <div className="space-y-3">
            {readings.map((reading, index) => (
              <div
                key={`${selectedDay.date}-${reading}`}
                className="flex items-center gap-4 rounded-2xl border border-zinc-800 bg-black p-4"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-red-600 font-bold">
                  {index + 1}
                </span>
                <span className="text-lg font-semibold">{reading}</span>
              </div>
            ))}
          </div>

          <button
            type="button"
            className="mt-7 w-full rounded-2xl bg-red-600 px-6 py-5 text-lg font-black uppercase tracking-wide transition hover:bg-red-500 active:scale-[0.99]"
            onClick={() =>
              alert("Audio connection comes in the next build step.")
            }
          >
            ▶ Play Today
          </button>

          <p className="mt-3 text-center text-xs text-zinc-500">
            Audio will be connected after the schedule display is verified.
          </p>
        </section>

        <nav className="mt-6 grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => moveDay(-1)}
            disabled={selectedIndex === 0}
            className="rounded-xl border border-zinc-800 px-4 py-3 font-semibold text-zinc-300 transition hover:bg-zinc-900 disabled:cursor-not-allowed disabled:opacity-30"
          >
            ← Previous
          </button>
          <button
            type="button"
            onClick={() => moveDay(1)}
            disabled={selectedIndex === days.length - 1}
            className="rounded-xl border border-zinc-800 px-4 py-3 font-semibold text-zinc-300 transition hover:bg-zinc-900 disabled:cursor-not-allowed disabled:opacity-30"
          >
            Next →
          </button>
        </nav>

        <button
          type="button"
          onClick={() => {
            const todayIndex = days.findIndex(
              (entry) => entry.date === localDateKey(),
            );
            if (todayIndex >= 0) setSelectedIndex(todayIndex);
          }}
          className="mx-auto mt-5 text-sm font-semibold text-red-500 hover:text-red-400"
        >
          Return to today
        </button>

        <footer className="mt-auto pt-10 text-center text-xs text-zinc-600">
          Reading schedule sourced from the 2026 Forge Listening Guide.
        </footer>
      </div>
    </main>
  );
}
