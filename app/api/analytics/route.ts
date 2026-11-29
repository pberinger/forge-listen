import { NextRequest } from "next/server";
import schedule from "../../../data/forge-listening-guide-2026.json";
import { createRateLimiter } from "../rate-limit";

export const runtime = "nodejs";

const MAX_EVENT_BYTES = 2_048;
const EVENT_ID = /^[0-9a-f]{32}$/;
const allowAnalyticsRequest = createRateLimiter(120, 1_200);
const readingsByDate = new Map(
  schedule.map(({ date, reading_1, reading_2, reading_3 }) => [
    date,
    [reading_1, reading_2, reading_3].filter(Boolean),
  ]),
);

function parseEvent(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return;
  const { type, listen, passage, readingDate, seconds, eventId } = value as Record<string, unknown>;

  if (type !== "start" && type !== "progress" && type !== "complete") return;
  if (typeof listen !== "string" || !EVENT_ID.test(listen) ||
      typeof eventId !== "string" || !EVENT_ID.test(eventId)) return;
  if (typeof readingDate !== "string" || typeof passage !== "string" ||
      !readingsByDate.get(readingDate)?.includes(passage)) return;

  const event = { type, listen, passage, readingDate, eventId };
  if (type !== "progress") return seconds === undefined ? event : undefined;
  if (typeof seconds === "number" && Number.isFinite(seconds) && seconds > 0 && seconds <= 60) {
    return { ...event, seconds };
  }
}

export async function POST(request: NextRequest) {
  const endpoint = process.env.ANALYTICS_URL;
  const token = process.env.ANALYTICS_TOKEN;
  const environment = process.env.ANALYTICS_ENV || "development";
  if (!endpoint || !token) return new Response(null, { status: 204 });

  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (!host || (origin !== "https://" + host &&
      (environment === "production" || origin !== "http://" + host))) {
    return new Response(null, { status: 403 });
  }
  if (request.headers.get("dnt") === "1" || request.headers.get("sec-gpc") === "1") {
    return new Response(null, { status: 204 });
  }
  if (!allowAnalyticsRequest(request.headers)) {
    return new Response(null, { status: 429, headers: { "Retry-After": "60" } });
  }
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    return new Response(null, { status: 415 });
  }
  if (Number(request.headers.get("content-length")) > MAX_EVENT_BYTES) {
    return new Response(null, { status: 413 });
  }

  const reader = request.body?.getReader();
  if (!reader) return new Response(null, { status: 400 });
  const chunks: Uint8Array[] = [];
  let length = 0;
  let event;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.length;
      if (length > MAX_EVENT_BYTES) {
        void reader.cancel().catch(() => {});
        return new Response(null, { status: 413 });
      }
      chunks.push(value);
    }
    event = parseEvent(JSON.parse(Buffer.concat(chunks).toString("utf8")));
  } catch {
    return new Response(null, { status: 400 });
  }
  if (!event) return new Response(null, { status: 400 });

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
      body: JSON.stringify({ event, environment }),
      redirect: "error",
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(2_000)]),
    });
    void response.body?.cancel().catch(() => {});
    return new Response(null, { status: response.ok ? 204 : response.status === 400 ? 400 : 503 });
  } catch {
    return new Response(null, { status: 503 });
  }
}
