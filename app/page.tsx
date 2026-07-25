"use client";

import { useMemo, useRef, useState } from "react";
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

function audioUrl(passage: string) {
  return `/api/audio?q=${encodeURIComponent(passage)}`;
}

export default function Home() {
  const initialIndex = useMemo(() => {
    const todayIndex = days.findIndex((entry) => entry.date === localDateKey());
    return todayIndex >= 0 ? todayIndex : 0;
  }, []);

  const audioRef = useRef<HTMLAudioElement>(null);
  const [selectedIndex, setSelectedIndex] = useState(initialIndex);
  const [currentPassageIndex, setCurrentPassageIndex] = useState<number | null>(
    null,
  );
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [errorMessage, setErrorMessage] = useState("");

  const selectedDay = days[selectedIndex];
  const readings = [
    selectedDay.reading_1,
    selectedDay.reading_2,
    selectedDay.reading_3,
  ].filter(Boolean);

  const currentPassage =
    currentPassageIndex === null ? null : readings[currentPassageIndex];

  function resetPlayer() {
    const audio = audioRef.current;

    if (audio) {
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
    }

    setCurrentPassageIndex(null);
    setIsPlaying(false);
    setIsLoading(false);
    setErrorMessage("");
  }

  function moveDay(amount: number) {
    resetPlayer();
    setSelectedIndex((current) =>
      Math.min(Math.max(current + amount, 0), days.length - 1),
    );
  }

  async function startPassage(index: number) {
    const passage = readings[index];
    const audio = audioRef.current;

    if (!audio || !passage) return;

    setErrorMessage("");
    setCurrentPassageIndex(index);
    setIsLoading(true);

    audio.src = audioUrl(passage);
    audio.playbackRate = playbackRate;
    audio.load();

    try {
      await audio.play();
      setIsPlaying(true);
    } catch (error) {
      console.error("Audio playback could not start", error);
      setIsPlaying(false);
      setIsLoading(false);
      setErrorMessage(
        "Audio could not start. Check the API key, then try again.",
      );
    }
  }

  async function togglePlayback() {
    const audio = audioRef.current;

    if (!audio) return;

    if (currentPassageIndex === null) {
      await startPassage(0);
      return;
    }

    if (audio.paused) {
      try {
        await audio.play();
        setIsPlaying(true);
      } catch (error) {
        console.error("Audio playback could not resume", error);
        setErrorMessage("Audio could not resume. Please try again.");
      }
    } else {
      audio.pause();
      setIsPlaying(false);
    }
  }

  async function handleEnded() {
    if (
      currentPassageIndex !== null &&
      currentPassageIndex < readings.length - 1
    ) {
      await startPassage(currentPassageIndex + 1);
      return;
    }

    setIsPlaying(false);
    setIsLoading(false);
  }

  function changePlaybackRate(rate: number) {
    setPlaybackRate(rate);

    if (audioRef.current) {
      audioRef.current.playbackRate = rate;
    }
  }

  return (
    <main className="min-h-screen bg-black px-5 py-8 text-white">
      <audio
        ref={audioRef}
        preload="none"
        onCanPlay={() => setIsLoading(false)}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onWaiting={() => setIsLoading(true)}
        onPlaying={() => setIsLoading(false)}
        onEnded={handleEnded}
        onError={() => {
          setIsPlaying(false);
          setIsLoading(false);
          setErrorMessage(
            "The ESV audio could not be loaded. Confirm the API key and passage, then try again.",
          );
        }}
      />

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
            {readings.map((reading, index) => {
              const isCurrent = index === currentPassageIndex;

              return (
                <button
                  type="button"
                  key={`${selectedDay.date}-${reading}`}
                  onClick={() => startPassage(index)}
                  className={`flex w-full items-center gap-4 rounded-2xl border p-4 text-left transition ${
                    isCurrent
                      ? "border-red-600 bg-red-950/30"
                      : "border-zinc-800 bg-black hover:border-zinc-600"
                  }`}
                >
                  <span
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full font-bold ${
                      isCurrent ? "bg-red-500" : "bg-red-600"
                    }`}
                  >
                    {isCurrent && isPlaying ? "▶" : index + 1}
                  </span>
                  <span className="text-lg font-semibold">{reading}</span>
                </button>
              );
            })}
          </div>

          {currentPassage && (
            <div className="mt-6 rounded-2xl border border-zinc-800 bg-black p-4 text-center">
              <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                {isLoading ? "Loading ESV audio" : "Now playing"}
              </p>
              <p className="mt-1 text-lg font-bold">{currentPassage}</p>
            </div>
          )}

          <button
            type="button"
            className="mt-7 w-full rounded-2xl bg-red-600 px-6 py-5 text-lg font-black uppercase tracking-wide transition hover:bg-red-500 active:scale-[0.99]"
            onClick={togglePlayback}
          >
            {isLoading
              ? "Loading..."
              : isPlaying
                ? "❚❚ Pause"
                : currentPassageIndex === null
                  ? "▶ Play Today"
                  : "▶ Resume"}
          </button>

          <div className="mt-4 flex items-center justify-center gap-2">
            <span className="mr-1 text-xs font-semibold uppercase tracking-wider text-zinc-500">
              Speed
            </span>
            {[0.75, 1, 1.25, 1.5, 2].map((rate) => (
              <button
                type="button"
                key={rate}
                onClick={() => changePlaybackRate(rate)}
                className={`rounded-lg px-2.5 py-1.5 text-sm font-semibold transition ${
                  playbackRate === rate
                    ? "bg-white text-black"
                    : "bg-zinc-900 text-zinc-400 hover:text-white"
                }`}
              >
                {rate}×
              </button>
            ))}
          </div>

          {errorMessage && (
            <p className="mt-4 rounded-xl border border-red-900 bg-red-950/40 p-3 text-center text-sm text-red-300">
              {errorMessage}
            </p>
          )}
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
            resetPlayer();
            const todayIndex = days.findIndex(
              (entry) => entry.date === localDateKey(),
            );
            if (todayIndex >= 0) setSelectedIndex(todayIndex);
          }}
          className="mx-auto mt-5 text-sm font-semibold text-red-500 hover:text-red-400"
        >
          Return to today
        </button>

        <footer className="mt-auto space-y-2 pt-10 text-center text-xs text-zinc-600">
          <p>
            Reading schedule sourced from the 2026 Forge Listening Guide.
          </p>
          <p>
            ESV® Bible audio © 2001 by Crossway, a publishing ministry of Good
            News Publishers. Used by permission. All rights reserved.{" "}
            <a
              href="https://www.esv.org/"
              target="_blank"
              rel="noreferrer"
              className="underline hover:text-zinc-400"
            >
              ESV.org
            </a>
          </p>
        </footer>
      </div>
    </main>
  );
}
