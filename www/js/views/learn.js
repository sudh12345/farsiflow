/**
 * Journey view — calm, decluttered Persian learning path:
 *   1. Single focused "Continue" hero card with one primary CTA
 *   2. One CEFR level visible at a time (defaults to the learner's active level)
 *   3. Compact expandable unit rows (no wall of cards & pills)
 *   4. Subtle link to History of Persian (plus onboarding helper)
 */

import { DB } from '../data.js';
import { state, todayCount } from '../state.js';
import { ICONS, esc, faSpan, richText, openSheet, progressRing } from '../ui.js';
import { levelMotifSvg, historyEraSvg } from '../art.js';

let selectedLevel = null; // null = auto (next incomplete lesson's level)
let expandedUnits = new Set();

export function getSelectedLevel() {
  if (selectedLevel === null) {
    const next = getNextLesson();
    return next ? next.l : 0;
  }
  return selectedLevel;
}

export function setSelectedLevel(levelIdx) {
  selectedLevel = Number(levelIdx);
}

export function toggleUnitExpanded(unitIndex) {
  if (expandedUnits.has(unitIndex)) expandedUnits.delete(unitIndex);
  else expandedUnits.add(unitIndex);
}

export function getNextLesson() {
  return DB.lessons.find((l) => !state.done[l.id]) || DB.lessons[0];
}

export function getLevelStats(levelIdx) {
  const ls = DB.lessons.filter((l) => l.l === levelIdx);
  const done = ls.filter((l) => state.done[l.id]).length;
  return { done, total: ls.length, pct: ls.length ? Math.round((done / ls.length) * 100) : 0 };
}

export function getUnitDisplayNumbers() {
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
  const activeLvl = getSelectedLevel();
  const lv = DB.levels[activeLvl];
  const st = getLevelStats(activeLvl);
  const displayNums = getUnitDisplayNumbers();
  const units = DB.units.filter((u) => u.level === activeLvl);

  // Auto-expand the unit of the next lesson on first visit
  if (expandedUnits.size === 0 && nextUnit && nextUnit.level === activeLvl) {
    expandedUnits.add(nextUnit.index);
  }

  const today = todayCount();
  const goal = state.daily.goal || 20;

  return `
    <div class="stage-inner enter">
      <section class="hero-card" aria-label="Continue studying">
        <div class="hero-body">
          <div class="hero-eyebrow">${doneCount === 0 ? 'Start here' : 'Continue'} · ${esc(nextLv.code)}</div>
          <h1 class="hero-title">${richText(nextUnit.title)}</h1>
          <p class="hero-desc">${esc(next.t)} · ${next.items.length} items · ${today}/${goal} today</p>
          <div class="hero-actions">
            <button class="btn lg" data-act="start-lesson" data-idx="${next.index}">
              ${doneCount === 0 ? 'Start first lesson' : 'Continue lesson'} ${ICONS.arrowRight}
            </button>
          </div>
        </div>
        <div class="hero-fa" aria-hidden="true">
          <span class="glyph-text fa" lang="fa" dir="rtl">${esc(nextUnit.icon)}</span>
        </div>
      </section>

      <div class="level-tabs" role="tablist" aria-label="Choose CEFR level">
        ${DB.levels.map((l, i) => `
          <button class="level-tab ${activeLvl === i ? 'active' : ''}" role="tab" aria-selected="${activeLvl === i}" style="--c:${l.accent}" data-act="learn-level" data-lvl="${i}">
            ${esc(l.code)}
          </button>
        `).join('')}
      </div>

      <section aria-label="${esc(lv.code)} ${esc(lv.name)} units">
        <div class="level-banner" style="--c:${lv.accent}">
          <div style="display:flex;align-items:center;gap:12px;min-width:0">
            <div class="level-motif" aria-hidden="true">${levelMotifSvg(activeLvl, 38)}</div>
            <div style="min-width:0">
              <h2>${esc(lv.code)} · ${esc(lv.name)}</h2>
              <p>${esc(lv.desc)}</p>
            </div>
          </div>
          <div class="level-meta">
            <span>${st.done}/${st.total}</span>
            ${progressRing(st.pct, 34, 3.6)}
          </div>
        </div>

        <div class="unit-list">
          ${units.map((u) => {
            const uDone = u.lessons.filter((l) => state.done[l.id]).length;
            const uTotal = u.lessons.length;
            const allDone = uDone === uTotal;
            const isOpen = expandedUnits.has(u.index);
            return `
              <article class="unit-row ${isOpen ? 'open' : ''} ${allDone ? 'complete' : ''}" style="--c:${lv.accent}">
                <button class="unit-row-head" data-act="toggle-unit" data-unit="${u.index}" aria-expanded="${isOpen}">
                  <span class="unit-row-glyph" aria-hidden="true"><span class="glyph-text fa" lang="fa" dir="rtl">${esc(u.icon)}</span></span>
                  <span class="unit-row-meta">
                    <span class="unit-row-title">${displayNums[u.index]}. ${richText(u.title)}</span>
                    <span class="unit-row-sub">${uDone}/${uTotal} lessons${u.kind === 'letters' ? ' · Script' : ''}</span>
                  </span>
                  <span class="unit-row-chev" aria-hidden="true">${allDone ? ICONS.check : ICONS.chevronDown}</span>
                </button>
                ${isOpen ? `
                  <div class="unit-row-body">
                    <p class="unit-summary">${richText(u.summary)}</p>
                    <div class="unit-lessons">
                      ${u.lessons.map((l) => {
                        const isDone = !!state.done[l.id];
                        const isNext = l.index === next.index;
                        return `<button class="lesson-pill ${isDone ? 'done' : isNext ? 'next' : ''}" data-act="start-lesson" data-idx="${l.index}">
                          ${isDone ? ICONS.check : ''} ${esc(l.t)}
                        </button>`;
                      }).join('')}
                    </div>
                    <div class="unit-row-links">
                      <button class="text-link" data-act="unit-note" data-unit="${u.index}">${ICONS.note} Grammar note</button>
                      ${u.kind === 'letters' ? `<button class="text-link" data-act="open-script-mode" data-mode="join">${ICONS.pen} Join letters</button>` : ''}
                      ${(u.dialogue || []).length ? `<button class="text-link" data-act="unit-dialogue" data-unit="${u.index}">${ICONS.headphones} Dialogue</button>` : ''}
                    </div>
                  </div>
                ` : ''}
              </article>
            `;
          }).join('')}
        </div>
      </section>

      <footer class="journey-foot">
        <button class="text-link" data-act="show-poets">${ICONS.sparkles} Poets</button>
        <button class="text-link" data-act="show-history">${ICONS.book} History of Persian</button>
      </footer>
    </div>
  `;
}

export function showUnitNoteSheet(unitIndex) {
  const u = DB.units[unitIndex];
  if (!u) return;
  const lv = DB.levels[u.level];
  const sample = u.sentences[0] || u.words[0];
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
      <button class="btn" data-act="start-lesson" data-idx="${u.lessons[0].index}">Start unit</button>
      <button class="btn outline" data-act="close-sheet">Close</button>
    </div>
  `, { ariaLabel: `${u.title} grammar note` });
}

export function showUnitDialogueSheet(unitIndex) {
  const u = DB.units[unitIndex];
  if (!u || !(u.dialogue || []).length) return;
  const lv = DB.levels[u.level];
  const displayNum = getUnitDisplayNumbers()[u.index];
  openSheet(`
    <div class="tag cefr" style="--c:${lv.accent};align-self:flex-start">${esc(lv.code)} · Unit ${displayNum}</div>
    <h3>${richText(u.title)} — Dialogue</h3>
    <div class="dialogue-list">
      ${u.dialogue.map((line, i) => `
        <div class="dialogue-line ${i % 2 === 1 ? 'alt' : ''}">
          <div class="dialogue-head">
            <span class="tag">${esc(line.speaker)}</span>
            <div style="display:flex;gap:6px">
              <button class="audio-btn sm-btn" data-act="say-text" data-fa="${esc(line.fa)}" aria-label="Play line">${ICONS.volume}</button>
              <button class="audio-btn slow sm-btn" data-act="say-text" data-fa="${esc(line.fa)}" data-slow="1" aria-label="Play line slowly">0.7×</button>
            </div>
          </div>
          ${faSpan(line.fa, 'dialogue-fa')}
          ${state.set.tr ? `<div class="tr" style="font-size:12.5px">${esc(line.tr)}</div>` : ''}
          <div style="font-size:13.5px;color:var(--ink-secondary)">${esc(line.en)}</div>
        </div>
      `).join('')}
    </div>
    <div class="sheet-actions">
      <button class="btn outline" data-act="close-sheet">Close</button>
    </div>
  `, { ariaLabel: `${u.title} dialogue` });
}

export function showHistorySheet() {
  const items = DB.ref?.history || [];
  if (!items.length) return;
  openSheet(`
    <h3>History of Persian</h3>
    <div class="history-list">
      ${items.map((h, i) => `
        <div class="history-item">
          <div style="display:flex;align-items:flex-start;gap:12px">
            <div style="flex:none">${historyEraSvg(i, 36)}</div>
            <div style="flex:1;min-width:0">
              <div class="history-head">
                <strong>${esc(h.era)}</strong>
                <span class="tag accent">${esc(h.period)}</span>
              </div>
              <div class="tr" style="font-size:12.5px;margin-bottom:4px">Script: ${richText(h.script)}</div>
              <p style="font-size:13.5px;color:var(--ink-secondary);line-height:1.5">${richText(h.summary)}</p>
            </div>
          </div>
        </div>
      `).join('')}
    </div>
    <div class="sheet-actions">
      <button class="btn outline" data-act="close-sheet">Close</button>
    </div>
  `, { ariaLabel: 'History of Persian' });
}

export function showOnboardingSheet() {
  let canRead = false;
  let goal = state.daily.goal || 20;

  const draw = () => {
    openSheet(`
      <div class="onboard-wrap">
        <div class="onboard-mark fa" lang="fa" dir="rtl" aria-hidden="true">سلام</div>
        <h2>Welcome to FarsiFlow</h2>
        <p class="tr" style="font-size:14px">Two quick questions so we start in the right place.</p>

        <div class="onboard-group">
          <div class="onboard-q">Can you read the Persian script?</div>
          <div class="onboard-opts">
            <button class="opt ${!canRead ? 'sel' : ''}" data-onb-read="0">I'm brand new</button>
            <button class="opt ${canRead ? 'sel' : ''}" data-onb-read="1">I can read it</button>
          </div>
        </div>

        <div class="onboard-group">
          <div class="onboard-q">Daily study goal</div>
          <div class="onboard-goals">
            ${[10, 20, 30, 50].map((n) => `
              <button class="chip ${goal === n ? 'active' : ''}" data-onb-goal="${n}">${n}</button>
            `).join('')}
          </div>
        </div>

        <div class="sheet-actions" style="margin-top:18px">
          <button class="btn lg" id="onb-start" data-act="onboard-finish" data-read="${canRead ? '1' : '0'}" data-goal="${goal}">Start learning</button>
          <button class="btn ghost" data-act="onboard-skip">Skip</button>
        </div>
      </div>
    `, { dismissible: false, ariaLabel: 'Welcome setup' });

    const root = document.getElementById('active-sheet');
    if (!root) return;
    root.querySelectorAll('[data-onb-read]').forEach((b) => {
      b.addEventListener('click', () => {
        canRead = b.getAttribute('data-onb-read') === '1';
        draw();
      });
    });
    root.querySelectorAll('[data-onb-goal]').forEach((b) => {
      b.addEventListener('click', () => {
        goal = Number(b.getAttribute('data-onb-goal'));
        draw();
      });
    });
  };
  draw();
}
