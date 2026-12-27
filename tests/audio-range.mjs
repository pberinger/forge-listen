import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import guide from "../data/forge-listening-guide-2027.json" with { type: "json" };

test("audio forwards 2027 references unchanged and preserves seek ranges", async () => {
  const source = readFileSync(new URL("../app/api/audio/route.ts", import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const route = {};
  const imports = {
    "next/server": { NextResponse: Response },
    "../../schedule": { days: guide },
    "../rate-limit": { createRateLimiter: () => () => true },
  };
  const calls = [];
  runInNewContext(outputText, {
    exports: route, require: id => imports[id],
    URL, Headers, AbortController, AbortSignal, ReadableStream, setTimeout, clearTimeout,
    process: { env: { ESV_API_KEY: "unused-test-placeholder" } },
    fetch: async (url, options) => {
      calls.push([url.searchParams.get("q"), options.headers.get("range")]);
      return new Response(Uint8Array.of(4, 5), {
        status: 206,
        headers: { "Content-Type": "audio/mpeg", "Content-Range": "bytes 4-5/10" },
      });
    },
  });
  for (const day of guide) {
    for (const passage of [day.reading_1, day.reading_2]) {
      const nextUrl = new URL("http://localhost/api/audio");
      nextUrl.searchParams.set("q", passage);
      const request = new Request(nextUrl, { headers: { Range: "bytes=4-5" } });
      const result = await route.GET(Object.assign(request, { nextUrl }));
      assert.deepEqual(calls.pop(), [passage, "bytes=4-5"], day.date);
      assert.equal(result.status, 206);
      assert.equal(result.headers.get("content-range"), "bytes 4-5/10");
      assert.deepEqual([...await result.bytes()], [4, 5]);
    }
  }
});
