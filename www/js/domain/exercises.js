/**
 * Exercise generation helpers (decoupled from grading logic).
 */

import { DB } from '../services/curriculum.js';
import { shuffle } from '../ui/helpers.js';

export function getDistractors(item, key, count = 3) {
  const seen = { [item[key]]: true };
  const out = [];
  const unit = DB.units[item.u];
  const unitItems = unit ? unit.words.concat(unit.sentences) : [];
  const levelItems = DB.items.filter((x) => x.l === item.l);
  const tiers = [unitItems, levelItems, DB.items];

  for (let t = 0; t < tiers.length && out.length < count; t++) {
    const candidates = shuffle(tiers[t].filter((x) => x.s === item.s && x.lt === item.lt));
    for (const c of candidates) {
      if (out.length >= count) break;
      if (c.fa === item.fa || seen[c[key]]) continue;
      seen[c[key]] = true;
      out.push(c);
    }
  }
  return out;
}

export function makeMC(item, dir) {
  const key = dir === 'fa2en' ? 'en' : 'fa';
  return {
    type: 'mc',
    dir,
    item,
    opts: shuffle([item, ...getDistractors(item, key, 3)])
  };
}

export function makeOrder(item, dir) {
  const answer = (dir === 'toFa' ? item.fa : item.en).split(/\s+/).filter(Boolean);
  const extra = [];
  const want = answer.length > 9 ? 2 : 3;
  const pool = shuffle(DB.items.filter((x) => x.s && x.id !== item.id));

  for (const p of pool) {
    if (extra.length >= want) break;
    const toks = (dir === 'toFa' ? p.fa : p.en).split(/\s+/).filter(Boolean);
    for (const w of toks) {
      if (extra.length >= want) break;
      if (!answer.includes(w) && !extra.includes(w) && w !== '/') {
        extra.push(w);
      }
    }
  }

  return {
    type: 'order',
    dir,
    item,
    answer,
    bank: shuffle(answer.concat(extra)),
    selected: []
  };
}

export function makeMatch(items) {
  const list = items.slice(0, 4);
  const idx = list.map((_, i) => i);
  return {
    type: 'match',
    items: list,
    left: shuffle(idx),
    right: shuffle(idx),
    done: {},
    pick: null,
    mistakes: 0,
    srsAwarded: false
  };
}

export function canType(item) {
  return !item.s && !item.lt && item.tr.length > 2 && !/[?!]/.test(item.fa) && !/\s/.test(item.tr);
}

export function makeExercise(item, prefer = null) {
  let kind = prefer;
  if (!kind) {
    const choices = item.s
      ? ['toEn', 'toFa', 'listen', 'fa2en']
      : item.lt
        ? ['fa2en', 'en2fa']
        : ['fa2en', 'en2fa', 'listen', ...(canType(item) ? ['type', 'typeFa'] : [])];
    kind = choices[Math.floor(Math.random() * choices.length)];
  }
  if (kind === 'listen' && item.lt) kind = 'fa2en';
  if (kind === 'toEn' || kind === 'toFa') return makeOrder(item, kind);
  if (kind === 'type' || kind === 'typeFa') return { type: kind, item };
  return makeMC(item, kind);
}

export function buildLessonQueue(lesson) {
  const items = lesson.items;
  let queue = [];

  if (lesson.type === 'mix') {
    shuffle(items).slice(0, 12).forEach((it) => queue.push(makeExercise(it)));
    const matchPool = shuffle(items.filter((x) => !x.s)).slice(0, 4);
    if (matchPool.length >= 3) queue.splice(Math.min(3, queue.length), 0, makeMatch(matchPool));
  } else if (lesson.type === 's') {
    items.forEach((it, idx) => {
      queue.push(makeOrder(it, 'toEn'));
      queue.push(makeOrder(it, 'toFa'));
      if (idx % 2 === 0) queue.push(makeMC(it, 'listen'));
    });
    queue = shuffle(queue);
  } else {
    items.forEach((it, idx) => {
      queue.push(makeMC(it, 'fa2en'));
      queue.push(it.lt ? makeMC(it, 'en2fa') : makeMC(it, idx % 2 ? 'listen' : 'en2fa'));
    });
    shuffle(items.filter(canType)).slice(0, 2).forEach((it) => queue.push({ type: 'type', item: it }));
    for (let i = 0; i < items.length; i += 4) {
      const grp = items.slice(i, i + 4);
      if (grp.length >= 3) queue.push(makeMatch(grp));
    }
    queue = shuffle(queue);
  }

  return queue.slice(0, 16);
}

export function cloneExercise(ex) {
  if (ex.type === 'match') return null;
  if (ex.type === 'type' || ex.type === 'typeFa') return { type: ex.type, item: ex.item, retry: true };
  if (ex.type === 'order') return { ...makeOrder(ex.item, ex.dir), retry: true };
  return { ...makeMC(ex.item, ex.dir), retry: true };
}
