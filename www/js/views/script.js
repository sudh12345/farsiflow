/**
 * Script Lab — interactive Persian alphabet studio with four sub-views:
 *   1. Alphabet (33 letters, contextual forms, connector rules, disambiguated ح/ه)
 *   2. Vowels & Signs (short, long, diphthongs, tanvīn, tashdīd, hamza, sokūn)
 *   3. Special Letters (ث، خ، ژ، ع، غ، ق minimal-pair contrasts & audio quiz)
 *   4. Join the Letters (interactive letter-connection builder)
 */

import { DB } from '../data.js';
import { ICONS, esc, faSpan, richText, shuffle } from '../ui.js';

let activeChar = 'آ';
let scriptMode = 'alphabet'; // alphabet | vowels | special | join
let joinIdx = 0;
let joinPicked = null;
let joinOpts = [];
let specialQuiz = null; // { target, opts, picked }

export function setActiveChar(ch) {
  activeChar = ch;
}

export function setScriptMode(mode) {
  scriptMode = mode;
  if (mode === 'join' && !joinOpts.length) {
    setupJoinRound(joinIdx);
  }
  if (mode === 'special' && !specialQuiz) {
    setupSpecialQuiz();
  }
}

function setupJoinRound(idx) {
  const list = DB.ref?.letterJoining || [];
  if (!list.length) return;
  joinIdx = ((idx % list.length) + list.length) % list.length;
  joinPicked = null;
  const item = list[joinIdx];
  joinOpts = shuffle([item.word, ...item.distractors]);
}

export function pickJoinAnswer(word) {
  if (joinPicked !== null) return;
  joinPicked = word;
}

export function nextJoinRound(step = 1) {
  setupJoinRound(joinIdx + step);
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

function renderTabs() {
  const tabs = [
    ['alphabet', 'Alphabet (33)'],
    ['vowels', 'Vowels & Signs'],
    ['special', 'Special Letters'],
    ['join', 'Join the Letters']
  ];
  return `
    <div class="chip-row" role="tablist" aria-label="Script Lab sections">
      ${tabs.map(([id, label]) => `
        <button class="chip ${scriptMode === id ? 'active' : ''}" role="tab" aria-selected="${scriptMode === id}" data-act="script-mode" data-mode="${id}">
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
    if (l.char === 'آ') return 'aa (madd)';
    return l.tr.split(' ')[0];
  };

  return `
    <div class="note-callout" style="margin-bottom:16px">
      ${richText('Warm amber tiles show the 7 non-connecting base letters (ا، د، ذ، ر، ز، ژ، و) that never join on their left — plus آ, the madd variant of ا (8 amber tiles total). Note also ح (he-ye jīmī) vs. ه (he-ye do-cheshm).')}
    </div>
    <div class="script-layout">
      <div class="panel" style="margin:0">
        ${groups.map((g) => `
          <div class="script-group-title">${esc(g.name)}</div>
          <div class="letter-grid">
            ${g.items.map((l) => `
              <button class="letter-tile ${l.char === current.char ? 'active' : ''} ${!l.connectsLeft ? 'non-conn' : ''}"
                      data-act="pick-char" data-ch="${esc(l.char)}"
                      aria-label="${esc(l.name)}">
                <span class="fa" lang="fa" dir="rtl">${esc(l.char)}</span>
                <small>${esc(tileLabel(l))}</small>
              </button>
            `).join('')}
          </div>
        `).join('')}
      </div>

      <aside class="letter-inspector" aria-label="Selected letter details">
        <div class="inspector-hero">
          <div class="inspector-glyph" lang="fa" dir="rtl">${esc(current.char)}</div>
          <div style="flex:1">
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:4px">
              <span class="tag ${current.connectsLeft ? 'ok' : 'spoken'}">
                ${current.connectsLeft ? 'Connects both sides' : 'Right-only (non-connector)'}
              </span>
            </div>
            <h2 style="font-family:var(--font-display);font-size:24px">${esc(current.en)}</h2>
            <div class="tr">${richText(current.name)} · ${esc(current.tr)} · <code>${esc(current.ipa)}</code></div>
          </div>
          <div style="display:flex;flex-direction:column;gap:6px">
            <button class="audio-btn" data-act="say-text" data-fa="${esc(current.char)}" aria-label="Listen to letter">${ICONS.volume}</button>
            <button class="audio-btn slow" data-act="say-text" data-fa="${esc(current.char)}" data-slow="1" title="Slow playback">${ICONS.turtle}</button>
          </div>
        </div>

        <div class="forms-grid" aria-label="Contextual letter forms">
          <div class="form-box"><span class="fa" lang="fa" dir="rtl">${esc(current.forms.iso)}</span><span>Isolated</span></div>
          <div class="form-box"><span class="fa" lang="fa" dir="rtl">${esc(current.forms.ini)}</span><span>Initial</span></div>
          <div class="form-box"><span class="fa" lang="fa" dir="rtl">${esc(current.forms.med)}</span><span>Medial</span></div>
          <div class="form-box"><span class="fa" lang="fa" dir="rtl">${esc(current.forms.fin)}</span><span>Final</span></div>
        </div>

        <div class="note-callout">${richText(current.tip)}</div>

        <div class="example-bar">
          <div>
            <div style="font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:0.06em;color:var(--ink-muted)">Example Word</div>
            <div style="display:flex;align-items:baseline;gap:10px;margin-top:2px;flex-wrap:wrap">
              ${faSpan(current.example.fa, '')}
              <span class="tr"><strong>${esc(current.example.tr)}</strong> · ${esc(current.example.en)}</span>
            </div>
          </div>
          <div style="display:flex;gap:6px">
            <button class="audio-btn" data-act="say-text" data-fa="${esc(current.example.fa)}" aria-label="Listen to example">${ICONS.volume}</button>
            <button class="audio-btn slow" data-act="say-text" data-fa="${esc(current.example.fa)}" data-slow="1" title="Slow playback">0.7×</button>
          </div>
        </div>
      </aside>
    </div>
  `;
}

function renderVowelGroup(title, subtitle, items) {
  if (!items?.length) return '';
  return `
    <section class="panel" style="margin-bottom:16px">
      <h3>${esc(title)}</h3>
      <p class="panel-desc">${esc(subtitle)}</p>
      <div class="ref-card-grid">
        ${items.map((v) => `
          <article class="ref-subcard">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:6px">
              <div>
                <div style="font-weight:800;font-size:15px">${esc(v.name)}</div>
                <div class="tr" style="font-size:12px">${richText(v.faName)} · ${esc(v.sound)}</div>
              </div>
              <div class="vowel-glyph fa" lang="fa" dir="rtl">${esc(v.mark)}</div>
            </div>
            <p class="tr" style="font-size:12.5px;margin-bottom:10px">${richText(v.note)}</p>
            <div class="vowel-examples">
              ${v.examples.map((ex) => `
                <div class="vowel-ex-row">
                  <span class="tag">${esc(ex.pos)}</span>
                  ${faSpan(ex.fa, 'vowel-ex-fa')}
                  <span class="tr" style="flex:1;min-width:0"><strong>${esc(ex.tr)}</strong> · ${esc(ex.en)}</span>
                  <button class="audio-btn" style="width:32px;height:32px" data-act="say-text" data-fa="${esc(ex.plain || ex.fa)}" aria-label="Listen to ${esc(ex.tr)}">${ICONS.volume}</button>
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
    ${renderVowelGroup('Special Signs (tanvīn, tashdīd, hamza, sokūn)', 'Essential reading marks appearing in common adverbs, doubled consonants, and ezāfe.', vw.signs)}
  `;
}

function renderSpecialLetters() {
  const list = DB.ref?.specialLetters || [];
  if (!specialQuiz) setupSpecialQuiz();

  const quizHtml = specialQuiz ? `
    <section class="panel" style="margin-bottom:16px">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:10px">
        <div>
          <h3>Minimal-Pair Ear Check</h3>
          <p class="panel-desc" style="margin-bottom:0">Listen closely and pick the exact word you hear.</p>
        </div>
        <div style="display:flex;gap:8px;align-items:center">
          <button class="audio-btn" data-act="say-text" data-fa="${esc(specialQuiz.target.fa)}" aria-label="Play word">${ICONS.volume}</button>
          <button class="audio-btn slow" data-act="say-text" data-fa="${esc(specialQuiz.target.fa)}" data-slow="1">0.7×</button>
          <button class="btn soft sm" data-act="special-next">${ICONS.rotate} New sound</button>
        </div>
      </div>
      <div class="opts" style="margin-top:10px">
        ${specialQuiz.opts.map((opt) => {
          const isPicked = specialQuiz.picked === opt.fa;
          const isTarget = opt.fa === specialQuiz.target.fa;
          const cls = specialQuiz.picked
            ? (isTarget ? 'good' : isPicked ? 'bad' : '')
            : '';
          return `
            <button class="opt ${cls}" data-act="special-pick" data-fa="${esc(opt.fa)}" ${specialQuiz.picked ? 'disabled' : ''}>
              ${faSpan(opt.fa)}
              <span class="tr" style="font-size:12px">${specialQuiz.picked ? `${esc(opt.tr)} · ${esc(opt.en)}` : 'Tap to choose'}</span>
            </button>
          `;
        }).join('')}
      </div>
      ${specialQuiz.picked ? `
        <div class="note-callout" style="margin-top:12px">
          ${specialQuiz.picked === specialQuiz.target.fa ? '<strong>Spot on!</strong> ' : '<strong>Close!</strong> '}
          ${richText(`${specialQuiz.target.fa} (${specialQuiz.target.tr} — ${specialQuiz.target.en}) highlights the letter ${specialQuiz.target.char} (${specialQuiz.target.charName}).`)}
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
            <div class="inspector-glyph" style="width:54px;height:54px;font-size:30px" lang="fa" dir="rtl">${esc(s.char)}</div>
            <div style="flex:1">
              <h3 style="font-size:18px">${esc(s.name)}</h3>
              <div class="tr"><code>${esc(s.ipa)}</code> · ${richText(s.contrast)}</div>
            </div>
            <button class="audio-btn" data-act="say-text" data-fa="${esc(s.char)}" aria-label="Listen">${ICONS.volume}</button>
          </div>
          <p class="tr" style="font-size:13px;margin-bottom:10px">${richText(s.tip)}</p>
          <div class="vowel-examples">
            ${s.pairs.map((p) => `
              <div class="vowel-ex-row">
                ${faSpan(p.fa, 'vowel-ex-fa')}
                <span class="tr" style="flex:1"><strong>${esc(p.tr)}</strong> · ${esc(p.en)}</span>
                <button class="audio-btn" style="width:32px;height:32px" data-act="say-text" data-fa="${esc(p.fa)}" aria-label="Listen">${ICONS.volume}</button>
                <button class="audio-btn slow" style="height:32px;padding:0 8px;font-size:11px" data-act="say-text" data-fa="${esc(p.fa)}" data-slow="1">0.7×</button>
              </div>
            `).join('')}
          </div>
        </article>
      `).join('')}
    </div>
  `;
}

function renderJoinExercise() {
  const list = DB.ref?.letterJoining || [];
  if (!list.length) return '';
  if (!joinOpts.length) setupJoinRound(joinIdx);
  const item = list[joinIdx];
  const isRight = joinPicked === item.word;

  return `
    <section class="panel">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:14px">
        <div>
          <h3>Join the Letters</h3>
          <p class="panel-desc" style="margin-bottom:0">Read the isolated letters from <strong>right to left</strong> and choose the correctly joined word.</p>
        </div>
        <span class="tag accent">${joinIdx + 1} / ${list.length}</span>
      </div>

      <div class="join-stage" dir="rtl" aria-label="Isolated letters to connect">
        ${item.parts.map((ch, idx) => `
          <span class="join-letter fa" lang="fa">${esc(ch)}</span>
          ${idx < item.parts.length - 1 ? '<span class="join-plus" dir="ltr">+</span>' : ''}
        `).join('')}
        <span class="join-eq" dir="ltr">= ?</span>
      </div>

      <div class="opts" style="margin-top:16px">
        ${joinOpts.map((w) => {
          const cls = joinPicked
            ? (w === item.word ? 'good' : w === joinPicked ? 'bad' : '')
            : '';
          return `
            <button class="opt ${cls}" style="justify-content:center;font-size:24px" data-act="join-pick" data-word="${esc(w)}" ${joinPicked ? 'disabled' : ''}>
              ${faSpan(w, '')}
            </button>
          `;
        }).join('')}
      </div>

      ${joinPicked ? `
        <div class="example-bar" style="margin-top:16px">
          <div>
            <div style="font-weight:800;color:${isRight ? 'var(--ok)' : 'var(--bad)'};margin-bottom:2px">
              ${isRight ? 'Correct!' : 'Not quite — look at the connector gaps:'}
            </div>
            <div style="display:flex;align-items:baseline;gap:10px;flex-wrap:wrap">
              ${faSpan(item.word, '')}
              <span class="tr"><strong>${esc(item.tr)}</strong> · ${esc(item.en)}</span>
            </div>
            <div class="tr" style="font-size:12.5px;margin-top:4px">${richText(item.tip)}</div>
          </div>
          <div style="display:flex;gap:6px">
            <button class="audio-btn" data-act="say-text" data-fa="${esc(item.word)}" aria-label="Listen">${ICONS.volume}</button>
            <button class="audio-btn slow" data-act="say-text" data-fa="${esc(item.word)}" data-slow="1">0.7×</button>
          </div>
        </div>
      ` : ''}

      <div style="display:flex;justify-content:space-between;align-items:center;margin-top:16px;gap:10px">
        <button class="btn outline sm" data-act="join-prev">${ICONS.arrowLeft} Previous</button>
        <button class="btn sm" data-act="join-next">Next word ${ICONS.arrowRight}</button>
      </div>
    </section>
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
        <div>
          <h1 class="page-title">Persian Script Lab</h1>
          <p class="page-sub">Master all 33 letters, vowel marks, challenging sounds, and right-to-left word joining.</p>
        </div>
        <span class="tag spoken">${richText('Right-to-Left · 32 + آ')}</span>
      </div>
      ${renderTabs()}
      ${content}
    </div>
  `;
}
