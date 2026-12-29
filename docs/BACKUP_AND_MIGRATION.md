# Backup, Storage & Migration Guide

## Storage Key & Schema Versions

- **Active key:** `farsiflow_v2` (schema `version: 3`)
- **Legacy migration key:** `farsiflow_v1` (auto-migrated non-destructively when `farsiflow_v2` is absent)
- **Corruption recovery key:** `farsiflow_v2_corrupt_backup` (preserves raw unparseable JSON before falling back to defaults)

## State Schema (v3)

- `xp`, `streak`, `lastStudyDay` (`YYYY-MM-DD`), `onboarded`
- `daily`: `{ d, count, goal }`
- `activity`: rolling 120-day map (`YYYY-MM-DD -> count`)
- `done`, `learned`, `weak`, `stars`: strictly sanitized maps (prototype keys stripped, valid IDs and bounds enforced)
- `srs`: canonical SM-2 cards (`itemId`, `intervalDays`, `repetitions`, `easeFactor`, `dueAt`, `lastReviewedAt`) synchronized with legacy aliases (`interval`, `reps`, `ease`, `due`)
- `reviewHistory`: capped at latest 500 events (`itemId`, `reviewedAt`, `rating`, `exerciseType`, `responseTimeMs`)
- `set`: `{ tr, cognates, snd, haptic, autoPlay, theme, speed }` (legacy Gemini keys are scrubbed automatically)

## Backup Integrity

- New exports (v3) compute a deterministic SHA-256 hash stored in `integrity: "sha256:<hex>"` via Web Crypto when available.
- Legacy v1/v2 backups without `integrity` remain fully importable.
- If a backup includes an `integrity` hash that does not match `progress`, import is rejected and existing learner progress is preserved untouched.
- Maximum accepted backup file size is 5 MB.

## Stable Content IDs & Migration Map

`www/data/curriculum.json` carries explicit `stableId` values on units and `id` values on every word/sentence. `www/data/id-migration.json` maps every legacy positional ID (`uXwY`, `uXsY`, `uXlZ`) to its stable ID, and `migrateLegacyIds(progress, idMap)` in `www/js/services/storage.js` remaps progress non-destructively.
