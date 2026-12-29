/**
 * Practice Studio — calm spaced-repetition flashcards with computed next-interval
 * previews, keyboard-accessible cards, and focused drills.
 */

import { DB } from '../services/curriculum.js';
import {
  state, dueItemIds, masteryLevel, reviewItem, recordActivity, previewIntervals
} from '../state.js';
import { ICONS, esc, faSpan, richText, registerTag, shuffle, toast } from '../ui/helpers.js';
import { playFlip, playToneOk, playToneBad, playComplete, haptic } from '../ui/feedback.js';
import { speak } from '../services/audio.js';

let deck = null; // { items, idx, flipped, mode, cardStartedAt }

export function isDeckOpen() {
  return Boolean(deck);
}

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
      toast('Save words in the Lexicon to practice them here.');
      return false;
    }
  } else if (mode === 'weak') {
    pool = Object.keys(state.weak)
      .filter((id) => state.weak[id] > 0 && DB.itemMap[id])
      .sort((a, b) => state.weak[b] - state.weak[a])
      .map((id) => DB.itemMap[id]);
    if (!pool.length) {
      toast('No missed items yet — steady going!');
      return false;
    }
  } else {
    pool = DB.items.filter((x) => !x.lt && x.l <= 1);
  }

  const items = mode === 'due' ? pool.slice(0, 15) : shuffle(pool).slice(0, 15);
  deck = {
    mode,
    items,
    idx: 0,
    flipped: false,
    cardStartedAt: Date.now()
  };
  return true;
}

export function flipDeckCard() {
  if (!deck) return;
  deck.flipped = !deck.flipped;
  playFlip();
}

export function rateDeckCard(quality) {
  if (!deck) return;
  const item = deck.items[deck.idx];
  if (!item) return;
  const responseTimeMs = Math.max(0, Date.now() - (deck.cardStartedAt || Date.now()));
  reviewItem(item.id, quality, { exerciseType: `flashcard-${deck.mode}`, responseTimeMs });
  recordActivity(1, quality >= 3 ? 3 : 1);
  if (quality >= 3) {
    playToneOk(state.set.snd);
    haptic('ok');
  } else {
    playToneBad(state.set.snd);
    haptic('bad');
  }

  deck.idx += 1;
  deck.flipped = false;
  deck.cardStartedAt = Date.now();
  if (deck.idx >= deck.items.length) {
    playComplete();
    haptic('complete');
    toast('Deck complete — review schedule updated.');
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
    const intervals = previewIntervals(it.id, state.srs[it.id]);

    return `
      <div class="stage-inner enter">
        <div class="deck-wrap">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:12px">
            <button type="button" class="btn ghost sm" data-act="deck-close">${ICONS.arrowLeft} Studio</button>
            <span class="tr">${deck.idx + 1} / ${deck.items.length}</span>
            <span class="tag cefr" style="--c:${lv.accent}">${esc(lv.code)}</span>
          </div>

          <div class="progress-track" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}" aria-label="Deck progress"><div class="progress-fill" style="width:${pct}%"></div></div>

          <div class="flashcard-scene" data-act="deck-flip" role="button" tabindex="0" aria-pressed="${deck.flipped}" aria-label="${deck.flipped ? 'Show Persian front side' : 'Reveal English meaning'}">
            <div class="flashcard ${deck.flipped ? 'flipped' : ''}">
              <div class="flash-face flash-front" aria-hidden="${deck.flipped}">
                <div style="display:flex;gap:6px;align-items:center">
                  ${registerTag(it.register)}
                  <span class="tag">${esc(m)}</span>
                </div>
                ${faSpan(it.fa, 'flash-fa')}
                ${state.set.tr ? `<div class="tr" style="font-size:16px">${esc(it.tr)}</div>` : ''}
                <span class="tr" style="font-size:12.5px;margin-top:8px">Tap or press Space/Enter to reveal</span>
              </div>
              <div class="flash-face flash-back" aria-hidden="${!deck.flipped}">
                <div class="tag accent">${richText(DB.units[it.u].title)}</div>
                <div style="font-family:var(--font-display);font-size:26px;font-weight:600">${esc(it.en)}</div>
                ${faSpan(it.fa, '')}
                <div class="tr" style="font-size:15px">${esc(it.tr)}</div>
                ${state.set.cognates && DB.ref?.cognates?.[it.fa] ? `<span class="tag spoken">${esc(DB.ref.cognates[it.fa])}</span>` : ''}
                ${it.note ? `<div class="note-callout" style="text-align:left;width:100%;margin-top:6px">${richText(it.note)}</div>` : ''}
              </div>
            </div>
          </div>

          <div class="flash-controls">
            <button type="button" class="audio-btn" data-act="say-text" data-fa="${esc(it.fa)}" aria-label="Listen">${ICONS.volume}</button>
            <button type="button" class="audio-btn slow" data-act="say-text" data-fa="${esc(it.fa)}" data-slow="1" aria-label="Listen slowly">${ICONS.turtle} 0.7×</button>
            <button type="button" class="btn outline sm" data-act="deck-flip">${ICONS.rotate} Flip</button>
          </div>

          ${deck.flipped ? `
            <div class="srs-row">
              <button type="button" class="srs-btn again" data-act="deck-rate" data-q="1">Again<small>${esc(intervals.again)}</small></button>
              <button type="button" class="srs-btn good" data-act="deck-rate" data-q="3">Good<small>${esc(intervals.good)}</small></button>
              <button type="button" class="srs-btn easy" data-act="deck-rate" data-q="5">Easy<small>${esc(intervals.easy)}</small></button>
            </div>
          ` : `
            <button type="button" class="btn block lg" data-act="deck-flip">Reveal meaning</button>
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
        <h1 class="page-title">Studio</h1>
      </div>

      <section class="studio-primary">
        <div>
          <div class="hero-eyebrow">Spaced Review</div>
          <h2 style="font-family:var(--font-display);font-size:24px;margin-bottom:4px">
            ${dueCount ? `${dueCount} ${dueCount === 1 ? 'card' : 'cards'} due` : 'Ready for a quick review'}
          </h2>
          <p class="tr" style="font-size:13.5px">Flashcards prioritized by due date and missed history.</p>
        </div>
        <button type="button" class="btn lg" data-act="deck-start" data-mode="due">
          ${dueCount ? 'Review now' : 'Start deck'} ${ICONS.arrowRight}
        </button>
      </section>

      <div class="studio-list">
        <button type="button" class="studio-row" data-act="start-practice" data-mode="listen">
          <span class="studio-row-icon" style="--tint:var(--accent-lapis-soft);--fg:var(--accent-lapis)">${ICONS.headphones}</span>
          <span class="studio-row-body">
            <strong>Listening Lab</strong>
            <small>Audio-first drills with slow &amp; repeat replay</small>
          </span>
          <span class="unit-row-chev" aria-hidden="true">${ICONS.arrowRight}</span>
        </button>

        <button type="button" class="studio-row" data-act="start-practice" data-mode="mix">
          <span class="studio-row-icon" style="--tint:var(--accent-saffron-soft);--fg:var(--accent-saffron)">${ICONS.sparkles}</span>
          <span class="studio-row-body">
            <strong>Mixed Session</strong>
            <small>Choice, sentences, typing &amp; matching</small>
          </span>
          <span class="unit-row-chev" aria-hidden="true">${ICONS.arrowRight}</span>
        </button>

        <button type="button" class="studio-row" data-act="deck-start" data-mode="weak">
          <span class="studio-row-icon" style="--tint:var(--bad-soft);--fg:var(--bad)">${ICONS.rotate}</span>
          <span class="studio-row-body">
            <strong>Missed Items${weakCount ? ` (${weakCount})` : ''}</strong>
            <small>Revisit tricky words until they click</small>
          </span>
          <span class="unit-row-chev" aria-hidden="true">${ICONS.arrowRight}</span>
        </button>

        <button type="button" class="studio-row" data-act="deck-start" data-mode="stars">
          <span class="studio-row-icon" style="--tint:var(--accent-saffron-soft);--fg:var(--accent-saffron)">${ICONS.starFill}</span>
          <span class="studio-row-body">
            <strong>Saved Words${starCount ? ` (${starCount})` : ''}</strong>
            <small>Drill bookmarks from the Lexicon</small>
          </span>
          <span class="unit-row-chev" aria-hidden="true">${ICONS.arrowRight}</span>
        </button>
      </div>
    </div>
  `;
}
