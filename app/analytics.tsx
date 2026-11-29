"use client";

import { RefObject, useEffect } from "react";

const id = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), x => x.toString(16).padStart(2, "0")).join("");

export function useListeningAnalytics(audioRef: RefObject<HTMLAudioElement | null>) {
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || navigator.doNotTrack === "1" || (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl) return;
    let queue = Promise.resolve();
    const send = (event: Record<string, unknown>) => {
      const body = JSON.stringify({ ...event, eventId: id() });
      // Same-origin only; no third-party analytics requests or precise location.
      queue = queue.then(async () => { await fetch("/api/analytics", { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true }); }).catch(() => {});
    };
    let source = "", listen = "", started = false, playing = false, lastTime = 0, lastWall = 0, seconds = 0;
    let ranges: [number, number][] = [];
    let readingDate = "", passage = "";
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
        readingDate = audio.dataset.readingDate || "";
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
  }, [audioRef]);
}
