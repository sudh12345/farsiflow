/**
 * Script Lab — interactive Persian alphabet studio with contextual letter forms,
 * optional stroke-tracing writing practice pad, minimal-pair listening, and
 * graded letter-joining quizzes.
 */

import { DB } from '../services/curriculum.js';
import { ICONS, esc, faSpan, richText, shuffle } from '../ui/helpers.js';
import { openSheet } from '../ui/dialogs.js';

const JOIN_SET_SIZE = 10;

let activeChar = 'آ';
let scriptMode = 'alphabet'; // alphabet | vowels | special | join
let joinSetIdx = 0;
let joinQueue = [];
let joinPos = 0;
let joinPicked = null;
let joinOpts = [];
let joinWrongSet = new Set();
let joinDone = false;
let specialQuiz = null;

export function getScriptMode() {
  return scriptMode;
}

export function setActiveChar(ch) {
  activeChar = ch;
}

export function setScriptMode(mode) {
  scriptMode = ['alphabet', 'vowels', 'special', 'join'].includes(mode) ? mode : 'alphabet';
  if (scriptMode === 'join' && !joinQueue.length) startJoinSet(joinSetIdx);
  if (scriptMode === 'special' && !specialQuiz) setupSpecialQuiz();
}

export function startJoinSet(setIdx = 0) {
  const list = DB.ref?.letterJoining || [];
  if (!list.length) return;
  const totalSets = Math.ceil(list.length / JOIN_SET_SIZE);
  joinSetIdx = ((Number(setIdx) % totalSets) + totalSets) % totalSets;
  const start = joinSetIdx * JOIN_SET_SIZE;
  const end = Math.min(list.length, start + JOIN_SET_SIZE);
  joinQueue = [];
  for (let i = start; i < end; i++) joinQueue.push(i);
  joinPos = 0;
  joinWrongSet = new Set();
  joinDone = false;
  setupJoinCurrent();
}

function setupJoinCurrent() {
  const list = DB.ref?.letterJoining || [];
  if (!list.length || !joinQueue.length) return;
  if (joinPos >= joinQueue.length) {
    joinDone = true;
    joinPicked = null;
    joinOpts = [];
    return;
  }
  const item = list[joinQueue[joinPos]];
  joinPicked = null;
  joinOpts = shuffle([item.word, ...item.distractors]);
}

export function pickJoinAnswer(word) {
  if (joinPicked !== null || joinDone || !joinQueue.length) return;
  const list = DB.ref?.letterJoining || [];
  const item = list[joinQueue[joinPos]];
  if (!item) return;
  joinPicked = word;
  if (word !== item.word) {
    joinWrongSet.add(item.word);
    joinQueue.push(joinQueue[joinPos]);
  }
}

export function nextJoinRound(step = 1) {
  const list = DB.ref?.letterJoining || [];
  if (!list.length) return;
  if (!joinQueue.length) {
    startJoinSet(joinSetIdx);
    return;
  }
  if (step < 0) {
    if (joinPos > 0) {
      joinDone = false;
      joinPos--;
      setupJoinCurrent();
    } else {
      startJoinSet(joinSetIdx - 1);
    }
    return;
  }
  if (joinDone) {
    startJoinSet(joinSetIdx + 1);
    return;
  }
  joinPos++;
  setupJoinCurrent();
}

function setupSpecialQuiz() {
  const pool = (DB.ref?.specialLetters || []).flatMap((s) =>
    s.pairs.map((p) => ({ ...p, char: s.char, charName: s.name }))
  );
  if (pool.length < 3) return;
  const target = pool[Math.floor(Math.random() * pool.length)];
  const distractors = shuffle(pool.filter((x) => x.fa !== target.fa)).slice(0, 3);
  specialQuiz = { target, opts: shuffle([target, ...distractors]), picked: null };
}

export function pickSpecialQuiz(fa) {
  if (!specialQuiz || specialQuiz.picked !== null) return;
  specialQuiz.picked = fa;
}

export function resetSpecialQuiz() {
  setupSpecialQuiz();
}

/**
 * Attach lightweight touch/pointer drawing onto any .trace-canvas inside `root`.
 */
export function bindTraceCanvas(root = document) {
  const canvases = root?.querySelectorAll?.('.trace-canvas') || [];
  canvases.forEach((canvas) => {
    if (canvas.dataset.bound === '1') return;
    canvas.dataset.bound = '1';
    const ctx = canvas.getContext?.('2d');
    if (!ctx) return;

    let drawing = false;
    const pos = (e) => {
      const r = canvas.getBoundingClientRect();
      return {
        x: ((e.clientX - r.left) / Math.max(1, r.width)) * canvas.width,
        y: ((e.clientY - r.top) / Math.max(1, r.height)) * canvas.height
      };
    };

    const start = (e) => {
      drawing = true;
      canvas.setPointerCapture?.(e.pointerId);
      const p = pos(e);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#0e7c7b';
    };
    const move = (e) => {
      if (!drawing) return;
      const p = pos(e);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
    };
    const end = () => {
      drawing = false;
    };

    canvas.addEventListener('pointerdown', start);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
  });
}

export function clearTraceCanvas(btn) {
  const wrap = btn?.closest?.('.trace-box');
  const canvas = wrap?.querySelector('.trace-canvas');
  const ctx = canvas?.getContext?.('2d');
  if (canvas && ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
}

function letterDetailMarkup(current) {
  return `
    <div class="inspector-hero">
      <div class="inspector-glyph" lang="fa" dir="rtl">${esc(current.char)}</div>
      <div style="flex:1;min-width:0">
        <span class="tag ${current.connectsLeft ? 'ok' : 'spoken'}" style="margin-bottom:6px">
          ${current.connectsLeft ? 'Connects both sides' : 'Right-only (non-connector)'}
        </span>
        <h2 style="font-family:var(--font-display);font-size:22px">${esc(current.en)}</h2>
        <div class="tr">${richText(current.name)} · <code>${esc(current.ipa)}</code></div>
      </div>
      <div style="display:flex;flex-direction:column;gap:8px">
        <button type="button" class="audio-btn" data-act="say-text" data-fa="${esc(current.char)}" aria-label="Listen to ${esc(current.tr)}">${ICONS.volume}</button>
        <button type="button" class="audio-btn slow" data-act="say-text" data-fa="${esc(current.char)}" data-slow="1" aria-label="Listen slowly">${ICONS.turtle}</button>
      </div>
    </div>

    <div class="forms-grid" aria-label="Contextual letter forms">
      <div class="form-box"><span class="fa" lang="fa" dir="rtl">${esc(current.forms.iso)}</span><span>Isolated</span></div>
      <div class="form-box"><span class="fa" lang="fa" dir="rtl">${esc(current.forms.ini)}</span><span>Initial</span></div>
      <div class="form-box"><span class="fa" lang="fa" dir="rtl">${esc(current.forms.med)}</span><span>Medial</span></div>
      <div class="form-box"><span class="fa" lang="fa" dir="rtl">${esc(current.forms.fin)}</span><span>Final</span></div>
    </div>

    <div class="trace-box">
      <div class="trace-head">
        <span class="kicker-sm" style="margin:0">Trace practice</span>
        <button type="button" class="btn ghost sm" data-act="trace-clear">${ICONS.rotate} Clear</button>
      </div>
      <div class="trace-stage">
        <span class="trace-guide fa" lang="fa" dir="rtl" aria-hidden="true">${esc(current.char)}</span>
        <canvas class="trace-canvas" width="280" height="120" aria-label="Drawing pad to practice tracing ${esc(current.en)}"></canvas>
      </div>
    </div>

    <div class="note-callout">${richText(current.tip)}</div>

    <div class="example-bar">
      <div style="min-width:0">
        <div class="kicker-sm">Example</div>
        <div style="display:flex;align-items:baseline;gap:10px;margin-top:2px;flex-wrap:wrap">
          ${faSpan(current.example.fa, '')}
          <span class="tr"><strong>${esc(current.example.tr)}</strong> · ${esc(current.example.en)}</span>
        </div>
      </div>
      <div style="display:flex;gap:6px">
        <button type="button" class="audio-btn" data-act="say-text" data-fa="${esc(current.example.fa)}" aria-label="Listen to example">${ICONS.volume}</button>
        <button type="button" class="audio-btn slow" data-act="say-text" data-fa="${esc(current.example.fa)}" data-slow="1" aria-label="Listen to example slowly">0.7×</button>
      </div>
    </div>
  `;
}

export function showLetterSheet(ch) {
  const current = DB.alphabet.find((l) => l.char === ch);
  if (!current) return;
  openSheet(`
    ${letterDetailMarkup(current)}
    <div class="sheet-actions">
      <button type="button" class="btn outline" data-act="close-sheet">Close</button>
    </div>
  `, { title: `${current.en} (${current.char})`, ariaLabel: `Letter ${current.en}` });
  const root = document.getElementById('active-sheet');
  if (root) bindTraceCanvas(root);
}

function renderTabs() {
  const tabs = [
    ['alphabet', 'Alphabet'],
    ['vowels', 'Vowels'],
    ['special', 'Sounds'],
    ['join', 'Join']
  ];
  return `
    <div class="seg-tabs" role="tablist" aria-label="Script Lab sections">
      ${tabs.map(([id, label]) => `
        <button type="button" class="seg-tab ${scriptMode === id ? 'active' : ''}" role="tab" aria-selected="${scriptMode === id}" tabindex="${scriptMode === id ? '0' : '-1'}" data-act="script-mode" data-mode="${id}">
          ${esc(label)}
        </button>
      `).join('')}
    </div>
  `;
}

function renderAlphabet() {
  const letters = DB.alphabet;
  const current = letters.find((l) => l.char === activeChar) || letters[0];

  const groups = [];
  const seen = new Map();
  for (const l of letters) {
    if (!seen.has(l.group)) {
      const grp = { name: l.group, items: [] };
      seen.set(l.group, grp);
      groups.push(grp);
    }
    seen.get(l.group).items.push(l);
  }

  const tileLabel = (l) => {
    if (l.char === 'ح') return 'he-jīmī';
    if (l.char === 'ه') return 'he-chashm';
    if (l.char === 'آ') return 'madd';
    return l.tr.split(' ')[0];
  };

  return `
    <p class="tr" style="margin-bottom:14px;font-size:13.5px">
      ${richText('Amber tiles are the 7 non-connectors (ا، د، ذ، ر، ز، ژ، و) plus آ, the madd variant of ا (8 total). Tap any letter to hear, inspect, and trace it.')}
    </p>
    <div class="script-layout">
      <div class="panel script-grid-panel">
        ${groups.map((g) => `
          <div class="script-group-title">${esc(g.name)}</div>
          <div class="letter-grid">
            ${g.items.map((l) => `
              <button type="button" class="letter-tile ${l.char === current.char ? 'active' : ''} ${!l.connectsLeft ? 'non-conn' : ''}"
                      data-act="pick-char" data-ch="${esc(l.char)}"
                      aria-pressed="${l.char === current.char}"
                      aria-label="${esc(l.name)}">
                <span class="fa" lang="fa" dir="rtl">${esc(l.char)}</span>
                <small>${esc(tileLabel(l))}</small>
              </button>
            `).join('')}
          </div>
        `).join('')}
      </div>

      <aside class="letter-inspector desktop-only" aria-label="Selected letter details">
        ${letterDetailMarkup(current)}
      </aside>
    </div>
  `;
}

function renderVowelGroup(title, subtitle, items) {
  if (!items?.length) return '';
  return `
    <section class="panel">
      <h3>${esc(title)}</h3>
      <p class="panel-desc">${esc(subtitle)}</p>
      <div class="ref-card-grid">
        ${items.map((v) => `
          <article class="ref-subcard">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:6px">
              <div style="min-width:0">
                <div style="font-weight:700;font-size:15px">${esc(v.name)}</div>
                <div class="tr" style="font-size:12.5px">${richText(v.faName)} · ${esc(v.sound)}</div>
              </div>
              <div class="vowel-glyph fa" lang="fa" dir="rtl">${esc(v.mark)}</div>
            </div>
            <p class="tr" style="font-size:13px;margin-bottom:10px">${richText(v.note)}</p>
            <div class="vowel-examples">
              ${v.examples.map((ex) => `
                <div class="vowel-ex-row">
                  <span class="tag">${esc(ex.pos)}</span>
                  ${faSpan(ex.fa, 'vowel-ex-fa')}
                  <span class="tr" style="flex:1;min-width:0"><strong>${esc(ex.tr)}</strong> · ${esc(ex.en)}</span>
                  <button type="button" class="audio-btn sm-btn" data-act="say-text" data-fa="${esc(ex.plain || ex.fa)}" aria-label="Listen to ${esc(ex.tr)}">${ICONS.volume}</button>
                </div>
              `).join('')}
            </div>
          </article>
        `).join('')}
      </div>
    </section>
  `;
}

function renderVowels() {
  const vw = DB.ref?.vowels || {};
  return `
    ${renderVowelGroup('Short Vowels (harakāt)', 'Usually unwritten in everyday Persian — learn these marks first for reading accuracy.', vw.short)}
    ${renderVowelGroup('Long Vowels', 'Always written as full letters in Persian spelling.', vw.long)}
    ${renderVowelGroup('Diphthongs', 'Vowel glides combining a short vowel with ی or و.', vw.diphthongs)}
    ${renderVowelGroup('Special Signs', 'Common marks in adverbs, doubled consonants, and ezāfe.', vw.signs)}
  `;
}

function renderSpecialLetters() {
  const list = DB.ref?.specialLetters || [];
  if (!specialQuiz) setupSpecialQuiz();

  const quizHtml = specialQuiz ? `
    <section class="panel">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:10px">
        <div>
          <h3>Minimal-Pair Ear Check</h3>
          <p class="panel-desc" style="margin-bottom:0">Listen and choose the word you hear.</p>
        </div>
        <div style="display:flex;gap:8px;align-items:center">
          <button type="button" class="audio-btn" data-act="say-text" data-fa="${esc(specialQuiz.target.fa)}" aria-label="Play word">${ICONS.volume}</button>
          <button type="button" class="audio-btn slow" data-act="say-text" data-fa="${esc(specialQuiz.target.fa)}" data-slow="1" aria-label="Play word slowly">0.7×</button>
          <button type="button" class="btn soft sm" data-act="special-next">${ICONS.rotate} New</button>
        </div>
      </div>
      <div class="opts">
        ${specialQuiz.opts.map((opt) => {
          const isPicked = specialQuiz.picked === opt.fa;
          const isTarget = opt.fa === specialQuiz.target.fa;
          const cls = specialQuiz.picked ? (isTarget ? 'good' : isPicked ? 'bad' : '') : '';
          return `
            <button type="button" class="opt ${cls}" data-act="special-pick" data-fa="${esc(opt.fa)}" ${specialQuiz.picked ? 'disabled' : ''}>
              ${faSpan(opt.fa)}
              ${specialQuiz.picked ? `<span class="tr" style="font-size:12px">${esc(opt.tr)} · ${esc(opt.en)}</span>` : ''}
            </button>
          `;
        }).join('')}
      </div>
      ${specialQuiz.picked ? `
        <div class="note-callout" role="status" style="margin-top:12px">
          ${specialQuiz.picked === specialQuiz.target.fa ? '<strong>Correct.</strong> ' : '<strong>Answer:</strong> '}
          ${richText(`${specialQuiz.target.fa} (${specialQuiz.target.tr} — ${specialQuiz.target.en}) · ${specialQuiz.target.char}`)}
        </div>
      ` : ''}
    </section>
  ` : '';

  return `
    ${quizHtml}
    <div class="ref-card-grid">
      ${list.map((s) => `
        <article class="panel" style="margin:0">
          <div style="display:flex;align-items:center;gap:12px;margin-bottom:8px">
            <div class="inspector-glyph sm" lang="fa" dir="rtl">${esc(s.char)}</div>
            <div style="flex:1;min-width:0">
              <h3 style="font-size:17px">${esc(s.name)}</h3>
              <div class="tr"><code>${esc(s.ipa)}</code></div>
            </div>
            <button type="button" class="audio-btn" data-act="say-text" data-fa="${esc(s.char)}" aria-label="Listen to ${esc(s.name)}">${ICONS.volume}</button>
          </div>
          <p class="tr" style="font-size:13px;margin-bottom:10px">${richText(s.tip)} ${richText(s.contrast)}.</p>
          <div class="vowel-examples">
            ${s.pairs.map((p) => `
              <div class="vowel-ex-row">
                ${faSpan(p.fa, 'vowel-ex-fa')}
                <span class="tr" style="flex:1;min-width:0"><strong>${esc(p.tr)}</strong> · ${esc(p.en)}</span>
                <button type="button" class="audio-btn sm-btn" data-act="say-text" data-fa="${esc(p.fa)}" aria-label="Listen to ${esc(p.tr)}">${ICONS.volume}</button>
              </div>
            `).join('')}
          </div>
        </article>
      `).join('')}
    </div>
  `;
}

function renderConnectorChart() {
  const letters = DB.alphabet || [];
  const both = letters.filter((l) => l.connectsLeft);
  const rightOnly = letters.filter((l) => !l.connectsLeft);
  return `
    <details class="panel panel-details" style="margin-top:16px">
      <summary class="details-summary">Letter joining chart (both sides vs. previous only)</summary>
      <div class="conn-chart">
        <div class="conn-group">
          <div class="conn-head">
            <span class="tag ok">Join on both sides (${both.length})</span>
            <span class="tr" style="font-size:12.5px">Connect to the letter before and after.</span>
          </div>
          <div class="conn-grid" dir="rtl">
            ${both.map((l) => `<span class="conn-tile" title="${esc(l.name)}"><span class="fa" lang="fa">${esc(l.char)}</span></span>`).join('')}
          </div>
        </div>
        <div class="conn-group">
          <div class="conn-head">
            <span class="tag spoken">Previous letter only (${rightOnly.length})</span>
            <span class="tr" style="font-size:12.5px">7 non-connectors plus ${richText('آ')} (variant of ${richText('ا')}). Never join to the next letter.</span>
          </div>
          <div class="conn-grid" dir="rtl">
            ${rightOnly.map((l) => `<span class="conn-tile non-conn" title="${esc(l.name)}"><span class="fa" lang="fa">${esc(l.char)}</span></span>`).join('')}
          </div>
        </div>
      </div>
    </details>
  `;
}

function renderJoinExercise() {
  const list = DB.ref?.letterJoining || [];
  if (!list.length) return '';
  if (!joinQueue.length) startJoinSet(joinSetIdx);

  const totalSets = Math.ceil(list.length / JOIN_SET_SIZE);
  const setStart = joinSetIdx * JOIN_SET_SIZE + 1;
  const setEnd = Math.min(list.length, (joinSetIdx + 1) * JOIN_SET_SIZE);
  const difficulty = (len) => (len <= 2 ? 'Easy · 2 letters' : len === 3 ? 'Medium · 3 letters' : `${len} letters`);

  if (joinDone) {
    const missed = joinWrongSet.size;
    const baseCount = setEnd - setStart + 1;
    const acc = Math.max(0, Math.round(((baseCount - missed) / Math.max(1, baseCount)) * 100));
    return `
      <section class="panel" style="text-align:center">
        <div class="tag ok" style="margin-bottom:8px">Set ${joinSetIdx + 1} of ${totalSets} complete</div>
        <h3>Nice work!</h3>
        <p class="panel-desc">Words ${setStart}–${setEnd} of ${list.length} · ${acc}% first-try accuracy${missed ? ` · ${missed} repeated` : ''}</p>
        <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin-top:14px">
          <button type="button" class="btn outline" data-act="join-set" data-set="${joinSetIdx}">${ICONS.rotate} Replay set</button>
          <button type="button" class="btn" data-act="join-set" data-set="${(joinSetIdx + 1) % totalSets}">Next set ${ICONS.arrowRight}</button>
        </div>
      </section>
      ${renderConnectorChart()}
    `;
  }

  const item = list[joinQueue[joinPos]];
  const isRight = joinPicked === item.word;
  const pct = Math.round((joinPos / Math.max(1, joinQueue.length)) * 100);
  const isRetry = joinPos >= (setEnd - setStart + 1);

  return `
    <section class="panel">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:10px">
        <div>
          <h3>Join the Letters</h3>
          <p class="panel-desc" style="margin-bottom:0">Set ${joinSetIdx + 1}/${totalSets} · ${esc(difficulty(item.parts.length))}${isRetry ? ' · Retry' : ''}</p>
        </div>
        <span class="tag accent">${joinPos + 1}/${joinQueue.length}</span>
      </div>
      <div class="progress-track" style="margin-bottom:14px"><div class="progress-fill" style="width:${pct}%"></div></div>

      <div class="join-stage" dir="rtl" aria-label="Isolated letters to connect">
        ${item.parts.map((ch, idx) => `
          <span class="join-letter fa" lang="fa">${esc(ch)}</span>
          ${idx < item.parts.length - 1 ? '<span class="join-plus" dir="ltr">+</span>' : ''}
        `).join('')}
        <span class="join-eq" dir="ltr">= ?</span>
      </div>

      <div class="opts" style="margin-top:16px">
        ${joinOpts.map((w) => {
          const cls = joinPicked ? (w === item.word ? 'good' : w === joinPicked ? 'bad' : '') : '';
          return `
            <button type="button" class="opt ${cls}" style="justify-content:center;font-size:24px" data-act="join-pick" data-word="${esc(w)}" ${joinPicked ? 'disabled' : ''}>
              ${faSpan(w, '')}
            </button>
          `;
        }).join('')}
      </div>

      ${joinPicked ? `
        <div class="example-bar" role="status" style="margin-top:16px">
          <div style="min-width:0">
            <div style="font-weight:700;color:${isRight ? 'var(--ok)' : 'var(--bad)'};margin-bottom:2px">
              ${isRight ? 'Correct' : 'Missed — we will repeat this word shortly:'}
            </div>
            <div style="display:flex;align-items:baseline;gap:10px;flex-wrap:wrap">
              ${faSpan(item.word, '')}
              <span class="tr"><strong>${esc(item.tr)}</strong> · ${esc(item.en)}</span>
            </div>
            <div class="tr" style="font-size:12.5px;margin-top:4px">${richText(item.tip)}</div>
          </div>
          <button type="button" class="audio-btn" data-act="say-text" data-fa="${esc(item.word)}" aria-label="Listen">${ICONS.volume}</button>
        </div>
      ` : ''}

      <div style="display:flex;justify-content:space-between;align-items:center;margin-top:16px;gap:10px">
        <button type="button" class="btn outline" data-act="join-prev">${ICONS.arrowLeft} Previous</button>
        <button type="button" class="btn" data-act="join-next">${joinPos + 1 >= joinQueue.length ? 'Finish set' : 'Next'} ${ICONS.arrowRight}</button>
      </div>

      <div class="join-set-strip" aria-label="Choose word set">
        ${Array.from({ length: totalSets }, (_, s) => `
          <button type="button" class="chip sm-chip ${s === joinSetIdx ? 'active' : ''}" data-act="join-set" data-set="${s}">${s + 1}</button>
        `).join('')}
      </div>
    </section>
    ${renderConnectorChart()}
  `;
}

export function renderScript() {
  let content = '';
  if (scriptMode === 'vowels') content = renderVowels();
  else if (scriptMode === 'special') content = renderSpecialLetters();
  else if (scriptMode === 'join') content = renderJoinExercise();
  else content = renderAlphabet();

  return `
    <div class="stage-inner enter">
      <div class="page-head">
        <h1 class="page-title">Script Lab</h1>
      </div>
      ${renderTabs()}
      ${content}
    </div>
  `;
}
