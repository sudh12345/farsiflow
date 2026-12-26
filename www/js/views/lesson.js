/**
 * Full-screen study session player (lessons & practice drills).
 * Calm mastery flow with SM-2 updates, slow audio replay, and zero heart penalties.
 */

import { DB } from '../data.js';
import { state, saveState, reviewItem, recordActivity } from '../state.js';
import { buildLessonQueue, canType, cloneExercise, isPersianTypingCorrect, isTypingCorrect, makeExercise, makeMatch } from '../exercises.js';
import { speak, stopAudio } from '../audio.js';
import { playTile, playMatch, playComplete, haptic } from '../feedback.js';
import {
  $, ICONS, esc, faSpan, richText, registerTag, shuffle,
  openSheet, closeSheet, celebratePetals, playToneOk, playToneBad
} from '../ui.js';
import { vocabArtSvg, completeArtSvg } from '../art.js';

const FA_KB_ROWS = [
  ['ض', 'ص', 'ث', 'ق', 'ف', 'غ', 'ع', 'ه', 'خ', 'ح', 'ج', 'چ'],
  ['ش', 'س', 'ی', 'ب', 'ل', 'ا', 'آ', 'ت', 'ن', 'م', 'ک', 'گ'],
  ['ظ', 'ط', 'ز', 'ژ', 'ر', 'ذ', 'د', 'پ', 'و']
];

let showFaKb = true;

let session = null; // { lesson, practice, queue, total, done, wrong, startedAt, current, answered, selectedOpt }
let onExitCallback = null;

export function isLessonOpen() {
  return !!session;
}

export function getActiveLesson() {
  return session;
}

export function startLessonSession(lesson, { practice = false, customQueue = null, onExit = null } = {}) {
  onExitCallback = onExit;
  const queue = customQueue || buildLessonQueue(lesson);
  session = {
    lesson,
    practice,
    queue,
    total: queue.length,
    done: 0,
    wrong: 0,
    startedAt: Date.now(),
    current: null,
    answered: false,
    selectedOpt: null
  };

  $('#lesson').classList.remove('hidden');
  renderHead();
  if (!practice && lesson.type !== 'mix') showWarmup();
  else nextExercise();
}

export function startPracticeSession(mode, onExit) {
  const learned = Object.keys(state.learned).map((id) => DB.itemMap[id]).filter(Boolean);
  const pool = learned.length >= 4 ? learned : DB.items.filter((x) => !x.lt && x.l <= 0);
  const picked = shuffle(pool).slice(0, 10);
  const queue = picked.map((it) => makeExercise(it, mode === 'listen' ? 'listen' : null));
  if (mode !== 'listen') {
    const typeable = picked.filter(canType);
    if (typeable.length && !queue.some((q) => q.type === 'typeFa')) {
      queue.splice(Math.min(1, queue.length), 0, { type: 'typeFa', item: typeable[0] });
    }
    const matchable = picked.filter((x) => !x.s).slice(0, 4);
    if (matchable.length >= 3) queue.splice(Math.min(2, queue.length), 0, makeMatch(matchable));
  }
  startLessonSession(
    { id: `practice-${mode}`, title: mode === 'listen' ? 'Listening Lab' : 'Mixed Session', t: 'Practice', items: picked, type: 'mix', l: 0, ui: 0 },
    { practice: true, customQueue: queue, onExit }
  );
}

function renderHead() {
  const pct = session ? Math.round((session.done / Math.max(1, session.total)) * 100) : 0;
  const title = session ? (session.practice ? session.lesson.title : `${DB.units[session.lesson.ui].title} · ${session.lesson.t}`) : '';
  $('#lesson-head').innerHTML = `
    <button class="btn ghost sm" data-act="lesson-quit" aria-label="Exit session">${ICONS.x}</button>
    <div style="flex:1;min-width:0">
      <div class="tr" style="font-size:12px;margin-bottom:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(title)}</div>
      <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
    </div>
    <span class="tag">${session.done}/${session.total}</span>
  `;
}

function setFooter(html, tone = '') {
  const foot = $('#lesson-foot');
  foot.className = `lesson-foot ${tone}`;
  foot.innerHTML = `<div class="lesson-foot-inner">${html}</div>`;
}

function showWarmup() {
  const L = session.lesson;
  const unit = DB.units[L.ui];
  const isLetters = L.items[0]?.lt;
  $('#lesson-body').innerHTML = `
    <div class="enter">
      <div class="tag accent" style="margin-bottom:8px">Preview · ${esc(DB.levels[L.l].code)}</div>
      <h2 class="ex-q">${isLetters ? 'Meet the letters' : L.type === 's' ? 'New sentences to read & hear' : 'New words & expressions'}</h2>
      ${unit.grammarNote && L.type !== 'w' ? `<div class="note-callout" style="margin-bottom:16px">${richText(unit.grammarNote)}</div>` : ''}
      <div class="teach-list">
        ${L.items.map((it) => `
          <div class="teach-row">
            <button class="audio-btn" data-act="say-text" data-fa="${esc(it.fa)}" aria-label="Listen">${ICONS.volume}</button>
            <button class="audio-btn slow" data-act="say-text" data-fa="${esc(it.fa)}" data-slow="1" title="Slow playback">0.7×</button>
            <div class="teach-fa" style="display:flex;align-items:center;gap:10px">
              ${vocabArtSvg(it.fa, 30) || ''}
              <div>
                ${faSpan(it.fa, L.type === 's' ? '' : 'ex-fa-lg')}
                <div class="tr">${esc(it.tr)} ${registerTag(it.register)}</div>
              </div>
            </div>
            <div class="teach-en">${esc(it.en)}${it.note ? `<div class="tr" style="font-size:12px">${richText(it.note)}</div>` : ''}</div>
          </div>
        `).join('')}
      </div>
    </div>
  `;
  setFooter(`<span class="tr">Tap any speaker to listen before practicing.</span><button class="btn lg" data-act="lesson-begin">Begin exercises ${ICONS.arrowRight}</button>`);
}

export function beginExercises() {
  nextExercise();
}

function nextExercise() {
  if (!session.queue.length) {
    finishSession();
    return;
  }
  session.current = session.queue.shift();
  session.answered = false;
  session.selectedOpt = null;
  renderHead();
  renderExercise();
}

function renderExercise() {
  const ex = session.current;
  const it = ex.item;
  const body = $('#lesson-body');
  let html = '';

  setFooter(`<span class="tr">Take your time — no heart limits.</span><button class="btn lg" id="lesson-check" data-act="lesson-check" disabled>Check answer</button>`);

  if (ex.type === 'mc') {
    if (ex.dir === 'fa2en') {
      html += `
        <h2 class="ex-q">${it.lt ? 'Which letter is this?' : it.s ? 'What does this sentence mean?' : 'What does this mean?'}</h2>
        <div class="ex-prompt">
          <button class="audio-btn" data-act="say-text" data-fa="${esc(it.fa)}" aria-label="Listen">${ICONS.volume}</button>
          <button class="audio-btn slow" data-act="say-text" data-fa="${esc(it.fa)}" data-slow="1" title="Slow">0.7×</button>
          <div class="ex-prompt-text" style="text-align:right">
            ${faSpan(it.fa, 'ex-fa-lg')}
            ${state.set.tr && !it.lt ? `<div class="tr">${esc(it.tr)} ${registerTag(it.register)}</div>` : ''}
          </div>
        </div>
      `;
      if (!it.lt && state.set.autoPlay) setTimeout(() => { if (session?.current === ex) speak(it.fa); }, 200);
    } else if (ex.dir === 'en2fa') {
      html += `
        <h2 class="ex-q">${it.lt ? 'Select the matching letter' : 'Choose the Persian equivalent'}</h2>
        <div class="ex-prompt">
          <div class="ex-prompt-text" style="font-family:var(--font-display);font-size:24px;font-weight:600">${esc(it.en)} ${registerTag(it.register)}</div>
        </div>
      `;
    } else {
      html += `
        <h2 class="ex-q">Listen and choose what you hear</h2>
        <div class="ex-audio-stage">
          <div style="display:flex;align-items:center;gap:12px">
            <button class="audio-btn lg" data-act="say-text" data-fa="${esc(it.fa)}" aria-label="Play audio">${ICONS.volumeLg}</button>
            <button class="audio-btn slow" data-act="say-text" data-fa="${esc(it.fa)}" data-slow="1">${ICONS.turtle} 0.7× Slow</button>
          </div>
          <button class="btn ghost sm" data-act="lesson-reveal" data-fa="${esc(it.fa)}" data-tr="${esc(it.tr)}">Show script hint</button>
        </div>
      `;
      if (state.set.autoPlay) setTimeout(() => { if (session?.current === ex) speak(it.fa); }, 200);
    }

    html += `<div class="opts">${ex.opts.map((opt, idx) => {
      const content = ex.dir === 'fa2en'
        ? esc(opt.en)
        : `${faSpan(opt.fa)}${state.set.tr && ex.dir === 'en2fa' && !opt.s && !opt.lt ? `<span class="tr">${esc(opt.tr)}</span>` : ''}`;
      return `<button class="opt" data-act="lesson-opt" data-i="${idx}"><span class="k">${idx + 1}</span>${content}</button>`;
    }).join('')}</div>`;
  } else if (ex.type === 'order') {
    const toFa = ex.dir === 'toFa';
    html += `
      <h2 class="ex-q">${toFa ? 'Assemble the Persian sentence' : 'Translate this sentence'}</h2>
      <div class="ex-prompt">
        ${toFa ? '' : `<button class="audio-btn" data-act="say-text" data-fa="${esc(it.fa)}" aria-label="Listen">${ICONS.volume}</button><button class="audio-btn slow" data-act="say-text" data-fa="${esc(it.fa)}" data-slow="1">0.7×</button>`}
        <div class="ex-prompt-text" style="${toFa ? '' : 'text-align:right'}">
          ${toFa ? `<span style="font-size:19px;font-weight:600">${esc(it.en)}</span>` : `${faSpan(it.fa, 'ex-fa-lg')}${state.set.tr ? `<div class="tr">${esc(it.tr)}</div>` : ''}`}
        </div>
      </div>
      <div class="ans-zone ${toFa ? 'rtl' : ''}" id="ans-zone"></div>
      <div class="bank-zone ${toFa ? 'rtl' : ''}" id="bank-zone"></div>
    `;
  } else if (ex.type === 'match') {
    html += `
      <h2 class="ex-q">Pair each Persian item with its meaning</h2>
      <div class="match-cols">
        <div class="opts" id="match-l"></div>
        <div class="opts" id="match-r"></div>
      </div>
    `;
  } else if (ex.type === 'type') {
    html += `
      <h2 class="ex-q">Type the transliteration</h2>
      <div class="ex-prompt">
        <button class="audio-btn" data-act="say-text" data-fa="${esc(it.fa)}" aria-label="Listen">${ICONS.volume}</button>
        <div class="ex-prompt-text" style="text-align:right">${faSpan(it.fa, 'ex-fa-lg')}</div>
      </div>
      <input class="input" id="lesson-type" style="font-size:18px;padding:14px 16px" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="e.g. salaam">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-top:8px">
        <span class="tr" style="font-size:12.5px">Approximate Latin spelling is accepted.</span>
        <button class="btn ghost sm" data-act="lesson-skip">Skip</button>
      </div>
    `;
    if (state.set.autoPlay) setTimeout(() => { if (session?.current === ex) speak(it.fa); }, 200);
  } else if (ex.type === 'typeFa') {
    html += `
      <h2 class="ex-q">Type the Persian word</h2>
      <div class="ex-prompt">
        <div class="ex-prompt-text">
          <div style="font-family:var(--font-display);font-size:24px;font-weight:600">${esc(it.en)} ${registerTag(it.register)}</div>
          ${state.set.tr ? `<div class="tr" style="margin-top:2px">Hint: ${esc(it.tr)}</div>` : ''}
        </div>
      </div>
      <input class="input fa" id="lesson-type" dir="rtl" lang="fa" style="font-size:24px;padding:12px 16px;text-align:right" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="اینجا بنویسید…">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-top:8px;gap:8px;flex-wrap:wrap">
        <button class="btn ghost sm" data-act="kb-toggle">${showFaKb ? 'Hide' : 'Show'} Persian keyboard</button>
        <button class="btn ghost sm" data-act="lesson-skip">Skip</button>
      </div>
      <div id="fa-kb" class="fa-kb ${showFaKb ? '' : 'hidden'}" dir="rtl" aria-label="On-screen Persian keyboard">
        ${FA_KB_ROWS.map((row) => `
          <div class="fa-kb-row">
            ${row.map((k) => `<button type="button" class="fa-key" data-act="kb-key" data-k="${k}">${k}</button>`).join('')}
          </div>
        `).join('')}
        <div class="fa-kb-row">
          <button type="button" class="fa-key wide" data-act="kb-key" data-k=" ">فاصله (Space)</button>
          <button type="button" class="fa-key wide" data-act="kb-key" data-k="&#8204;">نیم‌فاصله (ZWNJ)</button>
          <button type="button" class="fa-key wide" data-act="kb-back">⌫ Delete</button>
        </div>
      </div>
    `;
  }

  body.innerHTML = `<div class="enter">${html}</div>`;
  body.scrollTop = 0;

  if (ex.type === 'order') paintOrder();
  if (ex.type === 'match') paintMatch();
  if (ex.type === 'type' || ex.type === 'typeFa') {
    const inp = $('#lesson-type');
    inp.addEventListener('input', () => setCheckEnabled(inp.value.trim().length > 0));
    setTimeout(() => inp.focus(), 60);
  }
}

function setCheckEnabled(on) {
  const btn = $('#lesson-check');
  if (btn) btn.disabled = !on;
}

export function selectOption(idx) {
  if (!session || session.answered) return;
  session.selectedOpt = idx;
  document.querySelectorAll('#lesson-body .opt').forEach((el, i) => el.classList.toggle('sel', i === idx));
  setCheckEnabled(true);
}

function paintOrder() {
  const ex = session.current;
  const isFa = ex.dir === 'toFa';
  const cls = `tile${isFa ? ' fa' : ''}`;
  $('#ans-zone').innerHTML = ex.selected.map((bi) => `<button class="${cls}" data-act="lesson-untile" data-i="${bi}">${esc(ex.bank[bi])}</button>`).join('');
  $('#bank-zone').innerHTML = ex.bank.map((w, i) => `<button class="${cls} ${ex.selected.includes(i) ? 'used' : ''}" data-act="lesson-tile" data-i="${i}">${esc(w)}</button>`).join('');
  setCheckEnabled(ex.selected.length > 0);
}

export function pickTile(bi) {
  if (!session || session.answered) return;
  const ex = session.current;
  if (!ex.selected.includes(bi)) {
    ex.selected.push(bi);
    playTile();
    paintOrder();
  }
}

export function removeTile(bi) {
  if (!session || session.answered) return;
  const ex = session.current;
  ex.selected = ex.selected.filter((x) => x !== bi);
  playTile();
  paintOrder();
}

function paintMatch() {
  const ex = session.current;
  $('#match-l').innerHTML = ex.left.map((i) => {
    const it = ex.items[i];
    const isSel = ex.pick?.side === 'l' && ex.pick.i === i;
    return `<button class="opt ${ex.done[i] ? 'good gone' : ''} ${isSel ? 'sel' : ''}" data-act="lesson-ml" data-i="${i}">
      ${faSpan(it.fa)}${state.set.tr && !it.lt ? `<span class="tr" style="margin:0;font-size:12px">${esc(it.tr)}</span>` : ''}
    </button>`;
  }).join('');
  $('#match-r').innerHTML = ex.right.map((i) => {
    const it = ex.items[i];
    const isSel = ex.pick?.side === 'r' && ex.pick.i === i;
    return `<button class="opt ${ex.done[i] ? 'good gone' : ''} ${isSel ? 'sel' : ''}" data-act="lesson-mr" data-i="${i}">${esc(it.en)}</button>`;
  }).join('');
}

export function tapMatch(side, idx) {
  if (!session || session.answered) return;
  const ex = session.current;
  if (ex.done[idx]) return;
  if (!ex.pick || ex.pick.side === side) {
    ex.pick = { side, i: idx };
    playTile();
    paintMatch();
    return;
  }
  const a = ex.pick.i;
  ex.pick = null;
  if (a === idx) {
    ex.done[a] = true;
    reviewItem(ex.items[a].id, 4);
    playMatch();
    haptic('light');
    paintMatch();
    if (Object.keys(ex.done).length === ex.items.length) {
      session.answered = true;
      grade(true, 'All pairs matched cleanly.');
    }
  } else {
    playToneBad(state.set.snd);
    haptic('bad');
    paintMatch();
    document.querySelectorAll('.match-cols .opt').forEach((el) => el.classList.add('shake'));
    setTimeout(() => document.querySelectorAll('.match-cols .opt.shake').forEach((el) => el.classList.remove('shake')), 380);
  }
}

export function checkAnswer() {
  if (!session || session.answered || !session.current) return;
  const ex = session.current;
  const it = ex.item;
  let ok = false;
  let detail = `${it.fa} · ${it.tr} · ${it.en}`;

  if (ex.type === 'mc') {
    if (session.selectedOpt === null) return;
    ok = ex.opts[session.selectedOpt] === it;
    document.querySelectorAll('#lesson-body .opt').forEach((el, i) => {
      el.disabled = true;
      el.classList.remove('sel');
      if (ex.opts[i] === it) el.classList.add('good');
      else if (i === session.selectedOpt) el.classList.add('bad');
    });
  } else if (ex.type === 'order') {
    ok = ex.selected.map((i) => ex.bank[i]).join(' ') === ex.answer.join(' ');
    if (!ok) $('#ans-zone')?.classList.add('shake');
  } else if (ex.type === 'type') {
    const inp = $('#lesson-type');
    ok = isTypingCorrect(inp.value, it.tr);
    inp.disabled = true;
    detail = `${it.tr} · ${it.en}`;
  } else if (ex.type === 'typeFa') {
    const inp = $('#lesson-type');
    ok = isPersianTypingCorrect(inp.value, it.fa);
    inp.disabled = true;
    detail = `${it.fa} · ${it.tr} · ${it.en}`;
    if (ok && state.set.autoPlay) speak(it.fa);
  }

  session.answered = true;
  grade(ok, detail);
}

export function insertFaKey(ch) {
  const inp = $('#lesson-type');
  if (!inp || inp.disabled) return;
  inp.value += ch;
  setCheckEnabled(inp.value.trim().length > 0);
  inp.focus();
}

export function backspaceFaKey() {
  const inp = $('#lesson-type');
  if (!inp || inp.disabled) return;
  inp.value = inp.value.slice(0, -1);
  setCheckEnabled(inp.value.trim().length > 0);
  inp.focus();
}

export function toggleFaKeyboard(btn) {
  showFaKb = !showFaKb;
  const kb = $('#fa-kb');
  if (kb) kb.classList.toggle('hidden', !showFaKb);
  if (btn) btn.textContent = `${showFaKb ? 'Hide' : 'Show'} Persian keyboard`;
}

const PRAISE = ['Khaili khub!', 'Well done!', 'Spot on!', 'Beautifully done!', 'Afarin!'];

function grade(ok, detail) {
  const ex = session.current;
  const it = ex.item;

  if (ok) {
    playToneOk(state.set.snd);
    haptic('ok');
    session.done++;
    if (it) reviewItem(it.id, 4);
    const note = it?.note ? ` — ${it.note}` : '';
    setFooter(
      `<div><div class="fb-title">${PRAISE[Math.floor(Math.random() * PRAISE.length)]}</div><div class="fb-detail">${richText(detail + note)}</div></div>
       <button class="btn lg" data-act="lesson-cont">Continue ${ICONS.arrowRight}</button>`,
      'ok'
    );
  } else {
    playToneBad(state.set.snd);
    haptic('bad');
    session.wrong++;
    if (it) reviewItem(it.id, 1);
    const retry = cloneExercise(ex);
    if (retry) {
      session.queue.push(retry);
      session.total++;
    }
    setFooter(
      `<div><div class="fb-title">Not quite — try again shortly</div><div class="fb-detail">${richText(detail)}</div></div>
       <button class="btn danger lg" data-act="lesson-cont">Continue</button>`,
      'bad'
    );
  }
  renderHead();
}

export function skipTyping() {
  if (!session || session.answered) return;
  const retry = cloneExercise(session.current);
  if (retry) {
    session.queue.push(retry);
    session.total++;
  }
  session.answered = true;
  nextExercise();
}

export function continueLesson() {
  nextExercise();
}

function finishSession() {
  const secs = Math.max(1, Math.round((Date.now() - session.startedAt) / 1000));
  const acc = Math.max(0, Math.round((100 * (session.total - session.wrong)) / Math.max(1, session.total)));
  const xpGain = session.practice ? 8 : 15 + (session.wrong === 0 ? 5 : 0);

  if (!session.practice) {
    state.done[session.lesson.id] = (state.done[session.lesson.id] || 0) + 1;
    session.lesson.items.forEach((it) => { state.learned[it.id] = 1; });
  }
  recordActivity(session.lesson.items.length, xpGain);
  saveState();

  renderHead();
  $('#lesson-body').innerHTML = `
    <div class="summary-wrap enter">
      <div style="margin-bottom:10px">${completeArtSvg(88)}</div>
      <div class="tag ok" style="margin-bottom:12px">Session Complete</div>
      <h2 class="summary-title">${session.practice ? 'Practice Complete' : 'Lesson Complete'}</h2>
      <p class="tr" style="font-size:15px">${richText(session.practice ? session.lesson.title : `${DB.units[session.lesson.ui].title} · ${session.lesson.t}`)}</p>
      <div class="summary-cards">
        <div class="summary-stat"><strong>+${xpGain}</strong><span>Study XP</span></div>
        <div class="summary-stat"><strong>${acc}%</strong><span>Accuracy</span></div>
        <div class="summary-stat"><strong>${secs >= 60 ? `${Math.floor(secs / 60)}m ${secs % 60}s` : `${secs}s`}</strong><span>Time</span></div>
      </div>
    </div>
  `;
  setFooter(`<span class="tr">Your review schedule is up to date.</span><button class="btn lg" data-act="lesson-exit">Finish ${ICONS.arrowRight}</button>`);
  playComplete();
  haptic('complete');
  celebratePetals();
}

export function requestQuitLesson() {
  if (!session) return;
  if ($('#lesson-body .summary-wrap')) {
    closeLesson();
    return;
  }
  openSheet(`
    <h3>Leave this session?</h3>
    <p>Completed cards in this session keep their review schedule, and you can resume anytime.</p>
    <div class="sheet-actions">
      <button class="btn" data-act="close-sheet">Keep studying</button>
      <button class="btn outline" data-act="lesson-exit">Exit session</button>
    </div>
  `);
}

export function closeLesson() {
  stopAudio();
  session = null;
  $('#lesson').classList.add('hidden');
  closeSheet();
  if (typeof onExitCallback === 'function') onExitCallback();
}
