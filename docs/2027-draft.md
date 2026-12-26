# 2027 Forge Listening Guide

The official 2027 guide replaces the temporary local community continuation. The [active schedule](../data/forge-listening-guide-2027.json) contains all 365 dates from the official app-import CSV, cross-checked against the published guide PDF. The [superseded draft](../data/forge-listening-guide-2027.draft.json) is retained for historical comparison only and is not imported by the app.

## Import rules

- Keep the 2026 schedule unchanged.
- Each 2027 date has a main reading followed by Proverbs. Semicolon-separated main references stay grouped in one audio request and in the supplied order.
- For single-chapter books, expand chapter-only references to the complete explicit verse range.
- Preserve the three reread, reflect and apply notes as metadata, not audio queries.
- Week 1 starts January 1, and subsequent weeks start Mondays.
- Each chapter of Proverbs occurs exactly 12 times, for 372 assigned chapters.

## Verification and deployment

Run `node --test tests/guide-2027.mjs tests/rollover.mjs` and `npm run build`. Test the January 1 rollover, 2026 resume, Proverbs advancement, a compound reading (including September 21), and reading notes in the local dev environment before deploying. Offline tests validate allowlists, not actual Crossway audio coverage.

The official plan replaces every draft day's passages. The one-time browser migration clears only obsolete 2027 completion and resume indexes, preserves other years and playback preferences, and restores the last completed day from remaining history when needed. New official progress is retained after the migration. Do not roll back to the draft without planning for the inverse migration.
