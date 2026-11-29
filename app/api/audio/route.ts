import { NextRequest, NextResponse } from "next/server";
import schedule from "../../../data/forge-listening-guide-2026.json";
import { createRateLimiter } from "../rate-limit";

export const dynamic = "force-dynamic";

const allowAudioRequest = createRateLimiter(30, 600);
const UPSTREAM_TIMEOUT_MS = 12_000;
const AUDIO_RANGE = /^bytes=(?:\d{1,16}-\d{0,16}|-\d{1,16})$/;
const AUDIO_TYPE = /^audio\/[a-z0-9.+-]+$/;

const allowedPassages = new Set(
  schedule.flatMap((day) =>
    [day.reading_1, day.reading_2, day.reading_3].filter(Boolean),
  ),
);

function streamAudio(body: ReadableStream<Uint8Array>, upstream: AbortController) {
  const reader = body.getReader();
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      const timer = setTimeout(() => upstream.abort(), UPSTREAM_TIMEOUT_MS);
      try {
        const chunk = await reader.read();
        if (chunk.done) controller.close();
        else controller.enqueue(chunk.value);
      } finally {
        clearTimeout(timer);
      }
    },
    cancel() {
      upstream.abort();
      return reader.cancel().catch(() => {});
    },
  });
}

export async function GET(request: NextRequest) {
  if (!allowAudioRequest(request.headers)) {
    return NextResponse.json(
      { error: "Too many audio requests. Please wait a moment before trying again." },
      { status: 429, headers: { "Retry-After": "60" } },
    );
  }

  const passage = request.nextUrl.searchParams.get("q")?.trim();
  if (!passage) {
    return NextResponse.json({ error: "A Bible passage is required." }, { status: 400 });
  }
  if (!allowedPassages.has(passage)) {
    return NextResponse.json(
      { error: "That passage is not part of the Forge reading schedule." },
      { status: 403 },
    );
  }

  const apiKey = process.env.ESV_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: "Audio is unavailable." }, { status: 500 });
  }

  const range = request.headers.get("range");
  if (range && !AUDIO_RANGE.test(range)) {
    return NextResponse.json({ error: "Unsupported byte range." }, { status: 400 });
  }

  const esvUrl = new URL("https://api.esv.org/v3/passage/audio/");
  esvUrl.searchParams.set("q", passage);
  const headers = new Headers({ Authorization: "Token " + apiKey, "Accept-Encoding": "identity" });
  if (range) headers.set("Range", range);

  const upstream = new AbortController();
  const timer = setTimeout(() => upstream.abort(), UPSTREAM_TIMEOUT_MS);
  try {
    const response = await fetch(esvUrl, {
      headers,
      cache: "no-store",
      signal: AbortSignal.any([request.signal, upstream.signal]),
    });
    clearTimeout(timer);

    if (!response.ok) {
      upstream.abort();
      console.error("ESV audio request failed", { passage, status: response.status });
      return NextResponse.json(
        { error: 'Crossway could not provide audio for "' + passage + '".' },
        { status: response.status },
      );
    }

    const contentType = response.headers.get("content-type")?.split(";")[0].trim().toLowerCase() ?? "";
    const encoding = response.headers.get("content-encoding")?.trim().toLowerCase();
    const identityEncoding = !encoding || encoding === "identity";
    const contentRange = response.headers.get("content-range");
    if (!AUDIO_TYPE.test(contentType) || !response.body ||
        (response.status === 206 && (!contentRange || !identityEncoding))) {
      upstream.abort();
      console.error("ESV returned an invalid audio response", { passage, status: response.status });
      return NextResponse.json(
        { error: "Crossway returned a response, but it was not a playable audio file." },
        { status: 502 },
      );
    }

    const responseHeaders = new Headers({
      "Content-Type": contentType,
      "Cache-Control": "private, no-store",
      "Accept-Ranges": response.headers.get("accept-ranges") || "bytes",
    });
    const contentLength = response.headers.get("content-length");
    if (contentLength && identityEncoding) {
      responseHeaders.set("Content-Length", contentLength);
    }
    if (contentRange && response.status === 206) {
      responseHeaders.set("Content-Range", contentRange);
    }

    return new NextResponse(streamAudio(response.body, upstream), {
      status: response.status,
      headers: responseHeaders,
    });
  } catch {
    upstream.abort();
    if (!request.signal.aborted) console.error("Unable to contact the ESV audio service", { passage });
    return NextResponse.json(
      { error: "Unable to contact the ESV audio service." },
      { status: 502 },
    );
  } finally {
    clearTimeout(timer);
  }
}
