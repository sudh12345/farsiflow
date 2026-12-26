/**
 * Loads structured curriculum.json and alphabet.json datasets and builds lookup indexes.
 */

export const DB = {
  levels: [],
  units: [],
  lessons: [],
  items: [],
  itemMap: Object.create(null),
  byFa: Object.create(null),
  alphabet: [],
  poets: [],
  ref: { vowels: {}, specialLetters: [], letterJoining: [], verbStems: [], grammarGuide: [], cognates: {}, history: [] },
  loaded: false
};

export async function loadData() {
  if (DB.loaded) return DB;

  const [currRes, alphaRes, refRes, poetsRes] = await Promise.all([
    fetch('data/curriculum.json'),
    fetch('data/alphabet.json'),
    fetch('data/reference.json').catch(() => null),
    fetch('data/poets.json').catch(() => null)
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

  DB.levels = curriculum.levels;
  DB.alphabet = alphabet;
  DB.units = [];
  DB.lessons = [];
  DB.items = [];
  DB.itemMap = Object.create(null);
  DB.byFa = Object.create(null);

  curriculum.units.forEach((rawUnit, ui) => {
    const isLetters = rawUnit.kind === 'letters';
    const words = (rawUnit.words || []).map((w, j) => {
      const it = {
        ...w,
        id: `u${ui}w${j}`,
        u: ui,
        l: rawUnit.level,
        s: false,
        lt: isLetters,
        register: w.register || 'neutral'
      };
      DB.items.push(it);
      DB.itemMap[it.id] = it;
      if (!DB.byFa[it.fa]) DB.byFa[it.fa] = it;
      return it;
    });

    const sentences = (rawUnit.sentences || []).map((s, j) => {
      const it = {
        ...s,
        id: `u${ui}s${j}`,
        u: ui,
        l: rawUnit.level,
        s: true,
        lt: false,
        register: s.register || 'neutral'
      };
      DB.items.push(it);
      DB.itemMap[it.id] = it;
      if (!DB.byFa[it.fa]) DB.byFa[it.fa] = it;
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
      const full = {
        ...l,
        ui,
        l: rawUnit.level,
        id: `u${ui}l${j}`,
        index: DB.lessons.length
      };
      DB.lessons.push(full);
      return full;
    });

    DB.units.push({
      ...rawUnit,
      index: ui,
      words,
      sentences,
      lessons: lessonRefs
    });
  });

  DB.loaded = true;
  return DB;
}
