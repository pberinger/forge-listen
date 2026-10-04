import { NextRequest } from "next/server";

export const runtime = "nodejs";
export async function POST(request: NextRequest) {
  const endpoint = process.env.ANALYTICS_URL;
  const token = process.env.ANALYTICS_TOKEN;
  if (!endpoint || !token) return new Response(null, { status: 204 });
  const origin = request.headers.get("origin");
  try {
    if (!origin || new URL(origin).host !== request.headers.get("host") || !["http:", "https:"].includes(new URL(origin).protocol)) return new Response(null, { status: 403 });
  } catch { return new Response(null, { status: 403 }); }
  if (request.headers.get("dnt") === "1" || request.headers.get("sec-gpc") === "1") return new Response(null, { status: 204 });
  try {
    if (!request.headers.get("content-type")?.startsWith("application/json")) return new Response(null, { status: 415 });
    const reader = request.body?.getReader();
    if (!reader) return new Response(null, { status: 400 });
    const chunks: Uint8Array[] = []; let length = 0;
    while (true) {
      const { done, value } = await reader.read(); if (done) break;
      length += value.length; if (length > 2048) { await reader.cancel(); return new Response(null, { status: 413 }); }
      chunks.push(value);
    }
    const text = Buffer.concat(chunks).toString("utf8");
    const event = JSON.parse(text);
    // Production is reachable only through NPM, which replaces X-Real-IP.
    // Preview deliberately does not trust client-supplied forwarding headers.
    const ip = process.env.ANALYTICS_ENV === "production" ? request.headers.get("x-real-ip") || "" : "";
    const response = await fetch(endpoint, {
      method: "POST", headers: { "Content-Type": "application/json", "Authorization": "Bearer " + token },
      body: JSON.stringify({ event, ip, ua: (request.headers.get("user-agent") || "").slice(0,512), environment: process.env.ANALYTICS_ENV || "development" }),
      signal: AbortSignal.timeout(2000),
    });
    return new Response(null, { status: response.ok ? 204 : response.status === 400 ? 400 : 503 });
  } catch { return new Response(null, { status: 503 }); }
}
