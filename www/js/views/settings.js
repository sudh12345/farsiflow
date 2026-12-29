/**
 * Settings — plain, calm preferences, per-level offline audio downloads,
 * progress summary, History of Persian, backup/restore, and legal links.
 * Zero engine or developer jargon.
 */

import { DB } from '../data.js';
import { state, currentStreak, masteryLevel, dueItemIds } from '../state.js';
import { getAudioStats, isPackDownloaded, getPackFileCount } from '../audio.js';
import { ICONS, esc, richText } from '../ui.js';
import { getLevelStats } from './learn.js';

let packBusy = null; // packKey currently downloading
let packProgress = { done: 0, total: 0 };

export function setPackDownloadState(key, done = 0, total = 0) {
  packBusy = key;
  packProgress = { done, total };
}

export function renderSettings() {
  const learnedIds = Object.keys(state.learned);
  const mastered = learnedIds.filter((id) => masteryLevel(id) === 'mastered').length;
  const due = dueItemIds(learnedIds).length;
  const stats = getAudioStats();
  const hasPacks = Object.keys(stats.packs || {}).some((k) => getPackFileCount(k) > 0);

  const toggle = (key, title, desc) => `
    <div class="setting-row">
      <div style="min-width:0">
        <span class="setting-title">${esc(title)}</span>
        ${desc ? `<div class="setting-hint">${esc(desc)}</div>` : ''}
      </div>
      <button class="toggle ${state.set[key] ? 'on' : ''}" data-act="toggle-set" data-key="${key}" role="switch" aria-checked="${!!state.set[key]}" aria-label="${esc(title)}"></button>
    </div>
  `;

  const packRow = (key, label) => {
    const count = getPackFileCount(key);
    if (!count) return '';
    const saved = isPackDownloaded(key);
    const busy = packBusy === key;
    return `
      <div class="setting-row">
        <div style="min-width:0">
          <span class="setting-title">${esc(label)}</span>
          <div class="setting-hint">${busy ? `Downloading ${packProgress.done}/${packProgress.total}…` : saved ? `Saved offline (${count} clips)` : `${count} audio clips`}</div>
        </div>
        ${saved ? `
          <button class="btn ghost sm" data-act="pack-remove" data-pack="${esc(key)}" aria-label="Remove ${esc(label)} offline audio">${ICONS.trash} Remove</button>
        ` : `
          <button class="btn outline sm" data-act="pack-download" data-pack="${esc(key)}" ${packBusy ? 'disabled' : ''}>${ICONS.download} ${busy ? 'Saving…' : 'Save'}</button>
        `}
      </div>
    `;
  };

  return `
    <div class="stage-inner enter">
      <div class="page-head">
        <h1 class="page-title">Settings</h1>
      </div>

      <section class="panel">
        <h3>Preferences</h3>
        ${toggle('tr', 'Transliteration', 'Show Latin pronunciation hints.')}
        ${toggle('cognates', 'Urdu / Hindi cognates', 'Show shared words in Lexicon and flashcards.')}
        ${toggle('autoPlay', 'Auto-play pronunciation', 'Speak words automatically when a card opens.')}
        ${toggle('snd', 'Sound effects', 'Soft chimes for taps, answers, and completions.')}
        ${toggle('haptic', 'Vibration', 'Gentle vibration on answers where supported.')}

        <div class="setting-row">
          <div>
            <span class="setting-title">Speech speed</span>
          </div>
          <select class="select" id="set-speed" aria-label="Speech speed" style="width:auto;min-width:110px">
            ${[0.75, 0.85, 1.0, 1.15].map((v) => `<option value="${v}" ${Number(state.set.speed) === v ? 'selected' : ''}>${v}×</option>`).join('')}
          </select>
        </div>

        <div class="setting-row">
          <div>
            <span class="setting-title">Appearance</span>
          </div>
          <select class="select" id="set-theme" aria-label="Appearance" style="width:auto;min-width:130px">
            <option value="auto" ${state.set.theme === 'auto' ? 'selected' : ''}>Auto</option>
            <option value="light" ${state.set.theme === 'light' ? 'selected' : ''}>Light</option>
            <option value="dark" ${state.set.theme === 'dark' ? 'selected' : ''}>Dark</option>
          </select>
        </div>

        <div class="setting-row">
          <div>
            <span class="setting-title">Daily goal</span>
          </div>
          <select class="select" id="set-goal" aria-label="Daily goal" style="width:auto;min-width:130px">
            ${[10, 20, 30, 50].map((n) => `<option value="${n}" ${Number(state.daily.goal || 20) === n ? 'selected' : ''}>${n} items</option>`).join('')}
          </select>
        </div>
      </section>

      <section class="panel">
        <h3>Offline audio</h3>
        <p class="panel-desc">Download only the levels you need to listen without a connection.</p>
        ${hasPacks ? `
          ${packRow('script', 'Script Lab')}
          ${DB.levels.map((lv, i) => packRow(String(i), `${lv.code} · ${lv.name}`)).join('')}
          ${packRow('poets', 'Classical Poets')}
        ` : `
          <p class="tr" style="font-size:13.5px">Audio downloads become available on the live site and mobile app.</p>
        `}
      </section>

      <section class="panel">
        <h3>Progress</h3>
        <div class="metrics-grid" style="margin-bottom:14px">
          <div class="metric-card"><div class="metric-val">${state.xp}</div><div class="metric-lbl">XP</div></div>
          <div class="metric-card"><div class="metric-val">${currentStreak()}</div><div class="metric-lbl">Streak</div></div>
          <div class="metric-card"><div class="metric-val">${mastered}</div><div class="metric-lbl">Mastered</div></div>
          <div class="metric-card"><div class="metric-val">${due}</div><div class="metric-lbl">Due</div></div>
        </div>
        ${DB.levels.map((lv, i) => {
          const st = getLevelStats(i);
          return `
            <div class="cefr-row">
              <div class="cefr-row-top">
                <span>${esc(lv.code)} · ${esc(lv.name)}</span>
                <span class="tr">${st.done}/${st.total}</span>
              </div>
              <div class="progress-track"><div class="progress-fill" style="width:${st.pct}%;--c:${lv.accent}"></div></div>
            </div>
          `;
        }).join('')}
      </section>

      ${(DB.ref?.history || []).length ? `
        <details class="panel panel-details">
          <summary class="details-summary">History of Persian</summary>
          <div class="history-list" style="margin-top:12px">
            ${DB.ref.history.map((h) => `
              <div class="history-item">
                <div class="history-head">
                  <strong>${esc(h.era)}</strong>
                  <span class="tag accent">${esc(h.period)}</span>
                </div>
                <div class="tr" style="font-size:12px;margin-bottom:4px">Script: ${richText(h.script)}</div>
                <p style="font-size:13.5px;color:var(--ink-secondary);line-height:1.45">${richText(h.summary)}</p>
              </div>
            `).join('')}
          </div>
        </details>
      ` : ''}

      <section class="panel">
        <h3>Backup</h3>
        <div style="display:flex;flex-wrap:wrap;gap:10px">
          <button class="btn outline" data-act="export-backup">${ICONS.download} Export</button>
          <button class="btn outline" data-act="import-backup">${ICONS.upload} Import</button>
          <button class="btn danger sm" style="margin-left:auto" data-act="confirm-reset">Reset</button>
          <input id="backup-file" type="file" accept="application/json,.json,*/*" hidden>
        </div>
      </section>

      <nav class="legal-links" aria-label="About and legal">
        <a href="about.html">About &amp; credits</a>
        <a href="privacy.html">Privacy</a>
        <a href="https://github.com/sudh12345/farsiflow/issues" target="_blank" rel="noopener noreferrer">Feedback</a>
      </nav>
    </div>
  `;
}
