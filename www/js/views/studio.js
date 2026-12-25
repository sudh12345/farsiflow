/**
 * Practice Studio — Spaced Repetition 3D Flashcards, Listening Lab,
 * Weak Words Review, and Starred Bookmarks deck.
 */

import { DB } from '../data.js';
import { state, dueItemIds, masteryLevel, reviewItem, recordActivity } from '../state.js';
import { ICONS, esc, faSpan, richText, registerTag, shuffle, toast, playToneOk, playToneBad } from '../ui.js';
import { speak } from '../audio.js';

let deck = null; // { items, idx, flipped, mode }

export function closeDeck() {
  deck = null;
}

export function startDeck(mode = 'due') {
  const learnedItems = Object.keys(state.learned).map((id) => DB.itemMap[id]).filter(Boolean);
  let pool = [];

  if (mode === 'due') {
    const dueIds = dueItemIds(Object.keys(state.learned));
    pool = dueIds.map((id) => DB.itemMap[id]).filter(Boolean);
    if (pool.length < 3) pool = learnedItems.length ? learnedItems : DB.items.filter((x) => !x.lt).slice(0, 16);
  } else if (mode === 'stars') {
    pool = Object.keys(state.stars).map((id) => DB.itemMap[id]).filter(Boolean);
    if (!pool.length) {
      toast('Star words in the Lexicon to build a custom deck');
      return false;
    }
  } else if (mode === 'weak') {
    pool = Object.keys(state.weak)
      .filter((id) => state.weak[id] > 0 && DB.itemMap[id])
      .sort((a, b) => state.weak[b] - state.weak[a])
      .map((id) => DB.itemMap[id]);
    if (!pool.length) {
      toast('No difficult items yet — nice steady progress!');
      return false;
    }
  } else {
    pool = DB.items.filter((x) => !x.lt && x.l <= 1);
  }

  deck = {
    mode,
    items: shuffle(pool).slice(0, 15),
    idx: 0,
    flipped: false
  };
  return true;
}

export function flipDeckCard() {
  if (!deck) return;
  deck.flipped = !deck.flipped;
}

export function rateDeckCard(quality) {
  if (!deck) return;
  const item = deck.items[deck.idx];
  if (!item) return;
  reviewItem(item.id, quality);
  recordActivity(1, quality >= 3 ? 3 : 1);
  if (quality >= 3) playToneOk(state.set.snd);
  else playToneBad(state.set.snd);

  deck.idx += 1;
  deck.flipped = false;
  if (deck.idx >= deck.items.length) {
    toast('Deck complete — review schedule updated');
    deck = null;
  }
}

export function autoPlayDeckFront() {
  if (!deck || !state.set.autoPlay) return;
  const it = deck.items[deck.idx];
  if (it && !deck.flipped) {
    setTimeout(() => {
      if (deck && deck.items[deck.idx] === it) speak(it.fa);
    }, 180);
  }
}

export function renderStudio() {
  if (deck) {
    const it = deck.items[deck.idx];
    const pct = Math.round((deck.idx / deck.items.length) * 100);
    const lv = DB.levels[it.l];
    const m = masteryLevel(it.id);

    return `
      <div class="stage-inner enter">
        <div class="deck-wrap">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:12px">
            <button class="btn ghost sm" data-act="deck-close">${ICONS.arrowLeft} Studio</button>
            <span class="tr">Card ${deck.idx + 1} of ${deck.items.length}</span>
            <span class="tag cefr" style="--c:${lv.accent}">${esc(lv.code)}</span>
          </div>

          <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>

          <div class="flashcard-scene" data-act="deck-flip" role="button" tabindex="0" aria-label="Flip flashcard">
            <div class="flashcard ${deck.flipped ? 'flipped' : ''}">
              <div class="flash-face flash-front">
                <div style="display:flex;gap:6px;align-items:center">
                  ${registerTag(it.register)}
                  <span class="tag">${m}</span>
                </div>
                ${faSpan(it.fa, 'flash-fa')}
                ${state.set.tr ? `<div class="tr" style="font-size:16px">${esc(it.tr)}</div>` : ''}
                <span class="tr" style="font-size:12px;margin-top:8px;opacity:0.7">Tap card or press Space to reveal</span>
              </div>
              <div class="flash-face flash-back">
                <div class="tag accent">${richText(DB.units[it.u].title)}</div>
                <div style="font-family:var(--font-display);font-size:28px;font-weight:600">${esc(it.en)}</div>
                ${faSpan(it.fa, '')}
                <div class="tr" style="font-size:15px">${esc(it.tr)}</div>
                ${state.set.cognates && DB.ref?.cognates?.[it.fa] ? `<span class="tag spoken">${esc(DB.ref.cognates[it.fa])}</span>` : ''}
                ${it.note ? `<div class="note-callout" style="text-align:left;width:100%;margin-top:6px">${richText(it.note)}</div>` : ''}
              </div>
            </div>
          </div>

          <div class="flash-controls">
            <button class="audio-btn" data-act="say-text" data-fa="${esc(it.fa)}" aria-label="Listen">${ICONS.volume}</button>
            <button class="audio-btn slow" data-act="say-text" data-fa="${esc(it.fa)}" data-slow="1">${ICONS.turtle} 0.7× Slow</button>
            <button class="btn outline sm" data-act="deck-flip">${ICONS.rotate} Flip</button>
          </div>

          ${deck.flipped ? `
            <div class="srs-row">
              <button class="srs-btn again" data-act="deck-rate" data-q="1">Again<small>~6 hours</small></button>
              <button class="srs-btn good" data-act="deck-rate" data-q="3">Good<small>1–3 days</small></button>
              <button class="srs-btn easy" data-act="deck-rate" data-q="5">Easy<small>4+ days</small></button>
            </div>
          ` : `
            <button class="btn block lg" data-act="deck-flip">Reveal meaning</button>
          `}
        </div>
      </div>
    `;
  }

  const learnedIds = Object.keys(state.learned);
  const dueCount = dueItemIds(learnedIds).length;
  const weakCount = Object.keys(state.weak).filter((id) => state.weak[id] > 0 && DB.itemMap[id]).length;
  const starCount = Object.keys(state.stars).filter((id) => DB.itemMap[id]).length;

  return `
    <div class="stage-inner enter">
      <div class="page-head">
        <div>
          <h1 class="page-title">Practice Studio</h1>
          <p class="page-sub">Calm active recall without hearts or timers. Review due flashcards with spaced repetition or sharpen your ear with slow playback.</p>
        </div>
        <span class="tag accent">${learnedIds.length} learned · ${dueCount} due</span>
      </div>

      <div class="studio-grid">
        <article class="studio-card" style="--tint:var(--accent-soft);--fg:var(--accent)">
          <div class="studio-icon">${ICONS.layers}</div>
          <h3>Spaced Review Deck</h3>
          <p>3D flip flashcards scheduled by SM-2 intervals so words stay fresh right before you'd forget them.</p>
          <button class="btn" data-act="deck-start" data-mode="due">${dueCount ? `Review ${Math.min(15, dueCount)} cards` : 'Study starter deck'}</button>
        </article>

        <article class="studio-card" style="--tint:var(--accent-lapis-soft);--fg:var(--accent-lapis)">
          <div class="studio-icon">${ICONS.headphones}</div>
          <h3>Listening Lab</h3>
          <p>Audio-first comprehension powered by Gemini &amp; Piper Persian speech, with instant 0.7× slow replay.</p>
          <button class="btn outline" data-act="start-practice" data-mode="listen">Start listening drill</button>
        </article>

        <article class="studio-card" style="--tint:var(--accent-saffron-soft);--fg:var(--accent-saffron)">
          <div class="studio-icon">${ICONS.sparkles}</div>
          <h3>Mixed Session</h3>
          <p>Blend multiple choice, sentence building, English → Persian typing (with built-in Persian keyboard), transliteration, and matching pairs.</p>
          <button class="btn outline" data-act="start-practice" data-mode="mix">Start mixed quiz</button>
        </article>

        <article class="studio-card" style="--tint:var(--bad-soft);--fg:var(--bad)">
          <div class="studio-icon">${ICONS.rotate}</div>
          <h3>Challenging Items ${weakCount ? `(${weakCount})` : ''}</h3>
          <p>Revisit the exact vocabulary and sentences you've missed most often until they click naturally.</p>
          <button class="btn outline" data-act="deck-start" data-mode="weak">Open flashcards</button>
        </article>

        <article class="studio-card" style="--tint:var(--accent-saffron-soft);--fg:var(--accent-saffron)">
          <div class="studio-icon">${ICONS.starFill}</div>
          <h3>Starred Collection ${starCount ? `(${starCount})` : ''}</h3>
          <p>Drill phrases you bookmarked from the Lexicon for travel, poetry, or everyday conversation.</p>
          <button class="btn outline" data-act="deck-start" data-mode="stars">Practice starred</button>
        </article>
      </div>
    </div>
  `;
}
