import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import historic from "../data/forge-listening-guide-2026.json" with { type: "json" };
import community from "../data/forge-listening-guide-2027.json" with { type: "json" };
import draft from "../data/forge-listening-guide-2027.draft.json" with { type: "json" };

// Evaluate local modules with only the supplied imports. No request handlers run.
function load(file, imports = {}, extra = "") {
  const source = readFileSync(new URL("../app/" + file + ".ts", import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source + "\n" + extra, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  });
  const result = {};
  runInNewContext(outputText, {
    exports: result,
    require(id) {
      assert.ok(Object.hasOwn(imports, id), "Unexpected dependency " + id);
      return imports[id];
    },
  });
  return result;
}

const { days, combineGuides, dayForDate, isForgeGuideDay } = load("schedule", {
  "../data/forge-listening-guide-2026.json": historic,
  "../data/forge-listening-guide-2027.json": community,
});
const { getListeningProgress, getReadingWeekDates } = load("listening-streak");

const passages = row => [row.reading_1, row.reading_2, row.reading_3].filter(Boolean);

test("both calendars use complete dates, Monday weeks, daily Psalms and matching labels", () => {
  for (const [rows, year, start] of [[historic, 2026, 1], [community, 2027, 66]]) {
    assert.equal(rows.length, 365);
    let week = 1;
    let weekdays = 0;
    for (const [i, row] of rows.entries()) {
      const date = new Date(Date.UTC(year, 0, i + 1));
      if (date.getUTCDay() === 1) week++;
      assert.deepEqual(Object.keys(row).sort(), Object.keys(historic[0]).sort());
      assert.ok(Object.values(row).every(value => typeof value === "string"));
      assert.equal(row.date, date.toISOString().slice(0, 10));
      assert.equal(row.week, String(week), row.date);
      assert.equal(row.day_of_week, date.toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" }));
      const list = passages(row);
      const psalm = "Psalm " + ((start + i - 1) % 150 + 1);
      assert.equal(list.pop(), psalm, row.date);
      assert.ok(list.every(p => !p.startsWith("Psalm")), row.date);
      if ([0, 6].includes(date.getUTCDay())) assert.equal(list.length, 0);
      else {
        weekdays++;
        assert.ok(list.length > 0);
      }
      assert.deepEqual([row.reading_1, row.reading_2, row.reading_3],
        [...list, psalm, "", ""].slice(0, 3), row.date);
      assert.equal(row.display_reading, [list.join(", "), psalm].filter(Boolean).join(" & "), row.date);
      if (year === 2027) assert.equal(row.source, "2027 community continuation (unofficial)");
    }
    assert.equal(weekdays, 261);
  }
});

// Independent chapter inventory. Derive the omissions from the historical rows.
const ot = {
  Genesis: 50, Exodus: 40, Leviticus: 27, Numbers: 36, Deuteronomy: 34,
  Joshua: 24, Judges: 21, Ruth: 4, "1 Samuel": 31, "2 Samuel": 24,
  "1 Kings": 22, "2 Kings": 25, "1 Chronicles": 29, "2 Chronicles": 36,
  Ezra: 10, Nehemiah: 13, Esther: 10, Job: 42, Proverbs: 31, Ecclesiastes: 12,
  "Song of Solomon": 8, Isaiah: 66, Jeremiah: 52, Lamentations: 5, Ezekiel: 48,
  Daniel: 12, Hosea: 14, Joel: 3, Amos: 9, Obadiah: 1, Jonah: 4, Micah: 7,
  Nahum: 3, Habakkuk: 3, Zephaniah: 3, Haggai: 2, Zechariah: 14, Malachi: 4,
};
const nt = {
  Matthew: 28, Mark: 16, Luke: 24, John: 21, Acts: 28, Romans: 16,
  "1 Corinthians": 16, "2 Corinthians": 13, Galatians: 6, Ephesians: 6,
  Philippians: 4, Colossians: 4, "1 Thessalonians": 5, "2 Thessalonians": 3,
  "1 Timothy": 6, "2 Timothy": 4, Titus: 3, Philemon: 1, Hebrews: 13,
  James: 5, "1 Peter": 5, "2 Peter": 3, "1 John": 5, "2 John": 1,
  "3 John": 1, Jude: 1, Revelation: 22,
};

const fullBook = {
  "2 John": "2 John 1:1-13",
  "3 John": "3 John 1:1-15",
  Jude: "Jude 1:1-25",
  Philemon: "Philemon 1:1-25",
};

function expand(book) {
  if (fullBook[book]) return [fullBook[book]];
  return Array.from({ length: nt[book] ?? ot[book] }, (_, i) => book + " " + (i + 1));
}

test("2026 covers whole books and the continuation follows the exact omitted chapter sequence", () => {
  const seen = new Set();
  const history = [];
  for (const row of historic) {
    const chapters = [];
    for (const passage of passages(row).slice(0, -1)) {
      const [, book, first, last = first] = passage.match(/^(.+) (\d+)(?:-(\d+))?$/);
      seen.add(book);
      for (let i = +first; i <= +last; i++) chapters.push(book + " " + i);
    }
    if (chapters.length) assert.equal(chapters.length, row.date < "2026-11-20" ? 2 : 1);
    history.push(...chapters);
  }
  assert.deepEqual(history, [...seen].flatMap(expand));
  assert.equal(history.at(-1), "James 5");
  const omitted = book => !seen.has(book);
  const books = Object.keys(nt);
  const split = books.indexOf("1 Peter");
  const singles = [...books.slice(split), ...books.slice(0, split).filter(omitted)].flatMap(expand);
  const pairs = Object.keys(ot).filter(omitted).flatMap(expand);
  assert.equal(singles.length, 109);
  for (const row of community) {
    if (["Saturday", "Sunday"].includes(row.day_of_week)) continue;
    const main = passages(row).slice(0, -1);
    if (singles.length) assert.deepEqual(main, [singles.shift()], row.date);
    else {
      const [a, b] = pairs.splice(0, 2);
      const space = b.lastIndexOf(" ");
      const sameBook = a.slice(0, a.lastIndexOf(" ")) === b.slice(0, space);
      assert.deepEqual(main, sameBook ? [a + "-" + b.slice(space + 1)] : [a, b], row.date);
    }
  }
  assert.equal(singles.length, 0);
  assert.equal(pairs.length, 134);
  assert.equal(pairs[0], "Jeremiah 39");
});

test("single-chapter books each use one complete explicit verse range", () => {
  for (const [book, reference] of Object.entries(fullBook)) {
    const readings = community.flatMap(passages).filter(p => p.startsWith(book + " "));
    assert.deepEqual(readings, [reference]);
  }
});

test("Forge attribution requires a matching historical year and source", () => {
  for (const day of days) assert.equal(isForgeGuideDay(day), day.date.startsWith("2026-"));
  assert.equal(isForgeGuideDay({ ...historic[0], source: community[0].source }), false);
  assert.equal(isForgeGuideDay({ ...community[0], source: historic[0].source }), false);
});

test("the 730 active rows preserve 2026 and change only the draft source in 2027", () => {
  for (const row of draft) assert.match(row.source, /^Unofficial draft 2027/);
  assert.equal(days.length, 730);
  assert.deepEqual([...days], [...historic, ...community]);
  assert.deepEqual(community, draft.map(row => ({
    ...row, source: "2027 community continuation (unofficial)",
  })));
  assert.deepEqual([...combineGuides(community, historic)], [...days]);
});

test("the active schedule rolls over and retains historical passage positions", () => {
  for (const [date, index, available] of [
    ["2026-01-01", 0, true], ["2026-12-31", 364, true], ["2027-01-01", 365, true],
    ["2027-12-31", 729, true], ["2028-01-01", 729, false],
  ]) assert.deepEqual({ ...dayForDate(days, date) }, { index, available });
  const week = getReadingWeekDates("2027-01-01");
  assert.equal(week[0], "2026-12-28");
  assert.equal(week[6], "2027-01-03");
  const saved = { date: "2026-04-06", passageIndex: 1, time: 42 };
  const day = days[dayForDate(days, saved.date).index];
  assert.equal(passages(day)[saved.passageIndex], "Ruth 1");
});

test("synthetic completion carries into 2027 and respects split books and weekends", () => {
  const schedule = days.map(row => ({ date: row.date, total: passages(row).length }));
  const saved = { "2026-12-30": [0, 1], "2026-12-31": [0, 1] };
  const before = structuredClone(saved);
  assert.equal(getListeningProgress(schedule, saved, "2027-01-01").current, 2);
  assert.equal(getListeningProgress(schedule, saved, "2027-01-02").current, 0);
  const updated = { ...saved, "2027-01-01": [0, 1], "2027-01-02": [0], "2027-06-22": [0, 1] };
  const result = getListeningProgress(schedule, updated, "2027-01-02");
  assert.equal(result.current, 4);
  assert.equal(result.total, 4);
  assert.equal(result.progressByDate.get("2027-06-22").total, 3);
  assert.deepEqual(saved, before);
});

test("route allowlists accept active passages and reject mismatched dates offline", () => {
  function lists(rows) {
    const imports = {
      "../../schedule": { days: rows },
      "../rate-limit": { createRateLimiter: () => () => false },
      "next/server": {},
    };
    const { allowedPassages } = load("api/audio/route", imports, "export { allowedPassages };");
    const { parseEvent } = load("api/analytics/route", imports, "export { parseEvent };");
    return { allowedPassages, parseEvent };
  }
  const active = lists(days);
  const previous = lists(historic);
  const event = { type: "start", listen: "a".repeat(32), eventId: "b".repeat(32) };
  for (const row of days) {
    for (const passage of passages(row)) {
      const input = { ...event, passage, readingDate: row.date };
      assert.ok(active.allowedPassages.has(passage));
      assert.ok(active.parseEvent(input), row.date);
      if (row.date.startsWith("2027")) assert.equal(previous.parseEvent(input), undefined);
    }
  }
  assert.equal(previous.allowedPassages.has("1 Peter 1"), false);
  assert.ok(previous.allowedPassages.has("Psalm 66"));
  assert.equal(previous.parseEvent({ ...event, passage: "Psalm 66", readingDate: "2027-01-01" }), undefined);
  for (const [book, reference] of Object.entries(fullBook)) {
    assert.ok(active.allowedPassages.has(reference));
    assert.equal(active.allowedPassages.has(book + " 1"), false);
  }
  assert.deepEqual([...active.allowedPassages].sort(), [...new Set(days.flatMap(passages))].sort());
  assert.equal(active.allowedPassages.has("Jeremiah 39"), false);
  assert.equal(active.parseEvent({ ...event, passage: "Psalm 131", readingDate: "2028-01-01" }), undefined);
  assert.equal(active.parseEvent({ ...event, passage: "1 Peter 1", readingDate: "2027-01-02" }), undefined);
});
