import {test} from "node:test";
import assert from "node:assert/strict";
import ts from "typescript";
import fs from "node:fs";
import path from "node:path";
import {createRequire} from "node:module";
import historic from "../data/forge-listening-guide-2026.json" with {type:"json"};
function load(name) {
  const file = path.resolve(import.meta.dirname, "../app", name + ".ts");
  const js = ts.transpileModule(fs.readFileSync(file, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true }
  }).outputText;
  const result = {};
  new Function("exports", "require", js)(result, createRequire(file));
  return result;
}
const {days, combineGuides, dayForDate} = load("schedule");
const {getListeningProgress, getListeningStreak, getReadingWeekDates} = load("listening-streak");
const fixture = date => ({...historic[0], date, reading_1:"Test passage"});
const joint = combineGuides([fixture("2027-01-02"),fixture("2027-01-01")], historic);
test("original dates, passages and positions remain unchanged",()=>{
  assert.equal(historic.length,365);
  assert.deepEqual(days.filter(d=>d.date.startsWith("2026-")), historic);
  assert.deepEqual(joint.slice(0,365),historic);
});
test("unpublished dates use a labeled archive, including gaps",()=>{
  assert.deepEqual(dayForDate(historic,"2027-01-01"),{index:364,available:false});
  assert.deepEqual(dayForDate(historic,"2025-12-31"),{index:0,available:false});
  assert.deepEqual(dayForDate([historic[0],historic[2]],"2026-01-02"),{index:0,available:false});
});
test("approved readings win at the year boundary",()=>{
  ["2026-12-31","2027-01-01","2027-01-02"].forEach((date,i)=>assert.deepEqual(dayForDate(joint,date),{index:364+i,available:true}));
});
test("streaks and weekly dates cross calendar years",()=>{
  const dates=["2026-12-30","2026-12-31","2027-01-01"];
  assert.deepEqual(getListeningStreak(dates,"2027-01-02",[...dates,"2027-01-02"]),{current:3,longest:3,total:3});
  assert.deepEqual(getReadingWeekDates(dates[2]).slice(2,5), dates);
});
test("invalid guide rows fail validation",()=>{
  assert.throws(()=>combineGuides(historic,[historic[0]]));
  assert.throws(()=>combineGuides([fixture("2027-02-29")]));
  assert.throws(()=>combineGuides([]));
});

test("a completed December streak holds until another reading is published", () => {
  const dates = ["2026-12-30", "2026-12-31"];
  for (const today of ["2026-12-31", "2027-01-01", "2027-02-15"]) {
    assert.deepEqual(getListeningStreak(dates, today, dates), {
      current: 2, longest: 2, total: 2,
    });
  }
  // A missed December 31 still counts as a miss once that day has ended.
  assert.deepEqual(getListeningStreak([dates[0]], "2027-01-01", dates), {
    current: 0, longest: 1, total: 1,
  });
});

test("only published readings extend a streak across an internal gap", () => {
  const dates = ["2027-03-01", "2027-03-02", "2027-03-08"];
  const firstTwo = dates.slice(0, 2);
  for (const today of ["2027-03-06", "2027-03-08"]) {
    assert.deepEqual(getListeningStreak(firstTwo, today, dates), {
      current: 2, longest: 2, total: 2,
    });
  }
  assert.deepEqual(getListeningStreak([...dates, "2027-03-04"], "2027-03-08", dates), {
    current: 3, longest: 3, total: 3,
  });
});

test("a missed scheduled day breaks the run even between gaps", () => {
  const dates = ["2027-04-01", "2027-04-02", "2027-04-05", "2027-04-09"];
  const completed = dates.slice(0, 2);
  assert.deepEqual(getListeningStreak(completed, "2027-04-06", dates), {
    current: 0, longest: 2, total: 2,
  });
  assert.deepEqual(getListeningStreak([...completed, dates[3]], dates[3], dates), {
    current: 1, longest: 2, total: 3,
  });
});

test("future completions affect longest and total but never inflate current", () => {
  const dates = ["2027-05-01", "2027-05-02", "2027-05-03"];
  assert.deepEqual(getListeningStreak(dates, "2027-04-30", dates), {
    current: 0, longest: 3, total: 3,
  });
  assert.deepEqual(getListeningStreak(dates, dates[0], dates), {
    current: 1, longest: 3, total: 3,
  });
});

test("saved passage indexes distinguish partial readings from unpublished dates", () => {
  const schedule = [
    { date: "2026-12-31", total: 2 },
    { date: "2027-01-04", total: 2 },
  ];
  const saved = {
    "2026-12-31": [1, 0],
    "2027-01-02": [0],
    "2027-01-04": [0, 0, 5],
  };
  const original = structuredClone(saved);
  const today = getListeningProgress(schedule, saved, "2027-01-04");
  assert.deepEqual(today.progressByDate.get("2027-01-04"), { finished: 1, total: 2 });
  assert.equal(today.progressByDate.has("2027-01-02"), false);
  assert.equal(today.current, 1);
  assert.equal(today.total, 1);
  assert.equal(getListeningProgress(schedule, saved, "2027-01-05").current, 0);
  assert.deepEqual(saved, original);

  const finished = { ...saved, "2027-01-04": [0, 1] };
  const next = getListeningProgress(schedule, finished, "2027-01-05");
  assert.equal(next.current, 2);
  assert.equal(next.longest, 2);
  assert.equal(next.total, 2);
});
