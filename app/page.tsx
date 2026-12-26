"use client";

import Image from "next/image";
import { migrate2027Progress } from "./progress-migration";
import { useListeningAnalytics } from "./analytics";
import { useEffect, useMemo, useRef, useState } from "react";
import { days, dayForDate, getGuideTheme, isForgeGuideDay, type ScheduleDay } from "./schedule";
import {
  getCompletedPassages,
  getListeningProgress,
  getReadingWeekDates,
  isReadingDayComplete,
} from "./listening-streak";

const shortWeekday = new Intl.DateTimeFormat("en-US", {
  weekday: "short",
  timeZone: "UTC",
});
const weekDateRange = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

function getReadings(day: ScheduleDay) {
  return [day.reading_1, day.reading_2, day.reading_3].filter(Boolean);
}

const PLAYBACK_RATE_KEY = "forge-playback-rate";
const COMPLETION_KEY = "forge-completion-map";
const LAST_COMPLETED_DAY_KEY = "forge-last-completed-day";
const PLAYER_PROGRESS_KEY = "forge-player-progress";

type SavedPlayerProgress = {
  date: string;
  passageIndex: number;
  time: number;
  updatedAt: number;
};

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

function persistPlayerProgress(
  date: string,
  passageIndex: number,
  time: number,
) {
  if (!Number.isFinite(time) || time < 0) return;

  const progress: SavedPlayerProgress = {
    date,
    passageIndex,
    time,
    updatedAt: Date.now(),
  };

  window.localStorage.setItem(PLAYER_PROGRESS_KEY, JSON.stringify(progress));
}

export default function Home() {
  const playAttempt = useRef(0);
  const audioRef = useRef<HTMLAudioElement>(null);
  const lastSavedSecondRef = useRef(-1);
  useListeningAnalytics(audioRef);

  const [pinnedIndex, setSelectedIndex] = useState<number | null>(null);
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
  const [pendingResume, setPendingResume] =
    useState<Omit<SavedPlayerProgress, "updatedAt"> | null>(null);
  const [completionMap, setCompletionMap] = useState<Record<string, number[]>>(
    {},
  );
  const [lastCompletedDay, setLastCompletedDay] = useState<string | null>(null);
  const [today, setToday] = useState<string | null>(null);

  useEffect(() => {
    let midnightTimer: number;

    function refreshToday() {
      setToday(localDateKey());
      window.clearTimeout(midnightTimer);
      const nextMidnight = new Date();
      nextMidnight.setHours(24, 0, 0, 0);
      midnightTimer = window.setTimeout(
        refreshToday,
        nextMidnight.getTime() - Date.now(),
      );
    }

    const initialFrame = window.requestAnimationFrame(refreshToday);
    window.addEventListener("focus", refreshToday);
    document.addEventListener("visibilitychange", refreshToday);
    return () => {
      window.clearTimeout(midnightTimer);
      window.cancelAnimationFrame(initialFrame);
      window.removeEventListener("focus", refreshToday);
      document.removeEventListener("visibilitychange", refreshToday);
    };
  }, []);

  const streak = useMemo(() => {
    if (!today) return null;

    return getListeningProgress(
      days.map((day) => ({ date: day.date, total: getReadings(day).length })),
      completionMap,
      today,
    );
  }, [completionMap, today]);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      migrate2027Progress(window.localStorage);
      const savedRate = window.localStorage.getItem(PLAYBACK_RATE_KEY);
      if (savedRate) {
        const parsed = Number(savedRate);
        if (Number.isFinite(parsed) && parsed >= 0.25 && parsed <= 4) setPlaybackRate(parsed);
      }

      const savedCompletionMap = window.localStorage.getItem(COMPLETION_KEY);
      if (savedCompletionMap) {
        try {
          const parsed = JSON.parse(savedCompletionMap) as Record<string, number[]>;
          if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
            setCompletionMap(parsed);
          }
        } catch {
          // Ignore malformed stored data
        }
      }

      const savedLastCompletedDay = window.localStorage.getItem(
        LAST_COMPLETED_DAY_KEY,
      );
      if (savedLastCompletedDay) setLastCompletedDay(savedLastCompletedDay);

      const savedPlayerProgress = window.localStorage.getItem(PLAYER_PROGRESS_KEY);
      if (savedPlayerProgress) {
        try {
          const parsed = JSON.parse(savedPlayerProgress) as SavedPlayerProgress;
          const savedDayIndex = days.findIndex(
            (entry) => entry.date === parsed.date,
          );

          if (
            savedDayIndex >= 0 &&
            Number.isInteger(parsed.passageIndex) &&
            parsed.passageIndex >= 0 &&
            parsed.passageIndex < getReadings(days[savedDayIndex]).length &&
            Number.isFinite(parsed.time) &&
            parsed.time >= 0
          ) {
            setSelectedIndex(savedDayIndex);
            setCurrentPassageIndex(parsed.passageIndex);
            setPendingResume(parsed);
          }
        } catch {
          // Ignore malformed stored data
        }
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, []);

  // Only follow local midnight while browsing today without a playback selection.
  const calendar = useMemo(() => dayForDate(days, today ?? ""), [today]);
  const selectedIndex = pinnedIndex ?? calendar.index;
  const selectedDay = days[selectedIndex];
  const selectedDate = selectedDay.date;
  const isForgeGuide = isForgeGuideDay(selectedDay);
  const guideTheme = getGuideTheme(selectedDay);
  const readingWeek = useMemo(() => {
    const dates = getReadingWeekDates(selectedDate);
    const first = new Date(`${dates[0]}T00:00:00Z`);
    const last = new Date(`${dates[6]}T00:00:00Z`);
    return { dates, range: weekDateRange.formatRange(first, last) };
  }, [selectedDate]);
  const readings = [
    selectedDay.reading_1,
    selectedDay.reading_2,
    selectedDay.reading_3,
  ].filter(Boolean);

  const completedPassages = getCompletedPassages(
    completionMap,
    selectedDay.date,
  );
  const currentPassage =
    currentPassageIndex === null ? null : readings[currentPassageIndex];
  const isSelectedDayComplete = isReadingDayComplete(
    completedPassages,
    readings.length,
  );
  const shouldReplayDay =
    hasEnded &&
    isSelectedDayComplete &&
    currentPassageIndex === readings.length - 1;


  useEffect(() => {
    if (!pendingResume || currentPassageIndex === null) return;
    if (pendingResume.date !== selectedDay.date) return;

    const passage = getReadings(selectedDay)[currentPassageIndex];
    const audio = audioRef.current;

    if (!audio || !passage) {
      window.localStorage.removeItem(PLAYER_PROGRESS_KEY);
      setPendingResume(null);
      setCurrentPassageIndex(null);
      return;
    }

    // A retry already loaded this source in the button event.
    if (audio.getAttribute("src") === audioUrl(passage)) return;
    setErrorMessage("");
    setHasEnded(false);
    setIsPlaying(false);
    playAttempt.current++;
    setIsLoading(false);
    setCurrentTime(pendingResume.time);
    setDuration(0);
    audio.src = audioUrl(passage);
    audio.load();
  }, [pendingResume, currentPassageIndex, selectedDay]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.defaultPlaybackRate = playbackRate;
    audio.playbackRate = playbackRate;
  }, [playbackRate]);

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
      const existing = getCompletedPassages(currentMap, date);

      const updateLastCompletedDay = () => {
        setLastCompletedDay((currentLastCompletedDay) => {
          const nextLastCompletedDay =
            !currentLastCompletedDay || date > currentLastCompletedDay
              ? date
              : currentLastCompletedDay;

          window.localStorage.setItem(
            LAST_COMPLETED_DAY_KEY,
            nextLastCompletedDay,
          );

          return nextLastCompletedDay;
        });
      };

      if (existing.includes(index)) {
        if (isReadingDayComplete(existing, totalReadings)) {
          updateLastCompletedDay();
        }

        return currentMap;
      }

      const nextIndexes = [...existing, index].sort((a, b) => a - b);
      const nextMap = {
        ...currentMap,
        [date]: nextIndexes,
      };

      window.localStorage.setItem(COMPLETION_KEY, JSON.stringify(nextMap));

      if (isReadingDayComplete(nextIndexes, totalReadings)) {
        updateLastCompletedDay();
      }

      return nextMap;
    });
  }

  function resetPlayer() {
    playAttempt.current++;
    const audio = audioRef.current;

    if (audio) {
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
    }

    setCurrentPassageIndex(null);
    setPendingResume(null);
    setHasEnded(false);
    setIsPlaying(false);
    setIsLoading(false);
    setErrorMessage("");
    setCurrentTime(0);
    setDuration(0);
  }

  function moveDay(amount: number) {
    resetPlayer();
    setSelectedIndex(Math.min(Math.max(selectedIndex + amount, 0), days.length - 1));
  }

  async function startPassage(index: number) {
    const passage = readings[index];
    const audio = audioRef.current;

    if (!audio || !passage) return;

    const attempt = ++playAttempt.current;
    setErrorMessage("");
    setSelectedIndex(selectedIndex);
    setCurrentPassageIndex(index);
    setPendingResume(null);
    setHasEnded(false);
    setCurrentTime(0);
    setDuration(0);
    setIsLoading(true);

    persistPlayerProgress(selectedDay.date, index, 0);
    lastSavedSecondRef.current = 0;

    audio.src = audioUrl(passage);
    applyPlaybackRate();
    audio.load();

    try {
      applyPlaybackRate();
      await audio.play();
      if (attempt !== playAttempt.current) return;
      setIsPlaying(true);
    } catch (error) {
      if (attempt !== playAttempt.current) return;
      if (error instanceof DOMException && error.name === "AbortError") {
        setIsLoading(false);
        setIsPlaying(false);
        return;
      }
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

    const attempt = ++playAttempt.current;
    if (audio.error || audio.paused) {
      try {
        setErrorMessage("");
        if (audio.error) {
          const time = pendingResume?.time ?? currentTime;
          setPendingResume({ date: selectedDay.date, passageIndex: currentPassageIndex, time });
          setIsLoading(true);
          audio.src = audioUrl(readings[currentPassageIndex]);
          audio.load();
        }
        applyPlaybackRate();
        await audio.play();
        if (attempt !== playAttempt.current) return;
        setIsPlaying(true);
      } catch (error) {
        if (attempt !== playAttempt.current) return;
        if (error instanceof DOMException && error.name === "AbortError") {
          setIsLoading(false);
          setIsPlaying(false);
          return;
        }
        setIsLoading(false);
        setIsPlaying(false);
        console.error("Audio playback could not resume", error);
        setErrorMessage("Audio could not resume. Please try again.");
      }
    } else {
      audio.pause();
      setIsLoading(false);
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

    window.localStorage.removeItem(PLAYER_PROGRESS_KEY);
    lastSavedSecondRef.current = -1;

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

    const nextTime = clamp(audio.currentTime + seconds, 0, audio.duration);
    audio.currentTime = nextTime;
    setCurrentTime(nextTime);

    if (currentPassageIndex !== null) {
      persistPlayerProgress(selectedDay.date, currentPassageIndex, nextTime);
      lastSavedSecondRef.current = Math.floor(nextTime);
    }
  }

  function scrubTo(time: number) {
    const audio = audioRef.current;
    if (!audio || !Number.isFinite(audio.duration)) return;

    const nextTime = clamp(time, 0, audio.duration);
    audio.currentTime = nextTime;
    setCurrentTime(nextTime);
    setHasEnded(false);

    if (currentPassageIndex !== null) {
      persistPlayerProgress(selectedDay.date, currentPassageIndex, nextTime);
      lastSavedSecondRef.current = Math.floor(nextTime);
    }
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
        data-reading-date={selectedDay.date}
        data-passage-count={readings.length}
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
          const nextDuration = audio.duration || 0;
          setDuration(nextDuration);

          if (
            pendingResume &&
            currentPassageIndex === pendingResume.passageIndex &&
            selectedDay.date === pendingResume.date
          ) {
            const resumeTime = clamp(
              pendingResume.time,
              0,
              Math.max(nextDuration - 0.5, 0),
            );

            audio.currentTime = resumeTime;
            setCurrentTime(resumeTime);
            lastSavedSecondRef.current = Math.floor(resumeTime);
            setPendingResume(null);
            setIsLoading(false);
          }
        }}
        onTimeUpdate={() => {
          const audio = audioRef.current;
          if (!audio || pendingResume || audio.error) return;

          const nextTime = audio.currentTime || 0;
          setCurrentTime(nextTime);
          setDuration(audio.duration || 0);

          if (currentPassageIndex !== null && !hasEnded) {
            const wholeSecond = Math.floor(nextTime);

            if (wholeSecond !== lastSavedSecondRef.current) {
              persistPlayerProgress(
                selectedDay.date,
                currentPassageIndex,
                nextTime,
              );
              lastSavedSecondRef.current = wholeSecond;
            }
          }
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

      {!today ? <p role="status">Loading readings...</p> : (
      <div className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-lg flex-col">
        <header className="mb-8 text-center">
          {isForgeGuide && (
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
          )}

          <p className="text-sm font-semibold uppercase tracking-[0.28em] text-red-500">
            {isForgeGuide ? "The Forge" : selectedDay.source}
          </p>
          <h1 className="mt-2 text-3xl font-black tracking-tight">
            Listening Guide
          </h1>
          <p className="mt-2 text-sm text-zinc-400">
            Lower the friction. Stay in the Word.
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

        {!calendar.available && (
          <p role="status" className="mb-4 rounded-xl border border-amber-800 p-4 text-sm text-amber-100">
            No reading is available for {formatDisplayDate(today)} yet.
            You can still listen to the available readings below.
          </p>
        )}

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

          {guideTheme && (
            <div className="mt-5 rounded-2xl border border-red-900/50 bg-red-950/15 px-4 py-3 text-center">
              <p className="text-xs font-semibold uppercase tracking-widest text-red-400">
                2027 · Quarter {guideTheme.quarter}
              </p>
              <p className="mt-1 text-lg font-bold text-zinc-100">
                {guideTheme.title}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                {guideTheme.subtitle}
              </p>
              <div className="mt-3 grid grid-cols-4 gap-1.5" aria-hidden="true">
                {[1, 2, 3, 4].map((quarter) => (
                  <div key={quarter} className="space-y-1">
                    <div className={`h-1.5 rounded-full ${
                      quarter === guideTheme.quarter ? "bg-red-500" : "bg-zinc-800"
                    }`} />
                    <p className={`text-[10px] font-semibold ${
                      quarter === guideTheme.quarter ? "text-red-300" : "text-zinc-500"
                    }`}>
                      Q{quarter}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="my-6 h-px bg-zinc-800" />

          <p className="mb-3 text-sm font-semibold uppercase tracking-wider text-zinc-500">
            {selectedDate === today ? "Today's readings" : "Selected readings"}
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
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border font-bold transition ${
                      isCompleted
                        ? "border-red-600 bg-red-600 text-white"
                        : isCurrent
                          ? "border-red-500 bg-red-950/40 text-white"
                          : "border-zinc-500 bg-black text-white"
                    }`}
                  >
                    {isCompleted ? "✓" : index + 1}
                  </span>

                  <div className="min-w-0 flex-1">
                    <span className="block text-lg font-semibold">{reading}</span>
                    {index === 0 && selectedDay.reading_note && (
                      <span className="mt-1 block text-xs font-semibold capitalize text-zinc-400">
                        {selectedDay.reading_note}
                      </span>
                    )}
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
                    {isLoading ? "Loading ESV audio" : isPlaying ? "Now playing" : hasEnded ? "Finished" : "Ready to resume"}
                  </p>
                  <p className="mt-1 text-lg font-bold">{currentPassage}</p>
                </div>
                <div className="rounded-full border border-zinc-800 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  {playbackRate}×
                </div>
              </div>

              <div className="mt-4 flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => seekBy(-15)}
                  disabled={currentPassageIndex === null || duration <= 0}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-zinc-800 text-xs font-bold text-zinc-300 transition hover:border-zinc-600 hover:bg-zinc-900 disabled:cursor-not-allowed disabled:opacity-40"
                  aria-label="Back 15 seconds"
                >
                  ↺15
                </button>

                <input
                  type="range"
                  min={0}
                  max={duration || 0}
                  step={1}
                  value={Math.min(currentTime, duration || 0)}
                  onChange={(event) => scrubTo(Number(event.target.value))}
                  disabled={duration <= 0}
                  className="min-w-0 flex-1 cursor-pointer accent-red-600 disabled:cursor-not-allowed disabled:opacity-40"
                  aria-label="Audio position"
                />

                <button
                  type="button"
                  onClick={() => seekBy(15)}
                  disabled={currentPassageIndex === null || duration <= 0}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-zinc-800 text-xs font-bold text-zinc-300 transition hover:border-zinc-600 hover:bg-zinc-900 disabled:cursor-not-allowed disabled:opacity-40"
                  aria-label="Forward 15 seconds"
                >
                  15↻
                </button>
              </div>

              <div className="mt-2 flex items-center justify-between text-xs font-medium text-zinc-400">
                <span>Elapsed {formatTime(currentTime)}</span>
                <span>
                  Remaining {formatTime(Math.max(duration - currentTime, 0))}
                </span>
              </div>
            </div>
          )}

          <div className="mt-6 grid grid-cols-2 gap-2 min-[480px]:grid-cols-[1fr_1.15fr_1fr]">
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
              className="col-span-2 row-start-1 min-[480px]:col-span-1 min-[480px]:row-auto min-w-0 rounded-xl bg-red-600 px-2 py-3 text-xs font-black uppercase transition hover:bg-red-500 active:scale-[0.99] sm:px-4 sm:text-sm sm:tracking-wide"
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
            ← Previous Day
          </button>
          <button
            type="button"
            onClick={() => moveDay(1)}
            disabled={selectedIndex === days.length - 1}
            className="rounded-xl border border-zinc-800 px-4 py-3 font-semibold text-zinc-300 transition hover:bg-zinc-900 disabled:cursor-not-allowed disabled:opacity-30"
          >
            Next Day →
          </button>
        </nav>

        <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => {
              if (!calendar.available) return;
              if (selectedDate !== today) resetPlayer();
              else if (currentPassageIndex !== null) return;
              setSelectedIndex(null);
            }}
            disabled={!calendar.available}
            className="text-sm font-semibold text-red-500 hover:text-red-400 disabled:hidden"
          >
            Return to today
          </button>
        </div>

        {streak && (
          <section
            aria-labelledby="listening-streak"
            className="mt-6 rounded-2xl border border-zinc-800 bg-zinc-950 p-4 sm:p-5"
          >
            <h2
              id="listening-streak"
              className="text-sm font-bold uppercase tracking-wider text-zinc-200"
            >
              Listening streak
            </h2>
            <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
              {[
                { label: "Current streak", value: streak.current },
                { label: "Longest streak", value: streak.longest },
                { label: "Days completed", value: streak.total },
              ].map(({ label, value }) => (
                <div
                  key={label}
                  className="rounded-xl border border-zinc-800 bg-black px-1 py-2"
                >
                  <dt className="text-xs text-zinc-400">{label}</dt>
                  <dd className="text-xl font-bold tabular-nums text-white">{value}</dd>
                </div>
              ))}
            </dl>

            <h3
              id="reading-week"
              className="mb-2 mt-4 text-xs font-semibold uppercase tracking-wider text-zinc-400"
            >
              {readingWeek.range}
            </h3>
            <ul
              aria-labelledby="reading-week"
              className="grid grid-cols-7 rounded-xl border border-zinc-800 bg-black px-1 py-2"
            >
              {readingWeek.dates.map((date) => {
                const { finished = 0, total = 0 } =
                  streak.progressByDate.get(date) ?? {};
                const completed = total > 0 && finished === total;
                const partial = !completed && finished > 0;
                const selected = date === selectedDate;
                const status = completed
                  ? "Completed"
                  : total
                    ? `${finished} of ${total} passages completed`
                    : "No reading scheduled";
                const description = `${formatDisplayDate(date)}: ${status}`;

                return (
                  <li
                    key={date}
                    title={description}
                    aria-current={selected ? "date" : undefined}
                    className="min-w-0 text-center text-xs"
                  >
                    <span className="sr-only">{description}</span>
                    <span
                      aria-hidden="true"
                      className={`block font-semibold ${selected ? "text-red-400" : "text-zinc-400"}`}
                    >
                      {date === today
                        ? "Today"
                        : shortWeekday.format(new Date(`${date}T12:00:00Z`))}
                    </span>
                    <span
                      aria-hidden="true"
                      className={`relative mx-auto mt-1.5 flex size-5 items-center justify-center overflow-hidden rounded-full border text-xs leading-none ${
                        completed
                          ? "border-emerald-600 bg-emerald-600 text-white"
                          : partial
                            ? "border-amber-400"
                            : "border-zinc-600"
                      } ${selected ? "ring-1 ring-red-400 ring-offset-2 ring-offset-black" : ""}`}
                    >
                      {completed && "\u2713"}
                      {partial && (
                        <span className="absolute inset-y-0 left-0 w-1/2 bg-amber-400" />
                      )}
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        <details className="mt-6 rounded-2xl border border-zinc-800 bg-zinc-950 p-5">
          <summary className="cursor-pointer list-none text-sm font-bold uppercase tracking-wider text-zinc-200">
            How to use this
          </summary>
          <div className="mt-4 space-y-2 text-sm leading-6 text-zinc-400">
            <p>Press <strong className="text-white">Play</strong> to start the selected day&apos;s reading in one tap.</p>
            <p>Each passage auto-advances to the next one and gets a checkmark when finished.</p>
            <p>Your playback speed, current passage, and playback position are remembered on this device.</p>
            <p>You can drag the timeline, skip forward or back 15 seconds, tap any passage, or jump between passages.</p>
          </div>
        </details>

        <footer className="mt-auto space-y-2 pt-10 text-center text-xs text-zinc-600">
          <p>
            {isForgeGuide
              ? `Reading schedule sourced from the ${selectedDay.date.slice(0, 4)} Forge Listening Guide.`
              : selectedDay.source}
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
      )}
    </main>
  );
}
