"use client";

import { RefObject, useEffect, useState } from "react";

const preferenceKey = "forge-analytics-consent";
const visitorKey = "forge-analytics-visitor";
const id = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), x => x.toString(16).padStart(2, "0")).join("");

export function useListeningAnalytics(audioRef: RefObject<HTMLAudioElement | null>) {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => { try { setEnabled(localStorage.getItem(preferenceKey) === "yes"); } catch { /* Private browsers may block storage. */ } }, []);
  function choose(value: boolean) {
    try { localStorage.setItem(preferenceKey, value ? "yes" : "no"); if (!value) localStorage.removeItem(visitorKey); } catch { return; }
    setEnabled(value);
  }
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !enabled || navigator.doNotTrack === "1" || (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl) return;
    let visitor: string | null;
    try { visitor = localStorage.getItem(visitorKey); if (!visitor) { visitor = id(); localStorage.setItem(visitorKey, visitor); } } catch { return; }
    let queue = Promise.resolve();
    const send = (event: Record<string, unknown>) => {
      const body = JSON.stringify({ ...event, visitor, eventId: id() });
      // Same-origin only; no third-party analytics requests or precise location.
      queue = queue.then(async () => { await fetch("/api/analytics", { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true }); }).catch(() => {});
    };
    send({ type: "visit" });
    let source = "", listen = "", started = false, playing = false, lastTime = 0, lastWall = 0, seconds = 0;
    let ranges: [number, number][] = [];
    let readingDate = "", passage = "", passageCount = 0;
    const capture = () => {
      const now = performance.now(), current = audio.currentTime;
      if (playing && !audio.seeking && lastWall && current > lastTime) {
        const elapsed = Math.min((now - lastWall) / 1000, 30);
        const media = current - lastTime;
        // Seek jumps cannot manufacture listening time or completion.
        if (media <= elapsed * audio.playbackRate + 1) {
          seconds += Math.min(elapsed, media / audio.playbackRate);
          ranges.push([lastTime, current]);
        }
      }
      lastTime = current; lastWall = now;
    };
    const flush = () => {
      if (seconds < 0.1 || !started) return;
      send({ type: "progress", listen, passage, readingDate, seconds: Math.min(seconds, 60) }); seconds = 0;
    };
    const playingHandler = () => {
      if (audio.currentSrc !== source || audio.ended || !listen) {
        capture(); flush(); source = audio.currentSrc; listen = id(); ranges = []; started = false;
        passage = new URL(source, location.href).searchParams.get("q") || "";
        readingDate = audio.dataset.readingDate || ""; passageCount = Number(audio.dataset.passageCount || 0);
      }
      if (!started) { send({ type: "start", listen, passage, readingDate }); started = true; }
      playing = true; lastTime = audio.currentTime; lastWall = performance.now();
    };
    const pause = () => { capture(); playing = false; flush(); };
    const loadStart = () => { capture(); playing = false; flush(); listen = ""; started = false; seconds = 0; };
    const seeking = () => { capture(); lastTime = audio.currentTime; lastWall = performance.now(); };
    const ended = () => {
      pause();
      const merged: [number, number][] = [];
      for (const range of ranges.sort((a,b) => a[0] - b[0])) {
        const previous = merged[merged.length - 1];
        if (previous && range[0] <= previous[1]) previous[1] = Math.max(previous[1], range[1]); else merged.push([...range]);
      }
      const coverage = merged.reduce((n,r) => n + r[1] - r[0], 0);
      if (started && Number.isFinite(audio.duration) && audio.duration > 0 && coverage >= audio.duration * 0.9) {
        send({ type: "complete", listen, passage, readingDate });
        try {
          const key = "forge-analytics-day-" + readingDate;
          const completed: string[] = JSON.parse(sessionStorage.getItem(key) || "[]");
          if (!completed.includes(passage)) completed.push(passage);
          sessionStorage.setItem(key, JSON.stringify(completed));
          if (completed.length >= passageCount && passageCount > 0) send({ type: "day_complete", readingDate });
        } catch { /* Analytics must never interrupt playback. */ }
      }
      listen = ""; started = false;
    };
    const unload = () => { capture(); flush(); };
    const timer = window.setInterval(() => { capture(); flush(); }, 15000);
    audio.addEventListener("playing", playingHandler);
    audio.addEventListener("loadstart", loadStart);
    audio.addEventListener("timeupdate", capture);
    audio.addEventListener("pause", pause);
    audio.addEventListener("waiting", pause);
    audio.addEventListener("seeking", seeking);
    audio.addEventListener("ended", ended);
    window.addEventListener("pagehide", unload);
    return () => {
      clearInterval(timer); audio.removeEventListener("playing", playingHandler); audio.removeEventListener("timeupdate", capture);
      audio.removeEventListener("loadstart", loadStart);
      audio.removeEventListener("pause", pause); audio.removeEventListener("waiting", pause); audio.removeEventListener("seeking", seeking);
      audio.removeEventListener("ended", ended); window.removeEventListener("pagehide", unload);
    };
  }, [enabled, audioRef]);
  return { enabled, choose };
}

export function AnalyticsPreference({ enabled, choose }: { enabled: boolean; choose: (value: boolean) => void }) {
  return <details className="mt-6 rounded-2xl border border-zinc-800 bg-zinc-950 p-5">
    <summary className="cursor-pointer text-sm font-bold text-zinc-200">Help improve Listen</summary>
    <p className="mt-3 text-sm leading-6 text-zinc-400">Optional usage statistics help us improve playback. If enabled, we count visits, play starts, listening time and completed passages, with browser/device type and approximate IP-based location. A random identifier estimates returning browsers. Statistics stay on our server for 90 days; no precise GPS location or full IP address is saved in these analytics. Existing server request logs are separate. Do Not Track and Global Privacy Control are respected.</p>
    <label className="mt-4 flex items-center gap-3 text-sm text-zinc-200"><input type="checkbox" checked={enabled} onChange={e => choose(e.target.checked)} />Share optional usage statistics</label>
  </details>;
}
