/**
 * Profile, Audio Engine (Gemini + Piper), Preferences & Backup view.
 */

import { DB } from '../data.js';
import { state, currentStreak, masteryLevel, dueItemIds } from '../state.js';
import { getAudioStats, audioSummaryLabel } from '../audio.js';
import { ICONS, esc, richText } from '../ui.js';
import { getLevelStats } from './learn.js';

export function renderSettings() {
  const learnedIds = Object.keys(state.learned);
  const mastered = learnedIds.filter((id) => masteryLevel(id) === 'mastered').length;
  const due = dueItemIds(learnedIds).length;
  const stats = getAudioStats();
  const p = stats.providers || {};
  const bundled = Object.keys(stats.items || {}).length;

  const toggle = (key, title, desc) => `
    <div class="setting-row">
      <div>
        <span class="setting-title">${title}</span>
        ${desc ? `<div class="setting-hint">${desc}</div>` : ''}
      </div>
      <button class="toggle ${state.set[key] ? 'on' : ''}" data-act="toggle-set" data-key="${key}" role="switch" aria-checked="${!!state.set[key]}" aria-label="${esc(title)}"></button>
    </div>
  `;

  return `
    <div class="stage-inner enter">
      <div class="page-head">
        <div>
          <h1 class="page-title">Profile &amp; Audio Engine</h1>
          <p class="page-sub">Track your CEFR progress, configure Gemini &amp; Piper Persian speech, and manage local backups.</p>
        </div>
      </div>

      <div class="metrics-grid">
        <div class="metric-card"><div class="metric-val">${state.xp}</div><div class="metric-lbl">Total Study XP</div></div>
        <div class="metric-card"><div class="metric-val">${currentStreak()}</div><div class="metric-lbl">Day Streak</div></div>
        <div class="metric-card"><div class="metric-val">${mastered}</div><div class="metric-lbl">Mastered Items</div></div>
        <div class="metric-card"><div class="metric-val">${due}</div><div class="metric-lbl">Due for Review</div></div>
      </div>

      <section class="panel">
        <h3>CEFR Progress</h3>
        <p class="panel-desc">${Object.keys(state.done).length} of ${DB.lessons.length} lessons completed across all six levels.</p>
        ${DB.levels.map((lv, i) => {
          const st = getLevelStats(i);
          return `
            <div class="cefr-row">
              <div class="cefr-row-top">
                <span>${esc(lv.code)} · ${esc(lv.name)}</span>
                <span class="tr">${st.done} / ${st.total} (${st.pct}%)</span>
              </div>
              <div class="progress-track"><div class="progress-fill" style="width:${st.pct}%;--c:${lv.accent}"></div></div>
            </div>
          `;
        }).join('')}
      </section>

      <section class="panel">
        <h3>Voice &amp; Audio Engine</h3>
        <p class="panel-desc">Active source: <strong>${esc(audioSummaryLabel())}</strong>. FarsiFlow prioritizes Gemini 3.8 Flash TTS and neural Piper Persian voices (<code>fa_IR-ganji_adabi-medium</code>).</p>

        <div class="metrics-grid" style="margin-bottom:14px">
          <div class="metric-card" style="padding:12px 14px"><div class="metric-val" style="font-size:22px">${p.gemini || 0}</div><div class="metric-lbl">Bundled Gemini</div></div>
          <div class="metric-card" style="padding:12px 14px"><div class="metric-val" style="font-size:22px">${p.piper || 0}</div><div class="metric-lbl">Bundled Piper</div></div>
          <div class="metric-card" style="padding:12px 14px"><div class="metric-val" style="font-size:22px">${bundled}</div><div class="metric-lbl">Offline Ready</div></div>
        </div>

        <div class="setting-row">
          <div>
            <span class="setting-title">Default Playback Speed</span>
            <div class="setting-hint">Use the 0.7× button anywhere for slow tutor replay.</div>
          </div>
          <select class="select" id="set-speed" style="width:auto;min-width:110px">
            ${[0.75, 0.85, 1.0, 1.15].map((v) => `<option value="${v}" ${Number(state.set.speed) === v ? 'selected' : ''}>${v}×</option>`).join('')}
          </select>
        </div>

        ${toggle('geminiEnabled', 'Use Live Gemini TTS', 'Optional: synthesize natural Tehran Persian on-demand with your own API key (cached offline in IndexedDB).')}

        <div style="margin-top:12px;display:grid;gap:10px">
          <div>
            <label class="tr" for="set-gemini-key" style="display:block;margin-bottom:4px">Gemini API Key (stored only on this device, excluded from backups)</label>
            <input class="input" id="set-gemini-key" type="password" value="${esc(state.set.geminiKey || '')}" placeholder="AIza..." autocomplete="off">
          </div>
          <div class="form-grid-2">
            <div>
              <label class="tr" for="set-gemini-model" style="display:block;margin-bottom:4px">Model</label>
              <select class="select" id="set-gemini-model">
                <option value="gemini-3.8-flash-tts" ${state.set.geminiModel === 'gemini-3.8-flash-tts' ? 'selected' : ''}>gemini-3.8-flash-tts (Studio)</option>
                <option value="gemini-3.8-flash-lite-tts" ${state.set.geminiModel === 'gemini-3.8-flash-lite-tts' ? 'selected' : ''}>gemini-3.8-flash-lite-tts (Fast)</option>
              </select>
            </div>
            <div>
              <label class="tr" for="set-gemini-voice" style="display:block;margin-bottom:4px">Voice</label>
              <select class="select" id="set-gemini-voice">
                ${['Kore', 'Sulafat', 'Puck', 'Charon', 'Aoede', 'Iapetus', 'Despina'].map((v) => `<option value="${v}" ${state.set.geminiVoice === v ? 'selected' : ''}>${v}</option>`).join('')}
              </select>
            </div>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:4px">
            <button class="btn soft sm" data-act="test-audio">${ICONS.volume} Test Persian voice</button>
            <button class="btn outline sm" data-act="clear-audio-cache">Clear live cache</button>
          </div>
        </div>
      </section>

      <section class="panel">
        <h3>Study Preferences</h3>
        ${toggle('tr', 'Show Transliteration', 'Display Latin pronunciation hints beneath Persian script.')}
        ${toggle('cognates', 'Show Urdu / Hindi Cognates', 'Highlight shared vocabulary (e.g., mulāqāt, shak, nigāh, kitāb) in the Lexicon and flashcards.')}
        ${toggle('autoPlay', 'Auto-play Audio', 'Automatically speak words and sentences when a card or exercise opens.')}
        ${toggle('snd', 'Feedback Tones', 'Play subtle chimes for right and wrong responses.')}
        <div class="setting-row">
          <div>
            <span class="setting-title">Appearance</span>
            <div class="setting-hint">Switch between Parchment &amp; Firoozeh (light) and Midnight Courtyard (dark).</div>
          </div>
          <select class="select" id="set-theme" style="width:auto;min-width:140px">
            <option value="auto" ${state.set.theme === 'auto' ? 'selected' : ''}>Auto (system)</option>
            <option value="light" ${state.set.theme === 'light' ? 'selected' : ''}>Parchment</option>
            <option value="dark" ${state.set.theme === 'dark' ? 'selected' : ''}>Midnight</option>
          </select>
        </div>
        <div class="setting-row">
          <div>
            <span class="setting-title">Daily Study Goal</span>
            <div class="setting-hint">Gentle target for items reviewed each day.</div>
          </div>
          <select class="select" id="set-goal" style="width:auto;min-width:130px">
            ${[10, 20, 30, 50].map((n) => `<option value="${n}" ${Number(state.daily.goal || 20) === n ? 'selected' : ''}>${n} items / day</option>`).join('')}
          </select>
        </div>
      </section>

      ${(DB.ref?.history || []).length ? `
        <section class="panel">
          <h3>History of Persian</h3>
          <p class="panel-desc">A brief arc from Old Persian rock inscriptions to modern everyday speech and South Asian literary exchange.</p>
          <div class="history-list">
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
        </section>
      ` : ''}

      <section class="panel">
        <h3>Backup &amp; Reset</h3>
        <p class="panel-desc">Export your progress and spaced-repetition schedule to a JSON file, or restore it on another device.</p>
        <div style="display:flex;flex-wrap:wrap;gap:10px">
          <button class="btn outline" data-act="export-backup">${ICONS.download} Export JSON</button>
          <button class="btn outline" data-act="import-backup">${ICONS.upload} Import backup</button>
          <button class="btn danger sm" style="margin-left:auto" data-act="confirm-reset">Reset progress</button>
          <input id="backup-file" type="file" accept="application/json,.json" hidden>
        </div>
      </section>
    </div>
  `;
}
