# Content Guide

## Curriculum Structure

FarsiFlow preserves 6 CEFR levels (`A1`–`C2`), 49 units, 193 lessons, 679 word entries, 217 sentences, 27 dialogue lines, and 33 alphabet entries (`32 + آ`).

- `www/data/curriculum.json` — Levels, units (`stableId`), words (`id`), sentences (`id`), and dialogues.
- `www/data/id-migration.json` — Legacy positional ID (`uXwY`, `uXsY`, `uXlZ`) to stable ID mapping.
- `www/data/alphabet.json` — Letter metadata, contextual forms (`iso`, `ini`, `med`, `fin`), examples, and connector flags.
- `www/data/reference.json` — Vowels, special letters, 144 letter-joining words, 26 verb stems, grammar guide, cognates, and language history.
- `www/data/poets.json` — 8 classical poets with Ganjoor verse URLs, Encyclopaedia Iranica/Britannica references, and offline PD/CC0 miniatures under `www/assets/poets/`.

## Adding Content Safely

1. Never renumber or delete existing `stableId` or item `id` entries. Assign new unique lowercase IDs matching `^[a-z0-9-]+$`.
2. Preserve existing `id-migration.json` entries so legacy learner backups restore intact.
3. Valid `register` values are `neutral` (default), `formal`, `spoken`, or `literary`.
4. Always provide `fa`, `tr`, and `en` for words/sentences and `speaker` + `fa` + `tr` + `en` for dialogue lines.
5. Verify content preservation before and after edits:

```bash
node scripts/inventory-content.mjs --save /tmp/baseline.json
# make edits
node scripts/inventory-content.mjs --compare /tmp/baseline.json
npm run validate
```

## Dictionary Shards (`www/dict/`)

Dictionary data comes from Wiktionary via `kaikki.org` (CC BY-SA 4.0) and is rebuilt offline only when refreshing the dataset:

```bash
node scripts/build-dict.mjs --input=/path/to/kaikki-persian.jsonl
```

Do not invent plural forms, verb stems, or etymologies. Runtime enrichment in `www/js/views/lexicon.js` only attaches metadata verified from `www/data/reference.json` (`verbStems`) and `www/data/curriculum.json`.
