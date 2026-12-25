/**
 * FarsiFlow Application Entrypoint
 * Bootstraps data, audio manifest, theme, navigation, and event delegation.
 */

import { DB, loadData } from './data.js';
import {
  state, saveState, applyTheme, resetState,
  currentStreak, todayCount, masteryLevel, exportBackup, importBackup
} from './state.js';
import { loadAudioManifest, audioSummaryLabel, speak, clearLiveAudioCache } from './audio.js';
import { ICONS, $, esc, toast, openSheet, closeSheet, progressRing } from './ui.js';
import { renderLearn, setSelectedLevel, showUnitNoteSheet, showUnitDialogueSheet, showHistorySheet } from './views/learn.js';
import { renderScript, setActiveChar, setScriptMode, pickJoinAnswer, nextJoinRound, pickSpecialQuiz, resetSpecialQuiz } from './views/script.js';
import { renderStudio, startDeck, closeDeck, flipDeckCard, rateDeckCard, autoPlayDeckFront } from './views/studio.js';
import { renderLexicon, drawLexiconResults, setLexTab, setLexQuery, setLexLevel, setLexRegister } from './views/lexicon.js';
import {
  isLessonOpen, getActiveLesson, startLessonSession, startPracticeSession,
  beginExercises, selectOption, pickTile, removeTile, tapMatch,
  checkAnswer, skipTyping, continueLesson, requestQuitLesson, closeLesson,
  insertFaKey, backspaceFaKey, toggleFaKeyboard
} from './views/lesson.js';
import { renderSettings } from './views/settings.js';

const NAV_ITEMS = [
  { id: 'learn', label: 'Journey', fa: 'مسیر', icon: ICONS.compass },
  { id: 'script', label: 'Script Lab', fa: 'خط', icon: ICONS.pen },
  { id: 'studio', label: 'Studio', fa: 'تمرین', icon: ICONS.layers },
  { id: 'lexicon', label: 'Lexicon', fa: 'واژه', icon: ICONS.book },
  { id: 'settings', label: 'Settings', fa: 'تنظیم', icon: ICONS.sliders }
];

let activeTab = 'learn';

function renderNav() {
  const railNav = $('#rail-nav');
  const bottomNav = $('#bottom-nav');

  if (railNav) {
    railNav.innerHTML = NAV_ITEMS.map((item) => `
      <button class="nav-item ${activeTab === item.id ? 'active' : ''}" data-act="tab" data-tab="${item.id}" aria-current="${activeTab === item.id ? 'page' : 'false'}">
        ${item.icon}
        <span>${item.label}</span>
        <span class="nav-fa" lang="fa" dir="rtl">${item.fa}</span>
      </button>
    `).join('');
  }

  if (bottomNav) {
    bottomNav.innerHTML = NAV_ITEMS.map((item) => `
      <button class="bnav-item ${activeTab === item.id ? 'active' : ''}" data-act="tab" data-tab="${item.id}">
        ${item.icon}
        <span>${item.label === 'Script Lab' ? 'Script' : item.label}</span>
      </button>
    `).join('');
  }

  const footer = $('#rail-footer');
  if (footer) {
    const today = todayCount();
    const goal = state.daily.goal || 20;
    const pct = Math.min(100, Math.round((today / goal) * 100));
    footer.innerHTML = `
      <div class="rail-card">
        <div class="rail-card-row">
          <span>Daily rhythm</span>
          <strong>${today}/${goal}</strong>
        </div>
        <div style="display:flex;align-items:center;gap:12px">
          ${progressRing(pct, 42, 4.2)}
          <div style="font-size:12.5px;color:var(--ink-muted);line-height:1.35">
            ${today >= goal ? 'Daily goal met — well done.' : `${goal - today} more items to hit your calm daily goal.`}
          </div>
        </div>
      </div>
      <div class="engine-status" title="Active Persian speech engine">
        <span class="engine-dot"></span>
        <span>${esc(audioSummaryLabel())}</span>
      </div>
    `;
  }
}

function renderTopbar() {
  const mastered = Object.keys(state.learned).filter((id) => masteryLevel(id) === 'mastered').length;
  const streak = currentStreak();
  $('#topbar').innerHTML = `
    <div class="topbar-brand">
      <span>FarsiFlow</span>
      <span class="fa" lang="fa" dir="rtl">فارسی</span>
    </div>
    <div class="topbar-stats">
      <div class="stat-pill streak" title="Day streak">${ICONS.flame} ${streak}<span class="hide-xs"> day${streak === 1 ? '' : 's'}</span></div>
      <div class="stat-pill mastered" title="Mastered items">${ICONS.sparkles} ${mastered}<span class="hide-xs"> mastered</span></div>
      <button class="stat-pill" data-act="quick-theme" title="Switch theme" aria-label="Switch theme">
        ${state.set.theme === 'dark' ? 'Dark' : state.set.theme === 'light' ? 'Light' : 'Auto'}
      </button>
    </div>
  `;
}

function render() {
  renderNav();
  renderTopbar();
  const main = $('#main');

  if (activeTab === 'learn') {
    main.innerHTML = renderLearn();
  } else if (activeTab === 'script') {
    main.innerHTML = renderScript();
  } else if (activeTab === 'studio') {
    main.innerHTML = renderStudio();
  } else if (activeTab === 'lexicon') {
    main.innerHTML = renderLexicon();
    drawLexiconResults();
  } else {
    main.innerHTML = renderSettings();
  }
}

function switchTab(tab) {
  activeTab = tab;
  render();
  $('#main').scrollTop = 0;
}

function bindEvents() {
  document.addEventListener('click', async (e) => {
    const el = e.target.closest('[data-act]');
    if (!el) return;
    const act = el.getAttribute('data-act');

    switch (act) {
      case 'tab':
        switchTab(el.getAttribute('data-tab'));
        break;
      case 'quick-theme': {
        const order = ['auto', 'light', 'dark'];
        state.set.theme = order[(order.indexOf(state.set.theme) + 1) % 3];
        applyTheme();
        saveState();
        renderTopbar();
        if (activeTab === 'settings') render();
        break;
      }
      case 'learn-level':
        setSelectedLevel(Number(el.getAttribute('data-lvl')));
        render();
        break;
      case 'unit-note':
        showUnitNoteSheet(Number(el.getAttribute('data-unit')));
        break;
      case 'unit-dialogue':
        showUnitDialogueSheet(Number(el.getAttribute('data-unit')));
        break;
      case 'show-history':
        showHistorySheet();
        break;
      case 'open-script-mode':
        setScriptMode(el.getAttribute('data-mode'));
        switchTab('script');
        break;
      case 'close-sheet':
        closeSheet();
        break;
      case 'start-lesson': {
        closeSheet();
        const lesson = DB.lessons[Number(el.getAttribute('data-idx'))];
        if (lesson) startLessonSession(lesson, { onExit: render });
        break;
      }
      case 'start-practice':
        startPracticeSession(el.getAttribute('data-mode'), render);
        break;
      case 'say-text':
        speak(el.getAttribute('data-fa'), { slow: el.getAttribute('data-slow') === '1', button: el });
        break;
      case 'pick-char':
        setActiveChar(el.getAttribute('data-ch'));
        render();
        if (state.set.autoPlay) speak(el.getAttribute('data-ch'));
        break;
      case 'script-mode':
        setScriptMode(el.getAttribute('data-mode'));
        render();
        break;
      case 'join-pick':
        pickJoinAnswer(el.getAttribute('data-word'));
        render();
        break;
      case 'join-next':
        nextJoinRound(1);
        render();
        break;
      case 'join-prev':
        nextJoinRound(-1);
        render();
        break;
      case 'special-pick':
        pickSpecialQuiz(el.getAttribute('data-fa'));
        render();
        break;
      case 'special-next':
        resetSpecialQuiz();
        render();
        break;
      case 'deck-start':
        if (startDeck(el.getAttribute('data-mode'))) {
          render();
          autoPlayDeckFront();
        }
        break;
      case 'deck-close':
        closeDeck();
        render();
        break;
      case 'deck-flip':
        flipDeckCard();
        render();
        break;
      case 'deck-rate':
        rateDeckCard(Number(el.getAttribute('data-q')));
        render();
        autoPlayDeckFront();
        break;
      case 'lex-tab':
        setLexTab(el.getAttribute('data-tab'));
        render();
        break;
      case 'lex-lvl':
        setLexLevel(Number(el.getAttribute('data-lvl')));
        render();
        break;
      case 'lex-reg':
        setLexRegister(el.getAttribute('data-reg'));
        render();
        break;
      case 'toggle-star': {
        const id = el.getAttribute('data-id');
        if (state.stars[id]) delete state.stars[id];
        else state.stars[id] = 1;
        saveState();
        drawLexiconResults();
        break;
      }
      case 'toggle-set': {
        const key = el.getAttribute('data-key');
        state.set[key] = !state.set[key];
        saveState();
        render();
        break;
      }
      case 'test-audio':
        speak('سلام، به فارسی‌فلو خوش آمدید!', { button: el });
        break;
      case 'clear-audio-cache':
        await clearLiveAudioCache();
        toast('Cleared cached live Gemini audio');
        break;
      case 'export-backup':
        exportBackup();
        toast('Backup exported as JSON');
        break;
      case 'import-backup':
        $('#backup-file')?.click();
        break;
      case 'confirm-reset':
        openSheet(`
          <h3>Reset all local progress?</h3>
          <p>Your completed lessons, streaks, bookmarks, and spaced-repetition intervals on this device will be cleared.</p>
          <div class="sheet-actions">
            <button class="btn" data-act="close-sheet">Keep progress</button>
            <button class="btn danger" data-act="do-reset">Reset everything</button>
          </div>
        `);
        break;
      case 'do-reset':
        resetState();
        closeSheet();
        switchTab('learn');
        toast('Local progress cleared');
        break;

      // Lesson actions
      case 'lesson-begin': beginExercises(); break;
      case 'lesson-opt': selectOption(Number(el.getAttribute('data-i'))); break;
      case 'lesson-tile': pickTile(Number(el.getAttribute('data-i'))); break;
      case 'lesson-untile': removeTile(Number(el.getAttribute('data-i'))); break;
      case 'lesson-ml': tapMatch('l', Number(el.getAttribute('data-i'))); break;
      case 'lesson-mr': tapMatch('r', Number(el.getAttribute('data-i'))); break;
      case 'lesson-check': checkAnswer(); break;
      case 'lesson-skip': skipTyping(); break;
      case 'lesson-cont': continueLesson(); break;
      case 'lesson-quit': requestQuitLesson(); break;
      case 'lesson-exit': closeLesson(); break;
      case 'kb-key': insertFaKey(el.getAttribute('data-k')); break;
      case 'kb-back': backspaceFaKey(); break;
      case 'kb-toggle': toggleFaKeyboard(el); break;
      case 'lesson-reveal':
        el.textContent = `${el.getAttribute('data-fa')} (${el.getAttribute('data-tr')})`;
        el.classList.remove('ghost');
        el.classList.add('soft');
        break;
    }
  });

  document.addEventListener('input', (e) => {
    if (e.target.id === 'lex-search') {
      setLexQuery(e.target.value);
      drawLexiconResults();
    } else if (e.target.id === 'set-gemini-key') {
      state.set.geminiKey = e.target.value.trim();
      saveState();
      renderNav();
    }
  });

  document.addEventListener('change', async (e) => {
    if (e.target.id === 'set-speed') {
      state.set.speed = Number(e.target.value) || 1.0;
      saveState();
    } else if (e.target.id === 'set-theme') {
      state.set.theme = e.target.value;
      applyTheme();
      saveState();
      renderTopbar();
    } else if (e.target.id === 'set-goal') {
      state.daily.goal = Number(e.target.value) || 20;
      saveState();
      renderNav();
    } else if (e.target.id === 'set-gemini-model') {
      state.set.geminiModel = e.target.value;
      saveState();
    } else if (e.target.id === 'set-gemini-voice') {
      state.set.geminiVoice = e.target.value;
      saveState();
      renderNav();
    } else if (e.target.id === 'backup-file' && e.target.files?.[0]) {
      try {
        await importBackup(e.target.files[0]);
        toast('Backup restored successfully');
        switchTab('learn');
      } catch {
        toast('Could not restore that backup file');
      } finally {
        e.target.value = '';
      }
    }
  });

  document.addEventListener('keydown', (e) => {
    if (isLessonOpen()) {
      const ls = getActiveLesson();
      if (e.key === 'Escape') {
        requestQuitLesson();
      } else if (e.key === 'Enter') {
        const btn = $('#lesson-foot .btn:not([disabled])');
        if (btn) {
          e.preventDefault();
          btn.click();
        }
      } else if (ls?.current?.type === 'mc' && !ls.answered && /^[1-4]$/.test(e.key)) {
        const idx = Number(e.key) - 1;
        if (idx < ls.current.opts.length) selectOption(idx);
      }
    } else if (activeTab === 'studio' && e.code === 'Space' && e.target === document.body) {
      e.preventDefault();
      flipDeckCard();
      render();
    }
  });
}

async function init() {
  applyTheme();
  bindEvents();
  try {
    await Promise.all([loadData(), loadAudioManifest()]);
    render();
  } catch (err) {
    $('#main').innerHTML = `<div class="panel empty-state"><h3>Could not load FarsiFlow</h3><p style="margin-top:8px">${esc(err.message)}</p><p class="tr" style="margin-top:8px">Serve this folder over HTTP (e.g. <code>npm run dev</code>).</p></div>`;
  }
}

init();
