import { NextRequest, NextResponse } from "next/server";
import schedule from "../../../data/forge-listening-guide-2026.json";

export const dynamic = "force-dynamic";

const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 30;

const allowedPassages = new Set(
  schedule.flatMap((day) =>
    [day.reading_1, day.reading_2, day.reading_3].filter(Boolean),
  ),
);

type RateLimitEntry = {
  count: number;
  windowStart: number;
};

const rateLimitMap = new Map<string, RateLimitEntry>();

function getClientIp(request: NextRequest) {
  const realIp = request.headers.get("x-real-ip");

  if (realIp) {
    return realIp.trim();
  }

  const forwardedFor = request.headers.get("x-forwarded-for");

  if (forwardedFor) {
    const addresses = forwardedFor.split(",");
    return addresses[addresses.length - 1].trim();
  }

  return "unknown";
}

function isRateLimited(ip: string) {
  const now = Date.now();
  const existing = rateLimitMap.get(ip);

  if (!existing) {
    rateLimitMap.set(ip, {
      count: 1,
      windowStart: now,
    });

    return false;
  }

  if (now - existing.windowStart >= RATE_LIMIT_WINDOW_MS) {
    rateLimitMap.set(ip, {
      count: 1,
      windowStart: now,
    });

    return false;
  }

  existing.count += 1;

  return existing.count > RATE_LIMIT_MAX_REQUESTS;
}

export async function GET(request: NextRequest) {
  const passage = request.nextUrl.searchParams.get("q")?.trim();
  const apiKey = process.env.ESV_API_KEY;
  const clientIp = getClientIp(request);

  if (isRateLimited(clientIp)) {
    return NextResponse.json(
      {
        error:
          "Too many audio requests. Please wait a moment before trying again.",
      },
      {
        status: 429,
        headers: {
          "Retry-After": "60",
        },
      },
    );
  }

  if (!passage) {
    return NextResponse.json(
      { error: "A Bible passage is required." },
      { status: 400 },
    );
  }

  if (!allowedPassages.has(passage)) {
    return NextResponse.json(
      { error: "That passage is not part of the Forge reading schedule." },
      { status: 403 },
    );
  }

  if (!apiKey) {
    return NextResponse.json(
      {
        error:
          "The ESV API key is missing. Confirm that .env.local contains ESV_API_KEY and restart the development server.",
      },
      { status: 500 },
    );
  }

  const esvUrl = new URL("https://api.esv.org/v3/passage/audio/");
  esvUrl.searchParams.set("q", passage);

  const requestRange = request.headers.get("range");

  const esvHeaders: Record<string, string> = {
    Authorization: `Token ${apiKey}`,
  };

  if (requestRange) {
    esvHeaders.Range = requestRange;
  }

  try {
    const response = await fetch(esvUrl, {
      headers: esvHeaders,
      redirect: "follow",
      cache: "no-store",
    });

    if (!response.ok) {
      const details = await response.text();

      console.error("ESV audio request failed", {
        passage,
        status: response.status,
        contentType: response.headers.get("content-type"),
        details,
      });

      return NextResponse.json(
        {
          error: `Crossway could not provide audio for "${passage}".`,
        },
        { status: response.status },
      );
    }

    const contentType = response.headers.get("content-type") ?? "";

    if (!contentType.toLowerCase().includes("audio")) {
      const details = await response.text();

      console.error("ESV returned a non-audio response", {
        passage,
        contentType,
        details,
      });

      return NextResponse.json(
        {
          error:
            "Crossway returned a response, but it was not a playable audio file.",
        },
        { status: 502 },
      );
    }

    const responseHeaders = new Headers();

    responseHeaders.set(
      "Content-Type",
      contentType || "audio/mpeg",
    );

    responseHeaders.set(
      "Cache-Control",
      "private, no-store",
    );

    responseHeaders.set(
      "Accept-Ranges",
      response.headers.get("accept-ranges") || "bytes",
    );

    const contentLength = response.headers.get("content-length");

    if (contentLength) {
      responseHeaders.set("Content-Length", contentLength);
    }

    const contentRange = response.headers.get("content-range");

    if (contentRange) {
      responseHeaders.set("Content-Range", contentRange);
    }

    return new NextResponse(response.body, {
      status: response.status,
      headers: responseHeaders,
    });
  } catch (error) {
    console.error("Unable to contact the ESV API", error);

    return NextResponse.json(
      { error: "Unable to contact the ESV audio service." },
      { status: 502 },
    );
  }
}