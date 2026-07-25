import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const passage = request.nextUrl.searchParams.get("q")?.trim();
  const apiKey = process.env.ESV_API_KEY;

  if (!passage) {
    return NextResponse.json(
      { error: "A Bible passage is required." },
      { status: 400 },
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

  try {
    const response = await fetch(esvUrl, {
      headers: {
        Authorization: `Token ${apiKey}`,
      },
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

    const bytes = await response.arrayBuffer();

    return new NextResponse(bytes, {
      status: 200,
      headers: {
        "Content-Type": contentType || "audio/mpeg",
        "Content-Length": String(bytes.byteLength),
        "Cache-Control": "private, no-store",
        "Accept-Ranges": "bytes",
      },
    });
  } catch (error) {
    console.error("Unable to contact the ESV API", error);

    return NextResponse.json(
      { error: "Unable to contact the ESV audio service." },
      { status: 502 },
    );
  }
}
