/**
 * Lexicon & Reference — searchable dictionary with register/level/cognate filters,
 * plus Verb Stems table (Infinitive → Past Stem → Present Stem) and Grammar Guide.
 */

import { DB } from '../data.js';
import { state, masteryLevel } from '../state.js';
import { ICONS, esc, faSpan, richText, registerTag } from '../ui.js';

let lexTab = 'words'; // words | stems | grammar
let query = '';
let levelFilter = -1;
let registerFilter = 'all'; // all | formal | spoken | literary | starred

export function setLexTab(t) { lexTab = t; }
export function setLexQuery(q) { query = q; }
export function setLexLevel(l) { levelFilter = l; }
export function setLexRegister(r) { registerFilter = r; }

function cognateFor(fa) {
  const map = DB.ref?.cognates;
  if (!map || !fa) return '';
  return map[fa] || map[fa.trim()] || '';
}

function renderSubTabs() {
  const tabs = [
    ['words', `Words & Phrases (${DB.items.length})`],
    ['stems', `Verb Stems (${(DB.ref?.verbStems || []).length})`],
    ['grammar', 'Grammar Guide']
  ];
  return `
    <div class="chip-row" role="tablist" aria-label="Lexicon sections">
      ${tabs.map(([id, lbl]) => `
        <button class="chip ${lexTab === id ? 'active' : ''}" role="tab" aria-selected="${lexTab === id}" data-act="lex-tab" data-tab="${id}">${esc(lbl)}</button>
      `).join('')}
    </div>
  `;
}

export function renderLexicon() {
  if (lexTab === 'stems') {
    return `
      <div class="stage-inner enter">
        <div class="page-head">
          <div>
            <h1 class="page-title">Infinitives &amp; Verb Stems</h1>
            <p class="page-sub">Compare each infinitive (${richText('مصدر')}) with its past and present stems side by side, plus example conjugations and audio.</p>
          </div>
        </div>
        ${renderSubTabs()}
        <div class="search-bar">
          <div class="search-wrap">
            ${ICONS.search}
            <input class="input" id="lex-search" type="search" value="${esc(query)}" placeholder="Search infinitive, stem, transliteration, or English…" autocomplete="off">
          </div>
        </div>
        <div id="lex-results"></div>
      </div>
    `;
  }

  if (lexTab === 'grammar') {
    const cards = DB.ref?.grammarGuide || [];
    return `
      <div class="stage-inner enter">
        <div class="page-head">
          <div>
            <h1 class="page-title">Grammar Reference</h1>
            <p class="page-sub">Quick, high-yield contrasts for demonstratives, possessives, comparatives, reflexive ${richText('خود')}, connectors, and Persian tense formulas.</p>
          </div>
        </div>
        ${renderSubTabs()}
        <div style="display:grid;gap:16px">
          ${cards.map((c) => `
            <article class="panel" style="margin:0">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:8px;flex-wrap:wrap">
                <h3>${richText(c.title)}</h3>
                <span class="tag accent">${esc(c.badge)}</span>
              </div>
              <div class="note-callout" style="margin-bottom:12px">${richText(c.rule)}</div>
              <div class="vowel-examples">
                ${(c.examples || []).map((ex) => `
                  <div class="example-bar" style="margin:0">
                    <div>
                      ${faSpan(ex.fa, '')}
                      <div class="tr">${esc(ex.tr)} — ${esc(ex.en)}</div>
                    </div>
                    <div style="display:flex;gap:6px">
                      <button class="audio-btn" data-act="say-text" data-fa="${esc(ex.fa)}" aria-label="Play example">${ICONS.volume}</button>
                      <button class="audio-btn slow" data-act="say-text" data-fa="${esc(ex.fa)}" data-slow="1">0.7×</button>
                    </div>
                  </div>
                `).join('')}
              </div>
            </article>
          `).join('')}
        </div>
      </div>
    `;
  }

  return `
    <div class="stage-inner enter">
      <div class="page-head">
        <div>
          <h1 class="page-title">Lexicon &amp; Phrasebook</h1>
          <p class="page-sub">Search across all ${DB.items.length} letters, words, idioms, and couplets. Tap the speaker for normal speed or 0.7× for slow tutor pace.</p>
        </div>
      </div>

      ${renderSubTabs()}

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
          <button class="chip ${registerFilter === k ? 'active' : ''}" data-act="lex-reg" data-reg="${k}">${richText(lbl)}</button>
        `).join('')}
        <button class="chip ${state.set.cognates ? 'active' : ''}" style="--c:var(--accent-saffron)" data-act="toggle-set" data-key="cognates" title="Show Urdu / Hindi cognates">
          Urdu/Hindi ${state.set.cognates ? 'ON' : 'OFF'}
        </button>
      </div>

      <div id="lex-results"></div>
    </div>
  `;
}

export function drawLexiconResults() {
  const container = document.getElementById('lex-results');
  if (!container) return;
  const q = query.trim().toLowerCase();

  if (lexTab === 'stems') {
    const stems = (DB.ref?.verbStems || []).filter((v) => {
      if (!q) return true;
      return (
        v.inf.includes(q) ||
        v.past.includes(q) ||
        v.pres.includes(q) ||
        v.tr.toLowerCase().includes(q) ||
        v.en.toLowerCase().includes(q)
      );
    });
    if (!stems.length) {
      container.innerHTML = `<div class="panel empty-state">No verbs match your search.</div>`;
      return;
    }
    container.innerHTML = `
      <div class="panel" style="padding:0;overflow:hidden">
        <div class="stem-table-wrap">
          <table class="stem-table">
            <thead>
              <tr>
                <th>Infinitive (${richText('مصدر')})</th>
                <th>Past Stem</th>
                <th>Present Stem</th>
                <th>Present / Past (I)</th>
                <th>Meaning</th>
                <th>Audio</th>
              </tr>
            </thead>
            <tbody>
              ${stems.map((v) => `
                <tr>
                  <td>${faSpan(v.inf, 'stem-fa')}<div class="tr" style="font-size:11.5px">${esc(v.tr)}</div></td>
                  <td>${faSpan(v.past, 'stem-pill')}</td>
                  <td>${faSpan(v.pres, 'stem-pill accent')}</td>
                  <td><div class="fa" lang="fa" dir="rtl" style="font-size:15px">${esc(v.exPres)}</div><div class="tr" style="font-size:11.5px">${richText(v.exPast)}</div></td>
                  <td>${esc(v.en)}</td>
                  <td>
                    <div style="display:flex;gap:4px">
                      <button class="audio-btn" style="width:32px;height:32px" data-act="say-text" data-fa="${esc(v.inf)}" aria-label="Listen to ${esc(v.tr)}">${ICONS.volume}</button>
                      <button class="audio-btn slow" style="height:32px;padding:0 8px;font-size:11px" data-act="say-text" data-fa="${esc(v.exPres.split('/')[0].trim())}" data-slow="1">0.7×</button>
                    </div>
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
    return;
  }

  if (lexTab !== 'words') return;

  const rows = DB.items.filter((it) => {
    if (levelFilter >= 0 && it.l !== levelFilter) return false;
    if (registerFilter === 'starred' && !state.stars[it.id]) return false;
    if (registerFilter !== 'all' && registerFilter !== 'starred' && it.register !== registerFilter) return false;
    if (!q) return true;
    const cog = cognateFor(it.fa).toLowerCase();
    return (
      it.fa.includes(q) ||
      it.tr.toLowerCase().includes(q) ||
      it.en.toLowerCase().includes(q) ||
      (it.note && it.note.toLowerCase().includes(q)) ||
      (state.set.cognates && cog.includes(q))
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
        const cog = state.set.cognates ? cognateFor(it.fa) : '';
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
                ${it.note ? `<span class="tr" style="font-size:12px;opacity:0.8">· ${richText(it.note)}</span>` : ''}
                ${cog ? `<span class="tag spoken" style="font-size:11px">${esc(cog)}</span>` : ''}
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
