/**
 * Journey view — editorial CEFR curriculum atlas with hero spotlight,
 * unit chapter cards, lesson pills, dialogue reader, history timeline, and grammar notes.
 */

import { DB } from '../data.js';
import { state, todayCount } from '../state.js';
import { ICONS, esc, faSpan, richText, openSheet, progressRing } from '../ui.js';

let selectedLevel = -1; // -1 = all levels

export function setSelectedLevel(levelIdx) {
  selectedLevel = levelIdx;
}

export function getNextLesson() {
  return DB.lessons.find((l) => !state.done[l.id]) || DB.lessons[0];
}

export function getLevelStats(levelIdx) {
  const ls = DB.lessons.filter((l) => l.l === levelIdx);
  const done = ls.filter((l) => state.done[l.id]).length;
  return { done, total: ls.length, pct: ls.length ? Math.round((done / ls.length) * 100) : 0 };
}

function getUnitDisplayNumbers() {
  const map = Object.create(null);
  let num = 1;
  for (let li = 0; li < DB.levels.length; li++) {
    for (const u of DB.units) {
      if (u.level === li) map[u.index] = num++;
    }
  }
  return map;
}

export function renderLearn() {
  const next = getNextLesson();
  const nextUnit = DB.units[next.ui];
  const nextLv = DB.levels[next.l];
  const doneCount = Object.keys(state.done).length;
  const totalLessons = DB.lessons.length;
  const today = todayCount();
  const goal = state.daily.goal || 20;
  const wordsCount = DB.items.filter((x) => !x.s && !x.lt).length;
  const sentCount = DB.items.filter((x) => x.s).length;

  const hero = `
    <section class="hero-card enter">
      <div>
        <div class="hero-eyebrow">${doneCount === 0 ? 'Begin Your Journey' : 'Continue Studying'} · ${esc(nextLv.code)} ${esc(nextLv.name)}</div>
        <h1 class="hero-title">${richText(nextUnit.title)}</h1>
        <p class="hero-desc">${richText(nextUnit.summary)} · Next up: <strong>${esc(next.t)}</strong> (${next.items.length} items).</p>
        <div class="hero-actions">
          <button class="btn lg" data-act="start-lesson" data-idx="${next.index}">
            ${doneCount === 0 ? 'Start first lesson' : 'Resume lesson'} ${ICONS.arrowRight}
          </button>
          <button class="btn outline" data-act="tab" data-tab="script">
            ${ICONS.pen} Script Lab
          </button>
          <button class="btn ghost sm" data-act="unit-note" data-unit="${nextUnit.index}">
            ${ICONS.note} Grammar note
          </button>
          ${(DB.ref?.history || []).length ? `
            <button class="btn ghost sm" data-act="show-history">
              ${ICONS.book} History of Persian
            </button>
          ` : ''}
        </div>
      </div>
      <div class="hero-fa" aria-hidden="true">
        <span class="fa" lang="fa" dir="rtl">${esc(nextUnit.icon)}</span>
        <small>${today}/${goal} today</small>
      </div>
    </section>
  `;

  const chips = `
    <div class="chip-row" role="tablist" aria-label="Filter by CEFR level">
      <button class="chip ${selectedLevel === -1 ? 'active' : ''}" data-act="learn-level" data-lvl="-1">
        All levels <span class="chip-count">${DB.units.length}</span>
      </button>
      ${DB.levels.map((lv, i) => {
        const st = getLevelStats(i);
        return `<button class="chip ${selectedLevel === i ? 'active' : ''}" style="--c:${lv.accent}" data-act="learn-level" data-lvl="${i}">
          ${esc(lv.code)} · ${esc(lv.name)} <span class="chip-count">${st.done}/${st.total}</span>
        </button>`;
      }).join('')}
    </div>
  `;

  const displayNums = getUnitDisplayNumbers();
  const visibleLevels = selectedLevel === -1 ? DB.levels.map((_, i) => i) : [selectedLevel];
  const sections = visibleLevels.map((li) => {
    const lv = DB.levels[li];
    const st = getLevelStats(li);
    const units = DB.units.filter((u) => u.level === li);

    return `
      <section class="enter" style="margin-bottom:28px">
        <div class="level-head" style="--c:${lv.accent}">
          <div class="level-head-left">
            <div class="level-badge">${esc(lv.code)}</div>
            <div>
              <h2>${esc(lv.name)} <span style="color:var(--ink-muted);font-weight:400;font-size:15px">— ${esc(lv.persona)}</span></h2>
              <p>${esc(lv.desc)}</p>
            </div>
          </div>
          <div class="level-meta">
            <span>${st.done} / ${st.total} lessons</span>
            ${progressRing(st.pct, 36, 3.8)}
          </div>
        </div>

        <div class="unit-grid">
          ${units.map((u) => {
            const uDone = u.lessons.filter((l) => state.done[l.id]).length;
            const uTotal = u.lessons.length;
            const uPct = Math.round((uDone / Math.max(1, uTotal)) * 100);
            const allDone = uDone === uTotal;
            return `
              <article class="unit-card ${allDone ? 'complete' : ''}" style="--c:${lv.accent}">
                <div class="unit-top">
                  <div>
                    <div class="unit-kicker">Unit ${displayNums[u.index]} · ${u.kind === 'letters' ? 'Script' : `${u.words.length}w / ${u.sentences.length}s`}</div>
                    <h3 class="unit-title">${richText(u.title)}</h3>
                  </div>
                  <div class="unit-calligraphy" lang="fa" dir="rtl">${esc(u.icon)}</div>
                </div>
                <p class="unit-summary">${richText(u.summary)}</p>
                <div class="progress-track"><div class="progress-fill" style="width:${uPct}%;--c:${allDone ? 'var(--ok)' : lv.accent}"></div></div>
                <div class="unit-lessons">
                  ${u.lessons.map((l) => {
                    const isDone = !!state.done[l.id];
                    const isNext = l.index === next.index;
                    return `<button class="lesson-pill ${isDone ? 'done' : isNext ? 'next' : ''}" data-act="start-lesson" data-idx="${l.index}">
                      ${isDone ? ICONS.check : ''} ${esc(l.t)}
                    </button>`;
                  }).join('')}
                  ${u.kind === 'letters' ? `
                    <button class="lesson-pill" data-act="open-script-mode" data-mode="join">
                      ${ICONS.pen} Join letters
                    </button>
                  ` : ''}
                  ${(u.dialogue || []).length ? `
                    <button class="lesson-pill" data-act="unit-dialogue" data-unit="${u.index}">
                      ${ICONS.headphones} Dialogue
                    </button>
                  ` : ''}
                </div>
                <div class="unit-foot">
                  <button class="note-btn" data-act="unit-note" data-unit="${u.index}">
                    ${ICONS.note} Grammar &amp; culture
                  </button>
                  <span class="tr" style="font-size:12px">${uDone}/${uTotal} done</span>
                </div>
              </article>
            `;
          }).join('')}
        </div>
      </section>
    `;
  }).join('');

  return `
    <div class="stage-inner">
      ${hero}
      ${chips}
      ${sections}
      <p class="tr" style="text-align:center;margin-top:8px">
        ${DB.units.length} units · ${totalLessons} lessons · ${wordsCount} words &amp; phrases · ${sentCount} sentences &amp; couplets · Open exploration, zero heart limits
      </p>
    </div>
  `;
}

export function showUnitNoteSheet(unitIndex) {
  const u = DB.units[unitIndex];
  if (!u) return;
  const lv = DB.levels[u.level];
  const sample = (u.sentences[0] || u.words[0]);
  const displayNum = getUnitDisplayNumbers()[u.index];
  openSheet(`
    <div class="tag cefr" style="--c:${lv.accent};align-self:flex-start">${esc(lv.code)} · Unit ${displayNum}</div>
    <h3>${richText(u.title)}</h3>
    <div class="note-callout">${richText(u.grammarNote || u.summary)}</div>
    ${sample ? `
      <div class="example-bar">
        <div>
          ${faSpan(sample.fa, '')}
          <div class="tr">${esc(sample.tr)} — ${esc(sample.en)}</div>
        </div>
        <button class="audio-btn" data-act="say-text" data-fa="${esc(sample.fa)}" aria-label="Play example">${ICONS.volume}</button>
      </div>
    ` : ''}
    <div class="sheet-actions">
      <button class="btn" data-act="start-lesson" data-idx="${u.lessons[0].index}">Open Unit</button>
      ${(u.dialogue || []).length ? `<button class="btn outline" data-act="unit-dialogue" data-unit="${u.index}">Read Dialogue</button>` : ''}
      <button class="btn outline" data-act="close-sheet">Close</button>
    </div>
  `);
}

export function showUnitDialogueSheet(unitIndex) {
  const u = DB.units[unitIndex];
  if (!u || !(u.dialogue || []).length) return;
  const lv = DB.levels[u.level];
  const displayNum = getUnitDisplayNumbers()[u.index];
  openSheet(`
    <div class="tag cefr" style="--c:${lv.accent};align-self:flex-start">${esc(lv.code)} · Unit ${displayNum} · Dialogue</div>
    <h3>${richText(u.title)}</h3>
    <div class="dialogue-list">
      ${u.dialogue.map((line, i) => `
        <div class="dialogue-line ${i % 2 === 1 ? 'alt' : ''}">
          <div class="dialogue-head">
            <span class="tag">${esc(line.speaker)}</span>
            <div style="display:flex;gap:6px">
              <button class="audio-btn" style="width:30px;height:30px" data-act="say-text" data-fa="${esc(line.fa)}" aria-label="Play line">${ICONS.volume}</button>
              <button class="audio-btn slow" style="height:30px;padding:0 8px;font-size:11px" data-act="say-text" data-fa="${esc(line.fa)}" data-slow="1">0.7×</button>
            </div>
          </div>
          ${faSpan(line.fa, 'dialogue-fa')}
          ${state.set.tr ? `<div class="tr" style="font-size:12.5px">${esc(line.tr)}</div>` : ''}
          <div style="font-size:13px;color:var(--ink-secondary)">${esc(line.en)}</div>
        </div>
      `).join('')}
    </div>
    <div class="sheet-actions">
      <button class="btn outline" data-act="close-sheet">Close</button>
    </div>
  `);
}

export function showHistorySheet() {
  const items = DB.ref?.history || [];
  if (!items.length) return;
  openSheet(`
    <div class="tag accent" style="align-self:flex-start">Persian Heritage</div>
    <h3>History of Persian</h3>
    <div class="history-list">
      ${items.map((h) => `
        <div class="history-item">
          <div class="history-head">
            <strong>${esc(h.era)}</strong>
            <span class="tag accent">${esc(h.period)}</span>
          </div>
          <div class="tr" style="font-size:12px;margin-bottom:4px">Script: ${richText(h.script)}</div>
          <p style="font-size:13px;color:var(--ink-secondary);line-height:1.45">${richText(h.summary)}</p>
        </div>
      `).join('')}
    </div>
    <div class="sheet-actions">
      <button class="btn outline" data-act="close-sheet">Close</button>
    </div>
  `);
}
