/**
 * Loads structured curriculum, alphabet, reference, poets, and stable ID migration map.
 * Builds fast lookup indexes while preserving 100% compatibility with legacy IDs (uXwY, uXlZ).
 */

import { normalizePersianForSearch } from '../domain/persian-text.js';

export const DB = {
  levels: [],
  units: [],
  lessons: [],
  items: [],
  itemMap: Object.create(null),
  stableItemMap: Object.create(null),
  byFa: Object.create(null),
  byNormFa: Object.create(null),
  verbStemByNormInf: Object.create(null),
  legacyToStable: Object.create(null),
  stableToLegacy: Object.create(null),
  alphabet: [],
  poets: [],
  ref: { vowels: {}, specialLetters: [], letterJoining: [], verbStems: [], grammarGuide: [], cognates: {}, history: [] },
  loaded: false
};

export async function loadData() {
  if (DB.loaded) return DB;

  const [currRes, alphaRes, refRes, poetsRes, migRes] = await Promise.all([
    fetch('data/curriculum.json'),
    fetch('data/alphabet.json'),
    fetch('data/reference.json').catch(() => null),
    fetch('data/poets.json').catch(() => null),
    fetch('data/id-migration.json').catch(() => null)
  ]);

  if (!currRes.ok) throw new Error('Failed to load curriculum.json');
  if (!alphaRes.ok) throw new Error('Failed to load alphabet.json');

  const curriculum = await currRes.json();
  const alphabet = await alphaRes.json();
  if (refRes && refRes.ok) {
    DB.ref = await refRes.json();
  }
  if (poetsRes && poetsRes.ok) {
    DB.poets = await poetsRes.json();
  }
  const migration = (migRes && migRes.ok) ? await migRes.json().catch(() => null) : null;

  DB.levels = curriculum.levels;
  DB.alphabet = alphabet;
  DB.units = [];
  DB.lessons = [];
  DB.items = [];
  DB.itemMap = Object.create(null);
  DB.stableItemMap = Object.create(null);
  DB.byFa = Object.create(null);
  DB.byNormFa = Object.create(null);
  DB.verbStemByNormInf = Object.create(null);
  DB.legacyToStable = Object.assign(Object.create(null), migration?.items || {}, migration?.lessons || {});
  DB.stableToLegacy = Object.create(null);
  for (const [oldId, newId] of Object.entries(DB.legacyToStable)) {
    DB.stableToLegacy[newId] = oldId;
  }

  for (const v of DB.ref?.verbStems || []) {
    const key = normalizePersianForSearch(v.inf);
    if (key && !DB.verbStemByNormInf[key]) DB.verbStemByNormInf[key] = v;
  }

  curriculum.units.forEach((rawUnit, ui) => {
    const isLetters = rawUnit.kind === 'letters';
    const unitStableId = rawUnit.stableId || `unit-${ui}`;

    const words = (rawUnit.words || []).map((w, j) => {
      const legacyId = `u${ui}w${j}`;
      const stableId = w.id || DB.legacyToStable[legacyId] || legacyId;
      const it = {
        ...w,
        id: legacyId,
        stableId,
        u: ui,
        l: rawUnit.level,
        s: false,
        lt: isLetters,
        register: w.register || 'neutral'
      };
      DB.items.push(it);
      DB.itemMap[it.id] = it;
      DB.stableItemMap[stableId] = it;
      DB.legacyToStable[legacyId] = stableId;
      DB.stableToLegacy[stableId] = legacyId;
      if (!DB.byFa[it.fa]) DB.byFa[it.fa] = it;
      const norm = normalizePersianForSearch(it.fa);
      if (norm && !DB.byNormFa[norm]) DB.byNormFa[norm] = it;
      return it;
    });

    const sentences = (rawUnit.sentences || []).map((s, j) => {
      const legacyId = `u${ui}s${j}`;
      const stableId = s.id || DB.legacyToStable[legacyId] || legacyId;
      const it = {
        ...s,
        id: legacyId,
        stableId,
        u: ui,
        l: rawUnit.level,
        s: true,
        lt: false,
        register: s.register || 'neutral'
      };
      DB.items.push(it);
      DB.itemMap[it.id] = it;
      DB.stableItemMap[stableId] = it;
      DB.legacyToStable[legacyId] = stableId;
      DB.stableToLegacy[stableId] = legacyId;
      if (!DB.byFa[it.fa]) DB.byFa[it.fa] = it;
      const norm = normalizePersianForSearch(it.fa);
      if (norm && !DB.byNormFa[norm]) DB.byNormFa[norm] = it;
      return it;
    });

    const unitLessons = [];
    const half = Math.ceil(words.length / 2);
    if (words.length) {
      unitLessons.push({
        t: isLetters ? 'Letters 1' : 'Core Vocab',
        items: words.slice(0, half),
        type: 'w'
      });
      if (words.length > half) {
        unitLessons.push({
          t: isLetters ? 'Letters 2' : 'More Vocab',
          items: words.slice(half),
          type: 'w'
        });
      }
    }
    if (sentences.length) {
      if (!words.length && sentences.length > 4) {
        const h = Math.ceil(sentences.length / 2);
        unitLessons.push({ t: 'Reading 1', items: sentences.slice(0, h), type: 's' });
        unitLessons.push({ t: 'Reading 2', items: sentences.slice(h), type: 's' });
      } else {
        unitLessons.push({ t: 'Sentences', items: sentences, type: 's' });
      }
    }
    unitLessons.push({ t: 'Review', items: words.concat(sentences), type: 'mix' });

    const lessonRefs = unitLessons.map((l, j) => {
      const legacyId = `u${ui}l${j}`;
      const stableId = DB.legacyToStable[legacyId] || `${unitStableId}-l${j}`;
      DB.legacyToStable[legacyId] = stableId;
      DB.stableToLegacy[stableId] = legacyId;
      const full = {
        ...l,
        ui,
        l: rawUnit.level,
        id: legacyId,
        stableId,
        index: DB.lessons.length
      };
      DB.lessons.push(full);
      return full;
    });

    DB.units.push({
      ...rawUnit,
      index: ui,
      stableId: unitStableId,
      words,
      sentences,
      lessons: lessonRefs
    });
  });

  DB.loaded = true;
  return DB;
}
