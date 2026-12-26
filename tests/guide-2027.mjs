import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import historic from "../data/forge-listening-guide-2026.json" with { type: "json" };
import official from "../data/forge-listening-guide-2027.json" with { type: "json" };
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

const { days, combineGuides, dayForDate, isForgeGuideDay, getGuideTheme } = load("schedule", {
  "../data/forge-listening-guide-2026.json": historic,
  "../data/forge-listening-guide-2027.json": official,
});
const { getListeningProgress, getReadingWeekDates } = load("listening-streak");

const passages = row => [row.reading_1, row.reading_2, row.reading_3].filter(Boolean);

test("both calendars have 365 consecutive dates and Monday weeks", () => {
  for (const [rows, year] of [[historic, 2026], [official, 2027]]) {
    assert.equal(rows.length, 365);
    let week = 1;
    for (const [i, row] of rows.entries()) {
      const date = new Date(Date.UTC(year, 0, i + 1));
      if (date.getUTCDay() === 1) week++;
      assert.equal(row.date, date.toISOString().slice(0, 10));
      assert.equal(row.week, String(week));
      assert.equal(row.day_of_week, date.toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" }));
      assert.ok(Object.values(row).every(value => typeof value === "string"));
      assert.ok(row.reading_1);
      if (year === 2026) {
        const list = passages(row);
        const psalm = "Psalm " + (i % 150 + 1);
        assert.equal(list.pop(), psalm, row.date);
        assert.ok(list.every(p => !p.startsWith("Psalm")), row.date);
        if ([0, 6].includes(date.getUTCDay())) assert.equal(list.length, 0);
        else {
          assert.ok(list.length > 0);
        }
        assert.deepEqual([row.reading_1, row.reading_2, row.reading_3],
          [...list, psalm, "", ""].slice(0, 3), row.date);
        assert.equal(row.display_reading, [list.join(", "), psalm].filter(Boolean).join(" & "), row.date);
      }
    }
  }
});

// Independent chapter inventory for the historical guide.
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

test("2026 still covers the same whole books", () => {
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
});

test("the official daily main reading and Proverbs assignments match the guide", () => {
  const counts = Array(32).fill(0);
  for (const row of official) {
    assert.equal(row.source, "2027 Forge Listening Guide");
    assert.equal(row.reading_3, "");
    assert.equal(row.display_reading, row.reading_1 + " & " + row.reading_2);
    const [, first, last = first] = row.reading_2.match(/^Proverbs (\d+)(?:-(\d+))?$/);
    for (let i = +first; i <= +last; i++) counts[i]++;
  }
  assert.deepEqual(counts.slice(1), Array(31).fill(12));
  const fixtures = [
    ["2027-01-01", "Psalm 1", "Proverbs 29"],
    ["2027-01-02", "Psalm 19", "Proverbs 30"],
    ["2027-01-03", "Psalm 119:1-16", "Proverbs 31"],
    ["2027-01-04", "Matthew 1", "Proverbs 1"],
    ["2027-04-03", "John 21", "Proverbs 28", "reread"],
    ["2027-05-01", "Leviticus 16; Leviticus 19; Leviticus 26", "Proverbs 1"],
    ["2027-09-09", "Philemon 1:1-25; Hebrews 1", "Proverbs 9"],
    ["2027-09-20", "1 John 4-5; 2 John 1:1-13", "Proverbs 20"],
    ["2027-09-21", "3 John 1:1-15; Jude 1:1-25; Revelation 1", "Proverbs 21"],
    ["2027-09-29", "John 15:1-17", "Proverbs 29", "reflect"],
    ["2027-09-30", "James 1:19-27", "Proverbs 30-31", "apply"],
    ["2027-12-31", "Revelation 22", "Proverbs 31"],
  ];
  for (const [date, main, wisdom, note] of fixtures) {
    const row = official.find(day => day.date === date);
    assert.deepEqual([row.reading_1, row.reading_2, row.reading_note], [main, wisdom, note]);
  }
  assert.equal(official.filter(row => row.reading_note).length, 3);
});

test("Forge attribution requires the matching year and source", () => {
  for (const day of days) assert.equal(isForgeGuideDay(day), true);
  assert.equal(isForgeGuideDay({ ...historic[0], source: official[0].source }), false);
  assert.equal(isForgeGuideDay({ ...official[0], source: historic[0].source }), false);
  assert.equal(isForgeGuideDay(draft[0]), false);
});

test("all historical rows are retained and no draft passage matches the same official date", () => {
  assert.equal(days.length, 730);
  assert.deepEqual([...days], [...historic, ...official]);
  assert.deepEqual([...combineGuides(official, historic)], [...days]);
  for (const row of official) {
    const old = draft.find(day => day.date === row.date);
    assert.ok(old);
    assert.ok(passages(row).every(passage => !passages(old).includes(passage)), row.date);
  }
});

test("one-time migration removes obsolete draft progress and preserves 2026 and new progress", () => {
  const { migrate2027Progress } = load("progress-migration", {
    "./schedule": { days },
    "./listening-streak": load("listening-streak"),
  });
  const historical = { "2026-12-31": [0, 1] };
  const state = new Map([
    ["forge-completion-map", JSON.stringify({ ...historical, "2027-01-01": [0, 1] })],
    ["forge-last-completed-day", "2027-01-01"],
    ["forge-player-progress", JSON.stringify({ date: "2027-01-02", passageIndex: 0, time: 20 })],
    ["forge-playback-rate", "1.5"],
  ]);
  const storage = { getItem: key => state.get(key) ?? null, setItem: (key, value) => state.set(key, value), removeItem: key => state.delete(key) };
  migrate2027Progress(storage);
  assert.deepEqual(JSON.parse(state.get("forge-completion-map")), historical);
  assert.equal(state.get("forge-last-completed-day"), "2026-12-31");
  assert.equal(state.has("forge-player-progress"), false);
  assert.equal(state.get("forge-playback-rate"), "1.5");
  state.set("forge-completion-map", JSON.stringify({ ...historical, "2027-01-01": [0] }));
  state.set("forge-player-progress", JSON.stringify({ date: "2027-01-01", passageIndex: 1, time: 10 }));
  const before = [...state];
  migrate2027Progress(storage);
  assert.deepEqual([...state], before);
  state.delete("forge-guide-2027-version");
  state.set("forge-player-progress", JSON.stringify({ date: "2026-12-31", passageIndex: 0, time: 20 }));
  migrate2027Progress(storage);
  assert.equal(JSON.parse(state.get("forge-player-progress")).date, "2026-12-31");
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

test("synthetic completion carries into 2027 and respects the official two-part days", () => {
  const schedule = days.map(row => ({ date: row.date, total: passages(row).length }));
  const saved = { "2026-12-30": [0, 1], "2026-12-31": [0, 1] };
  const before = structuredClone(saved);
  assert.equal(getListeningProgress(schedule, saved, "2027-01-01").current, 2);
  assert.equal(getListeningProgress(schedule, saved, "2027-01-02").current, 0);
  const updated = { ...saved, "2027-01-01": [0, 1], "2027-01-02": [0], "2027-06-22": [0, 1] };
  const result = getListeningProgress(schedule, updated, "2027-01-02");
  assert.equal(result.current, 3);
  assert.equal(result.total, 4);
  assert.equal(result.progressByDate.get("2027-06-22").total, 2);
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
  assert.ok(active.allowedPassages.has("Leviticus 16; Leviticus 19; Leviticus 26"));
  assert.ok(active.allowedPassages.has("3 John 1:1-15; Jude 1:1-25; Revelation 1"));
  assert.deepEqual([...active.allowedPassages].sort(), [...new Set(days.flatMap(passages))].sort());
  assert.equal(active.parseEvent({ ...event, passage: "Psalm 1", readingDate: "2028-01-01" }), undefined);
  assert.equal(active.parseEvent({ ...event, passage: "Psalm 19", readingDate: "2027-01-01" }), undefined);
  assert.equal(active.parseEvent({ ...event, passage: "1 Peter 1", readingDate: "2027-01-01" }), undefined);
});

test("official quarterly themes follow the selected date and the Forge 90 transition", () => {
  const fixtures = [
    ["2027-01-01", 1, "Follow the King"],
    ["2027-03-31", 1, "Follow the King"],
    ["2027-04-01", 1, "Follow the King"],
    ["2027-04-03", 1, "Follow the King"],
    ["2027-04-04", 2, "The Story of Israel"],
    ["2027-06-30", 2, "The Story of Israel"],
    ["2027-07-01", 3, "Kingdom Living"],
    ["2027-09-30", 3, "Kingdom Living"],
    ["2027-10-01", 4, "The Promise of a King"],
    ["2027-12-31", 4, "The Promise of a King"],
  ];
  for (const [date, quarter, title] of fixtures) {
    const day = days[dayForDate(days, date).index];
    const theme = getGuideTheme(day);
    assert.equal(theme.quarter, quarter);
    assert.equal(theme.title, title);
  }
  assert.equal(getGuideTheme(historic.at(-1)), null);
  assert.equal(getGuideTheme(draft[0]), null);
});
