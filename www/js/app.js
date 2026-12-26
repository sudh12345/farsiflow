/**
 * FarsiFlow Application Entrypoint
 * Handles hash routing (refresh + browser/Android back), scroll preservation,
 * Web Audio first-tap unlock, offline service worker, onboarding, and events.
 */

import { DB, loadData } from './data.js';
import {
  state, saveState, applyTheme, resetState,
  currentStreak, todayCount, masteryLevel, exportBackup, importBackup
} from './state.js';
import {
  loadAudioManifest, purgeLegacyAudioCache, speak,
  downloadAudioPack, removeAudioPack
} from './audio.js';
import { unlockAudio, playTap, playTab, haptic } from './feedback.js';
import { routeBackAction } from './back.js';
import { ICONS, $, esc, toast, openSheet, closeSheet, isSheetOpen, progressRing, fitUnitGlyphs } from './ui.js';
import {
  renderLearn, setSelectedLevel, toggleUnitExpanded,
  showUnitNoteSheet, showUnitDialogueSheet, showHistorySheet, showOnboardingSheet
} from './views/learn.js';
import { showPoetsSheet, showPoetDetailSheet } from './views/poets.js';
import {
  renderScript, getScriptMode, setActiveChar, setScriptMode, showLetterSheet,
  pickJoinAnswer, nextJoinRound, startJoinSet, pickSpecialQuiz, resetSpecialQuiz
} from './views/script.js';
import { renderStudio, isDeckOpen, startDeck, closeDeck, flipDeckCard, rateDeckCard, autoPlayDeckFront } from './views/studio.js';
import {
  renderLexicon, drawLexiconResults, getLexTab, setLexTab,
  setLexQuery, showMoreLex, showLexFilterSheet, showLexDetailSheet,
  runDictSearch, drawDictBanner, setDictDownloadState
} from './views/lexicon.js';
import { downloadDictionary, removeDictionary } from './dict.js';
import {
  isLessonOpen, getActiveLesson, startLessonSession, startPracticeSession,
  beginExercises, selectOption, pickTile, removeTile, tapMatch,
  checkAnswer, skipTyping, continueLesson, requestQuitLesson, closeLesson,
  insertFaKey, backspaceFaKey, toggleFaKeyboard
} from './views/lesson.js';
import { renderSettings, setPackDownloadState } from './views/settings.js';

const NAV_ITEMS = [
  { id: 'learn', label: 'Journey', fa: 'مسیر', icon: ICONS.compass },
  { id: 'script', label: 'Script', fa: 'خط', icon: ICONS.pen },
  { id: 'studio', label: 'Studio', fa: 'تمرین', icon: ICONS.layers },
  { id: 'lexicon', label: 'Lexicon', fa: 'واژه', icon: ICONS.book },
  { id: 'settings', label: 'Settings', fa: 'تنظیم', icon: ICONS.sliders }
];

const VALID_TABS = new Set(NAV_ITEMS.map((i) => i.id));
let activeTab = 'learn';
const tabScroll = Object.create(null);

function parseRoute() {
  const raw = (location.hash || '').replace(/^#\/?/, '').trim();
  const [tab, sub] = raw.split('/');
  if (VALID_TABS.has(tab)) {
    activeTab = tab;
    if (tab === 'script' && sub) setScriptMode(sub);
    if (tab === 'lexicon' && sub) setLexTab(sub);
  } else {
    activeTab = 'learn';
  }
}

function buildHash() {
  if (activeTab === 'script') return `#script/${getScriptMode()}`;
  if (activeTab === 'lexicon') return `#lexicon/${getLexTab()}`;
  return `#${activeTab}`;
}

function syncHash({ push = false } = {}) {
  const target = buildHash();
  if (location.hash === target) return;
  try {
    if (push) history.pushState({ tab: activeTab }, '', target);
    else history.replaceState({ tab: activeTab }, '', target);
  } catch {
    location.hash = target;
  }
}

function renderNav() {
  const railNav = $('#rail-nav');
  const bottomNav = $('#bottom-nav');

  if (railNav) {
    railNav.innerHTML = NAV_ITEMS.map((item) => `
      <button class="nav-item ${activeTab === item.id ? 'active' : ''}" data-act="tab" data-tab="${item.id}" aria-current="${activeTab === item.id ? 'page' : 'false'}">
        ${item.icon}
        <span>${item.label}</span>
        <span class="nav-fa" lang="fa" dir="rtl" aria-hidden="true">${item.fa}</span>
      </button>
    `).join('');
  }

  if (bottomNav) {
    bottomNav.innerHTML = NAV_ITEMS.map((item) => `
      <button class="bnav-item ${activeTab === item.id ? 'active' : ''}" data-act="tab" data-tab="${item.id}" aria-current="${activeTab === item.id ? 'page' : 'false'}">
        ${item.icon}
        <span>${item.label}</span>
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
          <span>Today</span>
          <strong>${today}/${goal}</strong>
        </div>
        <div style="display:flex;align-items:center;gap:12px">
          ${progressRing(pct, 38, 3.8)}
          <div style="font-size:12.5px;color:var(--ink-muted);line-height:1.35">
            ${today >= goal ? 'Daily goal met.' : `${goal - today} left today`}
          </div>
        </div>
      </div>
    `;
  }
}

function renderTopbar() {
  const mastered = Object.keys(state.learned).filter((id) => masteryLevel(id) === 'mastered').length;
  const streak = currentStreak();
  const themeLabel = state.set.theme === 'dark' ? 'Dark' : state.set.theme === 'light' ? 'Light' : 'Auto';
  $('#topbar').innerHTML = `
    <div class="topbar-brand">
      <span>FarsiFlow</span>
      <span class="fa" lang="fa" dir="rtl" aria-hidden="true">فارسی</span>
    </div>
    <div class="topbar-stats">
      <div class="stat-pill streak" aria-label="${streak} day streak">${ICONS.flame} ${streak}</div>
      <div class="stat-pill mastered" aria-label="${mastered} mastered items">${ICONS.sparkles} ${mastered}</div>
      <button class="stat-pill theme-btn" data-act="quick-theme" aria-label="Switch theme (currently ${themeLabel})">${ICONS.sun}<span class="hide-xs">${themeLabel}</span></button>
    </div>
  `;
}

function render({ preserveScroll = true } = {}) {
  const main = $('#main');
  const prevScroll = preserveScroll && main ? main.scrollTop : 0;

  renderNav();
  renderTopbar();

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

  if (preserveScroll) {
    main.scrollTop = prevScroll;
  } else {
    main.scrollTop = tabScroll[activeTab] || 0;
  }
  fitUnitGlyphs(main);
}

function switchTab(tab, { push = true } = {}) {
  const main = $('#main');
  if (main) tabScroll[activeTab] = main.scrollTop;
  activeTab = VALID_TABS.has(tab) ? tab : 'learn';
  syncHash({ push });
  render({ preserveScroll: false });
}

function handleBackNavigation() {
  return routeBackAction({
    sheetOpen: isSheetOpen(),
    lessonOpen: isLessonOpen(),
    deckOpen: activeTab === 'studio' && isDeckOpen(),
    activeTab,
    closeSheet,
    requestQuitLesson,
    closeDeck: () => { closeDeck(); render(); },
    goLearn: () => switchTab('learn', { push: false })
  });
}

// Actions that speak Persian or play their own specialized sound (never double-fire a tap!)
const SILENT_TAP_ACTS = new Set([
  'say-text', 'pick-char', 'lex-detail',
  'lesson-tile', 'lesson-untile', 'lesson-ml', 'lesson-mr',
  'deck-flip', 'deck-rate', 'lesson-check', 'special-pick', 'join-pick'
]);
const TAB_ACTS = new Set(['tab', 'learn-level', 'script-mode', 'lex-tab']);

function bindEvents() {
  // Unlock Web Audio synchronously on very first gesture for instant playback
  const unlockOnce = () => {
    unlockAudio();
    document.removeEventListener('pointerdown', unlockOnce);
    document.removeEventListener('touchstart', unlockOnce);
  };
  document.addEventListener('pointerdown', unlockOnce, { passive: true });
  document.addEventListener('touchstart', unlockOnce, { passive: true });

  window.addEventListener('popstate', () => {
    if (isSheetOpen() || isLessonOpen()) {
      handleBackNavigation();
      return;
    }
    parseRoute();
    render({ preserveScroll: false });
  });

  // Capacitor Android hardware back button
  try {
    const capApp = window.Capacitor?.Plugins?.App;
    capApp?.addListener?.('backButton', () => {
      if (!handleBackNavigation() && capApp.exitApp) {
        capApp.exitApp();
      }
    });
  } catch {
    // web environment
  }

  document.addEventListener('click', async (e) => {
    const el = e.target.closest('[data-act]');
    if (!el) return;
    unlockAudio();
    const act = el.getAttribute('data-act');

    if (TAB_ACTS.has(act)) playTab();
    else if (!SILENT_TAP_ACTS.has(act)) playTap();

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
        render({ preserveScroll: false });
        break;
      case 'toggle-unit':
        toggleUnitExpanded(Number(el.getAttribute('data-unit')));
        render({ preserveScroll: true });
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
      case 'show-poets':
        showPoetsSheet();
        break;
      case 'poet-detail':
        showPoetDetailSheet(el.getAttribute('data-poet'));
        break;
      case 'open-script-mode':
        setScriptMode(el.getAttribute('data-mode'));
        switchTab('script');
        break;
      case 'close-sheet':
        closeSheet();
        break;
      case 'onboard-finish': {
        const canRead = el.getAttribute('data-read') === '1';
        const goal = Number(el.getAttribute('data-goal')) || 20;
        state.daily.goal = goal;
        state.onboarded = true;
        saveState();
        closeSheet();
        if (canRead) {
          // Jump gently past the 3 script-only units to Greetings (index 3)
          const greetings = DB.lessons.find((l) => l.ui === 3);
          if (greetings) toggleUnitExpanded(3);
          render({ preserveScroll: false });
        } else {
          render({ preserveScroll: false });
        }
        break;
      }
      case 'onboard-skip':
        state.onboarded = true;
        saveState();
        closeSheet();
        break;
      case 'start-lesson': {
        closeSheet();
        const lesson = DB.lessons[Number(el.getAttribute('data-idx'))];
        if (lesson) startLessonSession(lesson, { onExit: () => render({ preserveScroll: true }) });
        break;
      }
      case 'start-practice':
        startPracticeSession(el.getAttribute('data-mode'), () => render({ preserveScroll: true }));
        break;
      case 'say-text':
        speak(el.getAttribute('data-fa'), { slow: el.getAttribute('data-slow') === '1', button: el });
        break;
      case 'pick-char': {
        const ch = el.getAttribute('data-ch');
        setActiveChar(ch);
        render({ preserveScroll: true });
        if (state.set.autoPlay) speak(ch);
        if (window.innerWidth < 820) showLetterSheet(ch);
        break;
      }
      case 'script-mode':
        setScriptMode(el.getAttribute('data-mode'));
        syncHash({ push: false });
        render({ preserveScroll: false });
        break;
      case 'join-set':
        startJoinSet(Number(el.getAttribute('data-set')));
        render({ preserveScroll: true });
        break;
      case 'join-pick': {
        const word = el.getAttribute('data-word');
        pickJoinAnswer(word);
        haptic('light');
        render({ preserveScroll: true });
        if (state.set.autoPlay) speak(word);
        break;
      }
      case 'join-next':
        nextJoinRound(1);
        render({ preserveScroll: true });
        break;
      case 'join-prev':
        nextJoinRound(-1);
        render({ preserveScroll: true });
        break;
      case 'special-pick': {
        const fa = el.getAttribute('data-fa');
        pickSpecialQuiz(fa);
        haptic('light');
        render({ preserveScroll: true });
        if (state.set.autoPlay) speak(fa);
        break;
      }
      case 'special-next':
        resetSpecialQuiz();
        render({ preserveScroll: true });
        break;
      case 'deck-start':
        if (startDeck(el.getAttribute('data-mode'))) {
          render({ preserveScroll: false });
          autoPlayDeckFront();
        }
        break;
      case 'deck-close':
        closeDeck();
        render({ preserveScroll: false });
        break;
      case 'deck-flip':
        flipDeckCard();
        render({ preserveScroll: true });
        break;
      case 'deck-rate':
        rateDeckCard(Number(el.getAttribute('data-q')));
        render({ preserveScroll: true });
        autoPlayDeckFront();
        break;
      case 'lex-tab':
        setLexTab(el.getAttribute('data-tab'));
        syncHash({ push: false });
        render({ preserveScroll: false });
        break;
      case 'lex-filters':
        showLexFilterSheet(() => render({ preserveScroll: true }));
        break;
      case 'lex-detail': {
        const id = el.getAttribute('data-id');
        showLexDetailSheet(id);
        const it = DB.itemMap[id];
        if (it && state.set.autoPlay) speak(it.fa);
        break;
      }
      case 'lex-more':
        showMoreLex();
        drawLexiconResults();
        break;
      case 'dict-download': {
        setDictDownloadState(true, 0, 1);
        drawDictBanner();
        try {
          const res = await downloadDictionary((done, total) => {
            setDictDownloadState(true, done, total);
            drawDictBanner();
          });
          setDictDownloadState(false, 0, 0);
          drawDictBanner();
          toast(res.failed === 0
            ? 'Dictionary saved offline.'
            : `Saved ${res.downloaded}/${res.total} files. Try again when online.`);
        } catch (err) {
          setDictDownloadState(false, 0, 0);
          drawDictBanner();
          toast(err.message || 'Could not save dictionary right now.');
        }
        break;
      }
      case 'dict-remove':
        await removeDictionary();
        drawDictBanner();
        toast('Offline dictionary removed.');
        break;
      case 'toggle-star': {
        const id = el.getAttribute('data-id');
        if (state.stars[id]) delete state.stars[id];
        else state.stars[id] = 1;
        saveState();
        drawLexiconResults();
        if (el.getAttribute('data-refresh-detail') === '1') showLexDetailSheet(id);
        break;
      }
      case 'toggle-set': {
        const key = el.getAttribute('data-key');
        state.set[key] = !state.set[key];
        saveState();
        if (key === 'cognates' && isSheetOpen()) {
          const btn = el;
          btn.classList.toggle('on', state.set.cognates);
          btn.setAttribute('aria-checked', String(state.set.cognates));
          drawLexiconResults();
        } else {
          render({ preserveScroll: true });
        }
        break;
      }
      case 'pack-download': {
        const pk = el.getAttribute('data-pack');
        setPackDownloadState(pk, 0, 1);
        render({ preserveScroll: true });
        try {
          const res = await downloadAudioPack(pk, (done, total) => {
            setPackDownloadState(pk, done, total);
            if (activeTab === 'settings') render({ preserveScroll: true });
          });
          setPackDownloadState(null);
          render({ preserveScroll: true });
          toast(res.failed === 0
            ? `Saved ${res.downloaded} audio clips offline.`
            : `Saved ${res.downloaded}/${res.total} clips. Try again when online.`);
        } catch (err) {
          setPackDownloadState(null);
          render({ preserveScroll: true });
          toast(err.message || 'Could not download audio right now.');
        }
        break;
      }
      case 'pack-remove': {
        const pk = el.getAttribute('data-pack');
        await removeAudioPack(pk);
        render({ preserveScroll: true });
        toast('Offline audio removed.');
        break;
      }
      case 'export-backup':
        exportBackup();
        toast('Backup saved.');
        break;
      case 'import-backup':
        $('#backup-file')?.click();
        break;
      case 'confirm-reset':
        openSheet(`
          <h3>Reset all progress?</h3>
          <p>Your completed lessons, streaks, saved words, and review schedule on this device will be cleared.</p>
          <div class="sheet-actions">
            <button class="btn" data-act="close-sheet">Keep progress</button>
            <button class="btn danger" data-act="do-reset">Reset</button>
          </div>
        `, { ariaLabel: 'Reset confirmation' });
        break;
      case 'do-reset':
        resetState();
        closeSheet();
        switchTab('learn');
        toast('Progress cleared.');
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

  let dictTimer = null;
  document.addEventListener('input', (e) => {
    if (e.target.id === 'lex-search') {
      setLexQuery(e.target.value);
      drawLexiconResults();
    } else if (e.target.id === 'dict-search') {
      const val = e.target.value;
      clearTimeout(dictTimer);
      dictTimer = setTimeout(() => runDictSearch(val), 160);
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
    } else if (e.target.id === 'backup-file' && e.target.files?.[0]) {
      try {
        await importBackup(e.target.files[0]);
        toast('Backup restored.');
        switchTab('learn');
      } catch {
        toast("Couldn't read that backup file.");
      } finally {
        e.target.value = '';
      }
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && isSheetOpen()) {
      closeSheet();
      return;
    }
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
    } else if (activeTab === 'studio' && isDeckOpen() && e.code === 'Space' && e.target === document.body) {
      e.preventDefault();
      flipDeckCard();
      render({ preserveScroll: true });
    }
  });
}

function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  if (location.protocol !== 'https:' && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') return;
  if (window.Capacitor?.isNativePlatform?.()) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  });
}

function hideSplash() {
  const sp = document.getElementById('app-splash');
  if (!sp) return;
  sp.classList.add('hide');
  setTimeout(() => sp.remove(), 260);
}

function showSplashError() {
  const sp = document.getElementById('app-splash');
  if (sp) {
    sp.classList.add('is-error');
    const msg = sp.querySelector('.splash-status');
    if (msg) msg.textContent = "Couldn't load your lessons right now. Please check your connection and try again.";
    const retry = sp.querySelector('.splash-retry');
    if (retry) retry.hidden = false;
  } else {
    $('#main').innerHTML = `
      <div class="stage-inner">
        <div class="panel empty-state">
          <h3>Unable to load lessons</h3>
          <p class="tr" style="margin:8px 0 14px">Please check your connection and try again.</p>
          <button class="btn" onclick="location.reload()">Try again</button>
        </div>
      </div>`;
  }
}

async function init() {
  applyTheme();
  purgeLegacyAudioCache();
  parseRoute();
  bindEvents();
  registerServiceWorker();

  // Keep Android system bars & theme-color synced when OS switches dark/light in Auto mode
  try {
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    mq?.addEventListener?.('change', () => {
      if (state.set.theme === 'auto') applyTheme();
    });
  } catch { /* ignore */ }

  // Re-measure unit glyph tiles once Vazirmatn finishes loading or viewport resizes
  if (document.fonts?.ready) {
    document.fonts.ready.then(() => fitUnitGlyphs($('#main')));
  }
  let resizeRaf = 0;
  window.addEventListener('resize', () => {
    cancelAnimationFrame(resizeRaf);
    resizeRaf = requestAnimationFrame(() => fitUnitGlyphs($('#main')));
  });

  try {
    await Promise.all([loadData(), loadAudioManifest()]);
    syncHash({ push: false });
    render({ preserveScroll: false });
    hideSplash();
    if (!state.onboarded) {
      showOnboardingSheet();
    }
  } catch {
    showSplashError();
  }
}

init();
