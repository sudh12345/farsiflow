/**
 * Lexicon — searchable, filterable Persian dictionary & phrasebook
 * with Formal / Spoken / Literary register tags, mastery indicators, and audio.
 */

import { DB } from '../data.js';
import { state, masteryLevel } from '../state.js';
import { ICONS, esc, faSpan, registerTag } from '../ui.js';

let query = '';
let levelFilter = -1;
let registerFilter = 'all'; // all | formal | spoken | literary | starred

export function setLexQuery(q) { query = q; }
export function setLexLevel(l) { levelFilter = l; }
export function setLexRegister(r) { registerFilter = r; }

export function renderLexicon() {
  return `
    <div class="stage-inner enter">
      <div class="page-head">
        <div>
          <h1 class="page-title">Lexicon &amp; Phrasebook</h1>
          <p class="page-sub">Search across all ${DB.items.length} letters, words, idioms, and couplets. Tap the speaker for normal speed or the clock for 0.7× tutor pace.</p>
        </div>
      </div>

      <div class="search-bar">
        <div class="search-wrap">
          ${ICONS.search}
          <input class="input" id="lex-search" type="search" value="${esc(query)}" placeholder="Search Persian, transliteration, or English…" autocomplete="off">
        </div>
      </div>

      <div class="chip-row" aria-label="Filter by level">
        <button class="chip ${levelFilter === -1 ? 'active' : ''}" data-act="lex-lvl" data-lvl="-1">All levels</button>
        ${DB.levels.map((lv, i) => `
          <button class="chip ${levelFilter === i ? 'active' : ''}" style="--c:${lv.accent}" data-act="lex-lvl" data-lvl="${i}">${esc(lv.code)}</button>
        `).join('')}
      </div>

      <div class="chip-row" aria-label="Filter by register" style="margin-top:-8px">
        ${[
          ['all', 'All registers'],
          ['formal', 'Formal (کتابی)'],
          ['spoken', 'Spoken (محاوره)'],
          ['literary', 'Literary'],
          ['starred', '★ Starred']
        ].map(([k, lbl]) => `
          <button class="chip ${registerFilter === k ? 'active' : ''}" data-act="lex-reg" data-reg="${k}">${lbl}</button>
        `).join('')}
      </div>

      <div id="lex-results"></div>
    </div>
  `;
}

export function drawLexiconResults() {
  const container = document.getElementById('lex-results');
  if (!container) return;

  const q = query.trim().toLowerCase();
  const rows = DB.items.filter((it) => {
    if (levelFilter >= 0 && it.l !== levelFilter) return false;
    if (registerFilter === 'starred' && !state.stars[it.id]) return false;
    if (registerFilter !== 'all' && registerFilter !== 'starred' && it.register !== registerFilter) return false;
    if (!q) return true;
    return (
      it.fa.includes(q) ||
      it.tr.toLowerCase().includes(q) ||
      it.en.toLowerCase().includes(q) ||
      (it.note && it.note.toLowerCase().includes(q))
    );
  });

  if (!rows.length) {
    container.innerHTML = `<div class="panel empty-state">No entries match your current search and filters.</div>`;
    return;
  }

  container.innerHTML = `
    <div class="tr" style="margin-bottom:8px">${rows.length} ${rows.length === 1 ? 'entry' : 'entries'}</div>
    <div class="lexicon-list">
      ${rows.slice(0, 250).map((it) => {
        const lv = DB.levels[it.l];
        const starred = !!state.stars[it.id];
        const m = masteryLevel(it.id);
        return `
          <div class="lex-row">
            <button class="audio-btn" data-act="say-text" data-fa="${esc(it.fa)}" aria-label="Listen">${ICONS.volume}</button>
            <button class="audio-btn slow" data-act="say-text" data-fa="${esc(it.fa)}" data-slow="1" title="Play slowly">0.7×</button>
            <div class="lex-main">
              <div class="lex-top">
                ${faSpan(it.fa, 'lex-fa')}
                <span class="lex-en">${esc(it.en)}</span>
              </div>
              <div class="lex-meta">
                <span class="mastery-dot ${m}" title="Mastery: ${m}"></span>
                <span class="tr">${esc(it.tr)}</span>
                ${registerTag(it.register)}
                <span class="tag" style="color:${lv.accent}">${esc(lv.code)}</span>
                ${it.note ? `<span class="tr" style="font-size:12px;opacity:0.8">· ${esc(it.note)}</span>` : ''}
              </div>
            </div>
            <button class="star-btn ${starred ? 'on' : ''}" data-act="toggle-star" data-id="${it.id}" aria-label="${starred ? 'Remove bookmark' : 'Bookmark item'}">
              ${starred ? ICONS.starFill : ICONS.star}
            </button>
          </div>
        `;
      }).join('')}
      ${rows.length > 250 ? `<div class="empty-state">Showing first 250 of ${rows.length} entries — narrow your search to see more.</div>` : ''}
    </div>
  `;
}
