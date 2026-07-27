"use client";

import Image from "next/image";
import { useEffect, useMemo, useRef, useState } from "react";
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

const PLAYBACK_RATE_KEY = "forge-playback-rate";
const COMPLETION_KEY = "forge-completion-map";
const LAST_COMPLETED_DAY_KEY = "forge-last-completed-day";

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

function formatTime(seconds: number) {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const totalSeconds = Math.floor(seconds);
  const minutes = Math.floor(totalSeconds / 60);
  const remainder = totalSeconds % 60;
  return `${minutes}:${String(remainder).padStart(2, "0")}`;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

function PlayIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className={className}
      fill="currentColor"
    >
      <path d="M8 5.4v13.2a1 1 0 0 0 1.53.85l10.2-6.6a1 1 0 0 0 0-1.7l-10.2-6.6A1 1 0 0 0 8 5.4Z" />
    </svg>
  );
}

function PauseIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className={className}
      fill="currentColor"
    >
      <path d="M7 5a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V5Zm6 0a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-2a1 1 0 0 1-1-1V5Z" />
    </svg>
  );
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
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [hasEnded, setHasEnded] = useState(false);
  const [completionMap, setCompletionMap] = useState<Record<string, number[]>>(
    {},
  );
  const [lastCompletedDay, setLastCompletedDay] = useState<string | null>(null);

  useEffect(() => {
    const savedRate = window.localStorage.getItem(PLAYBACK_RATE_KEY);
    if (savedRate) {
      const parsed = Number(savedRate);
      if (!Number.isNaN(parsed)) setPlaybackRate(parsed);
    }

    const savedCompletionMap = window.localStorage.getItem(COMPLETION_KEY);
    if (savedCompletionMap) {
      try {
        const parsed = JSON.parse(savedCompletionMap) as Record<string, number[]>;
        setCompletionMap(parsed);
      } catch {
        // Ignore malformed stored data
      }
    }

    const savedLastCompletedDay = window.localStorage.getItem(
      LAST_COMPLETED_DAY_KEY,
    );
    if (savedLastCompletedDay) setLastCompletedDay(savedLastCompletedDay);
  }, []);

  const selectedDay = days[selectedIndex];
  const readings = [
    selectedDay.reading_1,
    selectedDay.reading_2,
    selectedDay.reading_3,
  ].filter(Boolean);

  const completedPassages = completionMap[selectedDay.date] ?? [];
  const currentPassage =
    currentPassageIndex === null ? null : readings[currentPassageIndex];
  const currentPassageProgress =
    duration > 0 ? (currentTime / duration) * 100 : 0;
  const dailyProgress =
    readings.length > 0
      ? (completedPassages.length / readings.length) * 100
      : 0;
  const isSelectedDayComplete =
    readings.length > 0 && completedPassages.length >= readings.length;
  const shouldReplayDay =
    hasEnded &&
    isSelectedDayComplete &&
    currentPassageIndex === readings.length - 1;

  function applyPlaybackRate(rate = playbackRate) {
    const audio = audioRef.current;
    if (!audio) return;

    audio.defaultPlaybackRate = rate;
    audio.playbackRate = rate;
  }

  function persistPlaybackRate(rate: number) {
    setPlaybackRate(rate);
    window.localStorage.setItem(PLAYBACK_RATE_KEY, String(rate));
  }

  function markPassageCompleted(index: number) {
    const date = selectedDay.date;
    const totalReadings = readings.length;

    setCompletionMap((currentMap) => {
      const existing = currentMap[date] ?? [];
      if (existing.includes(index)) return currentMap;

      const nextIndexes = [...existing, index].sort((a, b) => a - b);
      const nextMap = {
        ...currentMap,
        [date]: nextIndexes,
      };

      window.localStorage.setItem(COMPLETION_KEY, JSON.stringify(nextMap));

      if (nextIndexes.length >= totalReadings) {
        setLastCompletedDay(date);
        window.localStorage.setItem(LAST_COMPLETED_DAY_KEY, date);
      }

      return nextMap;
    });
  }

  function resetPlayer() {
    const audio = audioRef.current;

    if (audio) {
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
    }

    setCurrentPassageIndex(null);
    setHasEnded(false);
    setIsPlaying(false);
    setIsLoading(false);
    setErrorMessage("");
    setCurrentTime(0);
    setDuration(0);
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
    setHasEnded(false);
    setCurrentTime(0);
    setDuration(0);
    setIsLoading(true);

    audio.src = audioUrl(passage);
    applyPlaybackRate();
    audio.load();

    try {
      applyPlaybackRate();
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

    if (hasEnded) {
      if (shouldReplayDay) {
        await startPassage(0);
      } else {
        await startPassage(currentPassageIndex);
      }
      return;
    }

    if (audio.paused) {
      try {
        applyPlaybackRate();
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
    if (currentPassageIndex === null) return;

    const audio = audioRef.current;
    const finalDuration =
      audio && Number.isFinite(audio.duration) ? audio.duration : duration;

    markPassageCompleted(currentPassageIndex);

    if (currentPassageIndex < readings.length - 1) {
      await startPassage(currentPassageIndex + 1);
      return;
    }

    setHasEnded(true);
    setIsPlaying(false);
    setIsLoading(false);
    setDuration(finalDuration);
    setCurrentTime(finalDuration);
  }

  function changePlaybackRate(rate: number) {
    persistPlaybackRate(rate);
    applyPlaybackRate(rate);
  }

  function jumpToLastCompletedDay() {
    if (!lastCompletedDay) return;

    const targetIndex = days.findIndex((entry) => entry.date === lastCompletedDay);
    if (targetIndex >= 0) {
      resetPlayer();
      setSelectedIndex(targetIndex);
    }
  }

  function seekBy(seconds: number) {
    const audio = audioRef.current;
    if (!audio || !Number.isFinite(audio.duration)) return;
    audio.currentTime = clamp(audio.currentTime + seconds, 0, audio.duration);
  }

  function playPreviousPassage() {
    if (currentPassageIndex === null) return;
    if (currentPassageIndex === 0) {
      if (audioRef.current) audioRef.current.currentTime = 0;
      return;
    }
    void startPassage(currentPassageIndex - 1);
  }

  function playNextPassage() {
    if (currentPassageIndex === null) {
      void startPassage(0);
      return;
    }
    if (currentPassageIndex >= readings.length - 1) return;
    void startPassage(currentPassageIndex + 1);
  }

  return (
    <main className="min-h-screen bg-black px-5 py-8 text-white">
      <audio
        ref={audioRef}
        preload="none"
        onCanPlay={() => {
          applyPlaybackRate();
          setIsLoading(false);
        }}
        onPlay={() => {
          applyPlaybackRate();
          setHasEnded(false);
          setIsPlaying(true);
        }}
        onPause={() => setIsPlaying(false)}
        onWaiting={() => setIsLoading(true)}
        onPlaying={() => setIsLoading(false)}
        onLoadedMetadata={() => {
          const audio = audioRef.current;
          if (!audio) return;
          applyPlaybackRate();
          setDuration(audio.duration || 0);
        }}
        onTimeUpdate={() => {
          const audio = audioRef.current;
          if (!audio) return;
          setCurrentTime(audio.currentTime || 0);
          setDuration(audio.duration || 0);
        }}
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
        <header className="mb-8 text-center">
          <div className="mx-auto mb-4 flex h-24 w-24 items-center justify-center overflow-hidden rounded-full border border-red-700/50 bg-black shadow-[0_0_30px_rgba(220,38,38,0.18)]">
            <Image
              src="/forge-logo.webp"
              alt="The Forge logo"
              width={96}
              height={96}
              className="object-contain"
              priority
            />
          </div>

          <p className="text-sm font-semibold uppercase tracking-[0.28em] text-red-500">
            The Forge
          </p>
          <h1 className="mt-2 text-3xl font-black tracking-tight">
            Listening Guide
          </h1>
          <p className="mt-2 text-sm text-zinc-400">
            Lower the friction. Stay in the Word.
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            Unofficial private prototype
          </p>

          {lastCompletedDay && (
            <button
              type="button"
              onClick={jumpToLastCompletedDay}
              className="mt-4 rounded-full border border-zinc-800 bg-zinc-950 px-4 py-2 text-xs font-semibold uppercase tracking-wider text-zinc-300 transition hover:border-red-600 hover:text-white"
            >
              Last completed day: {formatDisplayDate(lastCompletedDay)}
            </button>
          )}
        </header>

        <section className="rounded-3xl border border-zinc-800 bg-zinc-950 p-6 shadow-2xl">
          <div className="text-center">
            <p className="text-sm font-semibold uppercase tracking-wider text-zinc-500">
              Week {selectedDay.week}
            </p>
            <h2 className="mt-2 text-2xl font-bold">
              {formatDisplayDate(selectedDay.date)}
            </h2>
            {isSelectedDayComplete && (
              <p className="mt-3 inline-flex rounded-full border border-emerald-800 bg-emerald-950 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-emerald-300">
                Day complete
              </p>
            )}
          </div>

          <div className="mt-6 rounded-2xl border border-zinc-800 bg-black p-4">
            <div className="mb-2 flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-zinc-500">
              <span>Daily progress</span>
              <span>
                {completedPassages.length} / {readings.length} passages
              </span>
            </div>
            <div className="h-3 overflow-hidden rounded-full bg-zinc-800">
              <div
                className="h-full rounded-full bg-red-600 transition-all"
                style={{ width: `${dailyProgress}%` }}
              />
            </div>
          </div>

          <div className="my-7 h-px bg-zinc-800" />

          <p className="mb-3 text-sm font-semibold uppercase tracking-wider text-zinc-500">
            Today&apos;s readings
          </p>

          <div className="space-y-3">
            {readings.map((reading, index) => {
              const isCurrent = index === currentPassageIndex;
              const isCompleted = completedPassages.includes(index);

              return (
                <button
                  type="button"
                  key={`${selectedDay.date}-${reading}`}
                  onClick={() => void startPassage(index)}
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
                    {isCompleted ? (
                      "✓"
                    ) : isCurrent && isPlaying ? (
                      <PlayIcon className="h-4 w-4" />
                    ) : (
                      index + 1
                    )}
                  </span>

                  <div className="min-w-0 flex-1">
                    <span className="block text-lg font-semibold">{reading}</span>
                    <span className="mt-1 block text-xs uppercase tracking-wider text-zinc-500">
                      {isCompleted
                        ? "Completed"
                        : isCurrent
                          ? "Current passage"
                          : "Tap to play"}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {currentPassage && (
            <div className="mt-6 rounded-2xl border border-zinc-800 bg-black p-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                    {isLoading ? "Loading ESV audio" : "Now playing"}
                  </p>
                  <p className="mt-1 text-lg font-bold">{currentPassage}</p>
                </div>
                <div className="rounded-full border border-zinc-800 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  {playbackRate}×
                </div>
              </div>

              <div className="mt-4 h-3 overflow-hidden rounded-full bg-zinc-800">
                <div
                  className="h-full rounded-full bg-red-600 transition-all"
                  style={{ width: `${currentPassageProgress}%` }}
                />
              </div>

              <div className="mt-2 flex items-center justify-between text-xs font-medium text-zinc-400">
                <span>Elapsed {formatTime(currentTime)}</span>
                <span>Remaining {formatTime(Math.max(duration - currentTime, 0))}</span>
              </div>
            </div>
          )}

          <div className="mt-6 grid grid-cols-[1fr_1.15fr_1fr] gap-2">
            <button
              type="button"
              onClick={playPreviousPassage}
              disabled={currentPassageIndex === null}
              className="rounded-xl border border-zinc-800 px-3 py-3 text-sm font-semibold text-zinc-300 transition hover:bg-zinc-900 disabled:cursor-not-allowed disabled:opacity-40"
            >
              ← Passage
            </button>

            <button
              type="button"
              onClick={togglePlayback}
              className="min-w-0 rounded-xl bg-red-600 px-2 py-3 text-xs font-black uppercase transition hover:bg-red-500 active:scale-[0.99] sm:px-4 sm:text-sm sm:tracking-wide"
            >
              {isLoading ? (
                "Loading..."
              ) : isPlaying ? (
                <span className="inline-flex w-full items-center justify-center gap-1.5 whitespace-nowrap">
                  <PauseIcon className="h-4 w-4 shrink-0" />
                  <span>Pause</span>
                </span>
              ) : (
                <span className="inline-flex w-full items-center justify-center gap-1.5 whitespace-nowrap">
                  <PlayIcon className="h-4 w-4 shrink-0" />
                  <span>
                    {hasEnded
                      ? "Play Again"
                      : currentPassageIndex === null
                        ? "Play"
                        : "Resume"}
                  </span>
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={playNextPassage}
              disabled={
                currentPassageIndex !== null &&
                currentPassageIndex >= readings.length - 1
              }
              className="rounded-xl border border-zinc-800 px-3 py-3 text-sm font-semibold text-zinc-300 transition hover:bg-zinc-900 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Passage →
            </button>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => seekBy(-15)}
              disabled={currentPassageIndex === null}
              className="rounded-xl border border-zinc-800 px-3 py-3 text-sm font-semibold text-zinc-300 transition hover:bg-zinc-900 disabled:cursor-not-allowed disabled:opacity-40"
            >
              ↺ 15 seconds
            </button>
            <button
              type="button"
              onClick={() => seekBy(15)}
              disabled={currentPassageIndex === null}
              className="rounded-xl border border-zinc-800 px-3 py-3 text-sm font-semibold text-zinc-300 transition hover:bg-zinc-900 disabled:cursor-not-allowed disabled:opacity-40"
            >
              15 seconds ↻
            </button>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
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

        <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => {
              resetPlayer();
              const todayIndex = days.findIndex(
                (entry) => entry.date === localDateKey(),
              );
              if (todayIndex >= 0) setSelectedIndex(todayIndex);
            }}
            className="text-sm font-semibold text-red-500 hover:text-red-400"
          >
            Return to today
          </button>
        </div>

        <details className="mt-6 rounded-2xl border border-zinc-800 bg-zinc-950 p-5">
          <summary className="cursor-pointer list-none text-sm font-bold uppercase tracking-wider text-zinc-200">
            How to use this
          </summary>
          <div className="mt-4 space-y-2 text-sm leading-6 text-zinc-400">
            <p>Press <strong className="text-white">Play</strong> to start the selected day&apos;s reading in one tap.</p>
            <p>Each passage auto-advances to the next one and gets a checkmark when finished.</p>
            <p>Your playback speed is remembered, and the most recently completed day is saved on this device.</p>
            <p>You can tap any individual passage, skip forward or back 15 seconds, or jump between passages.</p>
          </div>
        </details>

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