/**
 * Lexicon & Reference — search-first dictionary with normalized Persian/English
 * matching, cancellable race-safe Dictionary requests, verified lexical metadata,
 * Verb Stems table, Grammar Guide, and non-destructive filter sheets.
 */

import { DB } from '../services/curriculum.js';
import { state, masteryLevel } from '../state.js';
import { normalizePersianForSearch } from '../domain/persian-text.js';
import { ICONS, esc, faSpan, richText, registerTag } from '../ui/helpers.js';
import { openSheet } from '../ui/dialogs.js';
import { vocabArtSvg, emptyStateSvg } from '../ui/art.js';
import {
  loadDictManifest, getDictMeta, searchDictionary, formatBytes
} from '../services/dictionary.js';

const PAGE_SIZE = 40;

let lexTab = 'words'; // words | dict | stems | grammar
let query = '';
let dictQuery = '';
let dictState = { loading: false, error: '', results: [], total: 0, mode: 'empty', searched: false };
let dictRequestId = 0;
let dictAbortCtrl = null;
let dictInitTimer = null;
let levelFilter = -1;
let registerFilter = 'all'; // all | formal | spoken | literary | starred
let visibleLimit = PAGE_SIZE;

export function getLexTab() { return lexTab; }
export function setLexTab(t) {
  lexTab = ['words', 'dict', 'stems', 'grammar'].includes(t) ? t : 'words';
  visibleLimit = PAGE_SIZE;
  if (lexTab !== 'dict' && dictInitTimer) {
    clearTimeout(dictInitTimer);
    dictInitTimer = null;
  }
}
export function setLexQuery(q) { query = q; visibleLimit = PAGE_SIZE; }
export function setDictQuery(q) { dictQuery = q; }
export function setLexLevel(l) { levelFilter = Number(l); visibleLimit = PAGE_SIZE; }
export function setLexRegister(r) { registerFilter = r; visibleLimit = PAGE_SIZE; }
export function showMoreLex() { visibleLimit += PAGE_SIZE; }

function cognateFor(fa) {
  const map = DB.ref?.cognates;
  if (!map || !fa) return '';
  return map[fa] || map[fa.trim()] || '';
}

function activeFilterCount() {
  let n = 0;
  if (levelFilter >= 0) n++;
  if (registerFilter !== 'all') n++;
  if (state.set.cognates) n++;
  return n;
}

/**
 * Enrich Wiktionary entries only with verified in-app curriculum / verb-stem metadata.
 * Never invents linguistic forms.
 */
function enrichDictionaryEntry(entry) {
  const norm = normalizePersianForSearch(entry.word);
  if (!norm) return null;
  const stem = DB.verbStemByNormInf?.[norm];
  const curr = DB.byNormFa?.[norm];
  if (!stem && !curr) return null;
  const extra = {};
  if (stem) {
    extra.infinitive = stem.inf;
    extra.pastStem = stem.past;
    extra.presentStem = stem.pres;
    extra.exPres = stem.exPres;
    extra.exPast = stem.exPast;
    extra.sourceNote = 'Verb stems from FarsiFlow reference';
  }
  if (curr) {
    if (curr.register && curr.register !== 'neutral') extra.register = curr.register;
    const lv = DB.levels[curr.l];
    if (lv) extra.cefr = lv.code;
    const u = DB.units[curr.u];
    if (u) extra.unitTitle = u.title;
    extra.curriculumId = curr.id;
  }
  return extra;
}

function renderSubTabs() {
  const tabs = [
    ['words', 'Words'],
    ['dict', 'Dictionary'],
    ['stems', 'Verbs'],
    ['grammar', 'Grammar']
  ];
  return `
    <div class="seg-tabs" role="tablist" aria-label="Lexicon sections">
      ${tabs.map(([id, lbl]) => `
        <button type="button" class="seg-tab ${lexTab === id ? 'active' : ''}" role="tab" aria-selected="${lexTab === id}" tabindex="${lexTab === id ? '0' : '-1'}" data-act="lex-tab" data-tab="${id}">${esc(lbl)}</button>
      `).join('')}
    </div>
  `;
}

export function showLexFilterSheet(onChange) {
  const updateChipStates = (root) => {
    root.querySelectorAll('[data-flvl]').forEach((b) => {
      const active = Number(b.getAttribute('data-flvl')) === levelFilter;
      b.classList.toggle('active', active);
      b.setAttribute('aria-pressed', String(active));
    });
    root.querySelectorAll('[data-freg]').forEach((b) => {
      const active = b.getAttribute('data-freg') === registerFilter;
      b.classList.toggle('active', active);
      b.setAttribute('aria-pressed', String(active));
    });
  };

  openSheet(`
    <h3>Filter Lexicon</h3>
    <div class="filter-group">
      <div class="kicker-sm">Level</div>
      <div class="chip-row wrap">
        <button type="button" class="chip ${levelFilter === -1 ? 'active' : ''}" data-flvl="-1" aria-pressed="${levelFilter === -1}">All</button>
        ${DB.levels.map((lv, i) => `
          <button type="button" class="chip ${levelFilter === i ? 'active' : ''}" style="--c:${lv.accent}" data-flvl="${i}" aria-pressed="${levelFilter === i}">${esc(lv.code)}</button>
        `).join('')}
      </div>
    </div>
    <div class="filter-group">
      <div class="kicker-sm">Register</div>
      <div class="chip-row wrap">
        ${[
          ['all', 'All'],
          ['formal', 'Formal (کتابی)'],
          ['spoken', 'Spoken (محاوره)'],
          ['literary', 'Literary'],
          ['starred', 'Starred']
        ].map(([k, lbl]) => `
          <button type="button" class="chip ${registerFilter === k ? 'active' : ''}" data-freg="${k}" aria-pressed="${registerFilter === k}">${richText(lbl)}</button>
        `).join('')}
      </div>
    </div>
    <div class="setting-row" style="border-top:1px solid var(--border);padding-top:14px">
      <div>
        <span class="setting-title">Urdu / Hindi cognates</span>
        <div class="setting-hint">Show shared words where available.</div>
      </div>
      <button type="button" class="toggle ${state.set.cognates ? 'on' : ''}" data-act="toggle-set" data-key="cognates" role="switch" aria-checked="${!!state.set.cognates}" aria-label="Show Urdu / Hindi cognates"></button>
    </div>
    <div class="sheet-actions">
      <button type="button" class="btn" data-act="close-sheet">Done</button>
      <button type="button" class="btn ghost" id="lex-filter-reset">Reset</button>
    </div>
  `, { ariaLabel: 'Filter lexicon', onClose: onChange });

  const root = document.getElementById('active-sheet');
  if (!root) return;
  root.querySelectorAll('[data-flvl]').forEach((b) => b.addEventListener('click', () => {
    setLexLevel(b.getAttribute('data-flvl'));
    updateChipStates(root);
    onChange?.();
  }));
  root.querySelectorAll('[data-freg]').forEach((b) => b.addEventListener('click', () => {
    setLexRegister(b.getAttribute('data-freg'));
    updateChipStates(root);
    onChange?.();
  }));
  root.querySelector('#lex-filter-reset')?.addEventListener('click', () => {
    setLexLevel(-1);
    setLexRegister('all');
    updateChipStates(root);
    onChange?.();
  });
}

export function showLexDetailSheet(itemId) {
  const it = DB.itemMap[itemId];
  if (!it) return;
  const lv = DB.levels[it.l];
  const starred = !!state.stars[it.id];
  const m = masteryLevel(it.id);
  const cog = cognateFor(it.fa);
  const unit = DB.units[it.u];
  const stem = DB.verbStemByNormInf?.[normalizePersianForSearch(it.fa)];
  openSheet(`
    <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
      <span class="tag cefr" style="--c:${lv.accent}">${esc(lv.code)}</span>
      ${registerTag(it.register)}
      <span class="tag"><span class="mastery-dot ${m}" aria-hidden="true"></span> ${esc(m)}</span>
    </div>
    <div class="detail-hero">
      ${vocabArtSvg(it.fa, 48) || ''}
      ${faSpan(it.fa, 'detail-fa')}
      <div style="font-family:var(--font-display);font-size:22px;font-weight:600">${esc(it.en)}</div>
      <div class="tr" style="font-size:15px">${esc(it.tr)}</div>
    </div>
    <div style="display:flex;gap:10px;justify-content:center;margin:6px 0 4px;flex-wrap:wrap">
      <button type="button" class="btn soft" data-act="say-text" data-fa="${esc(it.fa)}">${ICONS.volume} Listen</button>
      <button type="button" class="btn outline" data-act="say-text" data-fa="${esc(it.fa)}" data-slow="1">${ICONS.turtle} 0.7×</button>
      <button type="button" class="btn outline" data-act="say-text" data-fa="${esc(it.fa)}" data-repeat="2">${ICONS.rotate} ×2</button>
    </div>
    ${stem ? `
      <div class="dict-meta-grid">
        <div><span class="kicker-sm">Past stem</span><div>${faSpan(stem.past, 'stem-pill')}</div></div>
        <div><span class="kicker-sm">Present stem</span><div>${faSpan(stem.pres, 'stem-pill accent')}</div></div>
      </div>
    ` : ''}
    ${it.note ? `<div class="note-callout">${richText(it.note)}</div>` : ''}
    ${cog ? `<div class="note-callout" style="border-left-color:var(--accent-saffron);background:var(--accent-saffron-soft)">${esc(cog)}</div>` : ''}
    ${unit ? `<div class="tr" style="font-size:12.5px">From unit: ${richText(unit.title)}</div>` : ''}
    <div class="sheet-actions">
      <button type="button" class="btn outline" data-act="toggle-star" data-id="${it.id}" data-refresh-detail="1">
        ${starred ? ICONS.starFill : ICONS.star} ${starred ? 'Saved' : 'Save'}
      </button>
      <button type="button" class="btn" data-act="close-sheet">Close</button>
    </div>
  `, { title: it.en, ariaLabel: `${it.en} details` });
}

export async function runDictSearch(rawQuery) {
  dictQuery = rawQuery;
  const q = String(rawQuery || '').trim();

  if (dictAbortCtrl) {
    dictAbortCtrl.abort();
    dictAbortCtrl = null;
  }
  const reqId = ++dictRequestId;

  if (!q) {
    dictState = { loading: false, error: '', results: [], total: 0, mode: 'empty', searched: false };
    drawDictResults();
    return;
  }

  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  dictAbortCtrl = ctrl;
  dictState = { ...dictState, loading: true, error: '', searched: true };
  drawDictResults();

  try {
    const res = await searchDictionary(q, 40, {
      signal: ctrl?.signal,
      enrichEntry: enrichDictionaryEntry
    });
    if (reqId !== dictRequestId) return; // stale response guard
    dictState = { loading: false, error: '', ...res, searched: true };
  } catch (err) {
    if (err?.name === 'AbortError' || reqId !== dictRequestId) return;
    dictState = {
      loading: false,
      error: err?.message || 'Could not search dictionary right now.',
      results: [],
      total: 0,
      mode: 'empty',
      searched: true
    };
  } finally {
    if (dictAbortCtrl === ctrl) dictAbortCtrl = null;
  }
  drawDictResults();
}

export function drawDictBanner() {
  const el = document.getElementById('dict-offline-bar');
  if (!el) return;
  const meta = getDictMeta();
  if (!meta) {
    el.innerHTML = `<div class="dict-bar-meta"><span class="tr">Loading dictionary info…</span></div>`;
    return;
  }
  const countText = `${meta.entryCount.toLocaleString()} entries`;
  const sizeText = formatBytes(meta.totalBytes);
  el.innerHTML = `
    <div class="dict-bar-meta">
      <strong>${esc(countText)} · ${esc(sizeText)}</strong>
      <div class="tr" style="font-size:12px">Available offline · Text reference only · Separate from lessons</div>
    </div>
    <span class="tag ok">Offline ready</span>
  `;
}

export function drawDictResults() {
  const container = document.getElementById('dict-results');
  if (!container) return;
  if (dictState.loading) {
    container.innerHTML = `<div class="panel empty-state" role="status"><span class="loading-spinner" aria-hidden="true"></span> Searching dictionary…</div>`;
    return;
  }
  if (dictState.error) {
    container.innerHTML = `
      <div class="panel empty-state" role="alert">
        ${emptyStateSvg('book', 54)}
        <p style="margin-top:8px">${esc(dictState.error)}</p>
        <button type="button" class="btn outline sm" style="margin-top:12px" data-act="dict-retry">${ICONS.rotate} Try again</button>
      </div>`;
    return;
  }
  if (!dictState.searched || !dictQuery.trim()) {
    container.innerHTML = `
      <div class="panel empty-state">
        ${emptyStateSvg('book', 56)}
        <p style="margin-top:8px">Search in Persian (e.g. ${richText('کتاب')}, ${richText('آب')}) or English (e.g. water, book).</p>
        <p class="tr" style="font-size:12.5px;margin-top:4px">Handles ی/ي, ک/ك, digits, half-spaces, and vowel marks automatically. Text-only reference.</p>
      </div>`;
    return;
  }
  if (!dictState.results.length) {
    container.innerHTML = `
      <div class="panel empty-state">
        ${emptyStateSvg('search', 54)}
        <p style="margin-top:8px">No dictionary entries match “${esc(dictQuery)}”.</p>
      </div>`;
    return;
  }
  container.innerHTML = `
    <div class="tr" style="margin-bottom:10px;font-size:13px" aria-live="polite">
      ${dictState.total}${dictState.total >= 40 ? '+' : ''} ${dictState.total === 1 ? 'entry' : 'entries'} · ${dictState.mode === 'fa' ? 'Persian → English' : 'English → Persian'}
    </div>
    <div class="dict-list">
      ${dictState.results.map((e) => `
        <article class="dict-entry">
          <div class="dict-entry-head">
            ${faSpan(e.word, 'dict-fa')}
            <div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end">
              ${e.cefr ? `<span class="tag accent">${esc(e.cefr)}</span>` : ''}
              ${registerTag(e.register)}
              ${e.pos ? `<span class="tag">${esc(e.pos)}</span>` : ''}
            </div>
          </div>
          ${e.tr ? `<div class="tr" style="font-size:13px;margin-top:2px">${esc(e.tr)}</div>` : ''}
          <ol class="dict-meanings">
            ${(e.meanings || []).map((m) => `<li>${esc(m)}</li>`).join('')}
          </ol>
          ${(e.plural || e.pastStem || e.presentStem) ? `
            <div class="dict-meta-pills">
              ${e.plural ? `<span class="tag">pl. ${richText(e.plural)}</span>` : ''}
              ${e.pastStem ? `<span class="tag">past ${richText(e.pastStem)}</span>` : ''}
              ${e.presentStem ? `<span class="tag accent">pres. ${richText(e.presentStem)}</span>` : ''}
            </div>
          ` : ''}
          ${e.example ? `
            <div class="dict-ex">
              ${faSpan(e.example[0], 'dict-ex-fa')}
              <div class="tr" style="font-size:12.5px">${esc(e.example[1])}</div>
            </div>
          ` : ''}
          ${e.sourceNote ? `<div class="tr" style="font-size:11.5px;margin-top:6px">${esc(e.sourceNote)}</div>` : ''}
        </article>
      `).join('')}
    </div>
  `;
}

export function renderLexicon() {
  const fCount = activeFilterCount();

  if (lexTab === 'dict') {
    if (dictInitTimer) clearTimeout(dictInitTimer);
    dictInitTimer = setTimeout(async () => {
      dictInitTimer = null;
      if (lexTab !== 'dict') return;
      await loadDictManifest();
      if (lexTab !== 'dict') return;
      drawDictBanner();
      if (dictQuery.trim() && !dictState.results.length && !dictState.loading) {
        runDictSearch(dictQuery);
      } else {
        drawDictResults();
      }
    }, 0);
    return `
      <div class="stage-inner enter">
        <div class="page-head">
          <h1 class="page-title">Lexicon</h1>
        </div>
        ${renderSubTabs()}
        <div class="panel dict-offline-bar" id="dict-offline-bar"></div>
        <div class="search-row">
          <div class="search-wrap">
            ${ICONS.search}
            <input class="input" id="dict-search" type="search" value="${esc(dictQuery)}" placeholder="Search Persian or English dictionary…" aria-label="Search dictionary" autocomplete="off">
          </div>
        </div>
        <div id="dict-results"></div>
        <p class="dict-credit">
          Dictionary definitions from <a href="https://en.wiktionary.org/" target="_blank" rel="noopener noreferrer">Wiktionary</a>
          via <a href="https://kaikki.org/dictionary/Persian/index.html" target="_blank" rel="noopener noreferrer">kaikki.org</a>,
          licensed under <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener noreferrer">CC BY-SA 4.0</a>.
          Filtered for family-friendly learning.
        </p>
      </div>
    `;
  }

  if (lexTab === 'stems') {
    return `
      <div class="stage-inner enter">
        <div class="page-head">
          <h1 class="page-title">Lexicon</h1>
        </div>
        ${renderSubTabs()}
        <div class="search-row">
          <div class="search-wrap">
            ${ICONS.search}
            <input class="input" id="lex-search" type="search" value="${esc(query)}" placeholder="Search verbs or stems…" aria-label="Search verb stems" autocomplete="off">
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
          <h1 class="page-title">Lexicon</h1>
        </div>
        ${renderSubTabs()}
        <div class="stack-md">
          ${cards.map((c) => `
            <article class="panel" style="margin:0">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:8px;flex-wrap:wrap">
                <h2>${richText(c.title)}</h2>
                <span class="tag accent">${esc(c.badge)}</span>
              </div>
              <div class="note-callout" style="margin-bottom:12px">${richText(c.rule)}</div>
              <div class="vowel-examples">
                ${(c.examples || []).map((ex) => `
                  <div class="example-bar" style="margin:0">
                    <div style="min-width:0">
                      ${faSpan(ex.fa, '')}
                      <div class="tr">${esc(ex.tr)} — ${esc(ex.en)}</div>
                    </div>
                    <button type="button" class="audio-btn sm-btn" data-act="say-text" data-fa="${esc(ex.fa)}" aria-label="Play example">${ICONS.volume}</button>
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
        <h1 class="page-title">Lexicon</h1>
      </div>
      ${renderSubTabs()}
      <div class="search-row">
        <div class="search-wrap">
          ${ICONS.search}
          <input class="input" id="lex-search" type="search" value="${esc(query)}" placeholder="Search Persian or English…" aria-label="Search lexicon" autocomplete="off">
        </div>
        <button type="button" class="btn outline filter-btn ${fCount ? 'has-filters' : ''}" data-act="lex-filters" aria-label="Open filters">
          ${ICONS.filter} Filters${fCount ? ` (${fCount})` : ''}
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
  const normFaQ = normalizePersianForSearch(query);

  if (lexTab === 'stems') {
    const stems = (DB.ref?.verbStems || []).filter((v) => {
      if (!q) return true;
      return (
        (normFaQ && (
          normalizePersianForSearch(v.inf).includes(normFaQ) ||
          normalizePersianForSearch(v.past).includes(normFaQ) ||
          normalizePersianForSearch(v.pres).includes(normFaQ)
        )) ||
        v.tr.toLowerCase().includes(q) ||
        v.en.toLowerCase().includes(q)
      );
    });
    if (!stems.length) {
      container.innerHTML = `<div class="panel empty-state">No verbs match “${esc(query)}”.</div>`;
      return;
    }
    container.innerHTML = `
      <div class="panel" style="padding:0;overflow:hidden">
        <div class="stem-table-wrap">
          <table class="stem-table">
            <caption class="sr-only">Persian verb infinitives and stems</caption>
            <thead>
              <tr>
                <th scope="col">Infinitive (${richText('مصدر')})</th>
                <th scope="col">Past</th>
                <th scope="col">Present</th>
                <th scope="col">Meaning</th>
                <th scope="col"><span class="sr-only">Listen</span></th>
              </tr>
            </thead>
            <tbody>
              ${stems.map((v) => `
                <tr>
                  <td>${faSpan(v.inf, 'stem-fa')}<div class="tr" style="font-size:12px">${esc(v.tr)}</div></td>
                  <td>${faSpan(v.past, 'stem-pill')}</td>
                  <td>${faSpan(v.pres, 'stem-pill accent')}</td>
                  <td>${esc(v.en)}<div class="tr" style="font-size:11.5px">${richText(v.exPres)} · ${richText(v.exPast)}</div></td>
                  <td>
                    <button type="button" class="audio-btn sm-btn" data-act="say-text" data-fa="${esc(v.inf)}" aria-label="Listen to ${esc(v.tr)}">${ICONS.volume}</button>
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
      (normFaQ && normalizePersianForSearch(it.fa).includes(normFaQ)) ||
      it.tr.toLowerCase().includes(q) ||
      it.en.toLowerCase().includes(q) ||
      (it.note && it.note.toLowerCase().includes(q)) ||
      (state.set.cognates && cog.includes(q))
    );
  });

  if (!rows.length) {
    container.innerHTML = `<div class="panel empty-state">${emptyStateSvg('search', 54)}<p style="margin-top:8px">No matches found. Try clearing your filters or searching in English.</p></div>`;
    return;
  }

  const shown = rows.slice(0, visibleLimit);
  const remaining = rows.length - shown.length;

  container.innerHTML = `
    <div class="tr" style="margin-bottom:10px;font-size:13px">${rows.length} ${rows.length === 1 ? 'result' : 'results'}</div>
    <div class="lexicon-list">
      ${shown.map((it) => {
        const cog = state.set.cognates ? cognateFor(it.fa) : '';
        return `
          <div class="lex-row-compact">
            <button type="button" class="lex-row-tap" data-act="lex-detail" data-id="${it.id}">
              ${faSpan(it.fa, 'lex-fa-compact')}
              <span class="lex-en-compact">
                <strong>${esc(it.en)}</strong>
                ${cog ? `<small class="lex-cog">${esc(cog)}</small>` : ''}
              </span>
            </button>
            <button type="button" class="audio-btn sm-btn" data-act="say-text" data-fa="${esc(it.fa)}" aria-label="Listen to ${esc(it.en)}">${ICONS.volume}</button>
          </div>
        `;
      }).join('')}
    </div>
    ${remaining > 0 ? `
      <div style="text-align:center;margin-top:16px">
        <button type="button" class="btn outline" data-act="lex-more">Show ${Math.min(PAGE_SIZE, remaining)} more (${remaining} left)</button>
      </div>
    ` : ''}
  `;
}

export function getDictQuery() { return dictQuery; }
