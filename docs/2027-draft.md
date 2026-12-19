# 2027 community continuation · unofficial

The local caretaker schedule in [app/schedule.ts](../app/schedule.ts) combines the [2026 Forge Listening Guide](../data/forge-listening-guide-2026.json) with a separate [2027 community continuation](../data/forge-listening-guide-2027.json). All 730 dates are active locally. The [original draft](../data/forge-listening-guide-2027.draft.json) remains separate. Only the source label differs between the two 2027 files. The player shows the source for the selected day, including when resuming an older reading.

## Local inspection

Run these commands from the repository root in PowerShell to inspect January and test both calendars offline.

```powershell
(Get-Content -Raw data/forge-listening-guide-2027.json | ConvertFrom-Json) | Where-Object { $_.date -like '2027-01-*' } | Select-Object date, week, day_of_week, display_reading
node --test tests/guide-2027.mjs tests/rollover.mjs
```

The [schedule tests](../tests/guide-2027.mjs) check the combined dates, chapter sequence, historical passage positions, synthetic progress and both routes’ allowlists. They load the route logic with local substitutes for its dependencies. No HTTP handler runs. These checks do not verify audio delivery or browser playback.

## What 2026 establishes

All 365 dates follow a daily Psalm cycle starting at Psalm 1, wrapping after 150 and ending at Psalm 65. Weekends contain only a Psalm. Week 1 starts January 1 and the number advances on Mondays. Weekdays have two other chapters through Romans 3–4 on November 19 and one from Romans 5 on November 20 through James 5 on December 31. Each included book is complete. Same-book pairs share one slot. At a boundary each book gets a slot and the Psalm moves to the third slot.

## Community reading sequence

Use the Protestant 66-book order and chapter divisions, with Psalms reserved for the daily cycle. Use “Song of Solomon” for the eight-chapter book. Week 1 covers January 1–3, and week 53 begins December 27. All 104 weekend days are Psalm-only. Psalm 150 falls on March 26 and August 23, followed each time by Psalm 1.

| Weekday dates | Readings before the Psalm | Chapters |
| --- | --- | ---: |
| Jan 1 – Feb 23 | 1 Peter through Revelation, one per weekday | 38 |
| Feb 24 – Jun 2 | 1–2 Corinthians, Galatians, Ephesians, Philippians, Colossians, 1–2 Thessalonians, Philemon and Hebrews, one per weekday | 71 |
| Jun 3 – Dec 31 | Leviticus, Numbers, Deuteronomy, Esther, Job, Proverbs, Ecclesiastes, Song of Solomon, Isaiah and Jeremiah 1–38, two per weekday | 304 |

January 1 opens with 1 Peter 1 and Psalm 66. June 22 has three slots for Leviticus 27, Numbers 1 and Psalm 88. December 31 closes with Jeremiah 37–38 and Psalm 130.

For single-chapter books, a trailing 1 can mean verse 1. Both the audio reference and the display label use the full range in one slot. These are `2 John 1:1-13`, `3 John 1:1-15`, `Jude 1:1-25` and `Philemon 1:1-25`.

## Remaining after 2027

The two years together cover the New Testament. Excluding the repeating Psalms, 134 Old Testament chapters remain, equivalent to 67 paired weekdays. Continue with Jeremiah 39–52, Lamentations, Ezekiel, Hosea, Joel, Amos, Obadiah, Jonah, Micah, Nahum, Habakkuk, Zephaniah, Haggai, Zechariah and Malachi. Daniel was completed in 2026. The next daily Psalm would be 131.

For a future guide, use `Obadiah 1:1-21` for the full book and add it to that guide’s range checks. Obadiah has no 2027 slot.

## Local activation and rollback

Audio accepts a passage if it occurs anywhere in the shared schedule. Analytics requires a matching date and passage. January 1, 2027 now has a scheduled reading, so missing it breaks a streak once that day has ended. Unpublished dates after December 31, 2027 stay neutral.

The calendar change needs no storage migration. A saved reading still resolves by date and passage index. Keep all four browser records intact. Before any future change to published slots, compare ordered passages and plan a mapping for affected records.

To reverse local activation, remove the community import and its argument to `combineGuides` together. Retain both files and all saved records. Recheck 2026 resume and the archive fallback. The two-year activation assertions would then intentionally fail. This local change does not deploy the schedule.
