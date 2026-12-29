/**
 * Settings — calm preferences, offline audio pack management with partial-download
 * recovery, Progress Dashboard (weekly activity chart, review accuracy, weak items),
 * Offline Diagnostics, History of Persian, backup/restore, and legal links.
 */

import { DB } from '../services/curriculum.js';
import {
  state, currentStreak, masteryLevel, dueItemIds, weeklyActivity, reviewAccuracy
} from '../state.js';
import { getAudioStats, isPackDownloaded, getPackFileCount } from '../services/audio.js';
import { formatBytes } from '../services/dictionary.js';
import { getOfflineDiagnostics } from '../core/lifecycle.js';
import { getGDriveState } from '../services/gdrive-backup.js';
import { ICONS, esc, faSpan, richText, safeExternalUrl } from '../ui/helpers.js';
import { getLevelStats } from './learn.js';

export const APP_VERSION = '2.1.0';

let packBusy = null;
let packProgress = { done: 0, total: 0 };
let cachedDiagnostics = null;

function renderGDriveBody(gd = getGDriveState()) {
  if (!gd.signedIn) {
    const showStatus = gd.statusText && gd.statusText !== 'Not connected';
    return `
      <p class="panel-desc" style="margin-bottom:12px">Sync your progress, streaks, Script Lab lessons, and spaced-repetition schedule to your private Google Drive app folder. No FarsiFlow server is used.</p>
      <div class="gdrive-actions">
        <button type="button" class="btn" data-act="gdrive-connect">${ICONS.upload} Connect Google Drive</button>
      </div>
      ${showStatus ? `<div class="gdrive-status is-${esc(gd.statusKind)}" role="status" aria-live="polite">${esc(gd.statusText)}</div>` : `<div class="gdrive-status is-idle visually-hidden" role="status" aria-live="polite">Signed out</div>`}
    `;
  }

  const name = gd.profile?.name || 'Google Account';
  const picRaw = gd.profile?.picture ? safeExternalUrl(gd.profile.picture) : '#';
  const picUrl = picRaw !== '#' ? picRaw : '';
  const initial = (name.trim().charAt(0) || 'G').toUpperCase();

  return `
    <div class="gdrive-profile">
      ${picUrl
        ? `<img class="gdrive-avatar" src="${esc(picUrl)}" alt="" referrerpolicy="no-referrer" width="44" height="44">`
        : `<div class="gdrive-avatar gdrive-avatar-fallback" aria-hidden="true">${esc(initial)}</div>`}
      <div class="gdrive-user">
        <div class="gdrive-name">${esc(name)}</div>
      </div>
    </div>

    <label class="setting-row gdrive-auto-row" for="gdrive-auto-backup">
      <div style="min-width:0">
        <span class="setting-title">Auto-backup when progress changes</span>
        <div class="setting-hint">Batches changes and syncs quietly after 5 seconds.</div>
      </div>
      <span class="gdrive-switch">
        <input type="checkbox" id="gdrive-auto-backup" ${gd.autoBackup ? 'checked' : ''}>
        <span class="gdrive-switch-track" aria-hidden="true"></span>
      </span>
    </label>

    <div class="gdrive-status is-${esc(gd.statusKind)}" role="status" aria-live="polite">
      <span class="gdrive-status-dot" aria-hidden="true"></span>
      <span>${esc(gd.statusText)}</span>
    </div>

    <div class="gdrive-actions">
      <button type="button" class="btn outline" data-act="gdrive-backup" ${gd.isSyncing ? 'disabled' : ''}>${ICONS.upload} Back up now</button>
      <button type="button" class="btn outline" data-act="gdrive-restore" ${gd.isSyncing ? 'disabled' : ''}>${ICONS.download} Restore from Drive</button>
      <button type="button" class="btn ghost sm" data-act="gdrive-disconnect">Disconnect</button>
    </div>
  `;
}

export function updateGDriveCard(gd = getGDriveState()) {
  const el = document.getElementById('gdrive-backup-body');
  if (el) el.innerHTML = renderGDriveBody(gd);
}

export function setPackDownloadState(key, done = 0, total = 0) {
  packBusy = key;
  packProgress = { done, total };
}

export async function refreshOfflineDiagnostics() {
  cachedDiagnostics = await getOfflineDiagnostics();
  const el = document.getElementById('offline-diagnostics-body');
  if (el) el.innerHTML = renderDiagnosticsBody(cachedDiagnostics);
  return cachedDiagnostics;
}

function renderDiagnosticsBody(d) {
  if (!d) {
    return `<p class="tr" style="font-size:13px">Loading diagnostics…</p>`;
  }
  const usage = d.storageUsageBytes != null ? formatBytes(d.storageUsageBytes) : 'Unavailable';
  const quota = d.storageQuotaBytes != null ? formatBytes(d.storageQuotaBytes) : '';
  const updated = d.lastUpdate?.updatedAt ? new Date(d.lastUpdate.updatedAt).toLocaleString() : '—';
  return `
    <dl class="diag-grid">
      <div><dt>App version</dt><dd>v${esc(APP_VERSION)}</dd></div>
      <div><dt>Connection</dt><dd><span class="tag ${d.online ? 'ok' : 'spoken'}">${d.online ? 'Online' : 'Offline'}</span></dd></div>
      <div><dt>Shell cache</dt><dd><code>${esc(d.cacheVersion || 'none')}</code></dd></div>
      <div><dt>Offline files</dt><dd>${d.cachedShellEntries} shell · ${d.cachedDictEntries} dict</dd></div>
      <div><dt>Saved audio</dt><dd>${d.cachedAudioEntries} MP3 clips</dd></div>
      <div><dt>Storage used</dt><dd>${esc(usage)}${quota ? ` / ${esc(quota)}` : ''}</dd></div>
      <div><dt>Update status</dt><dd>${esc(d.lastUpdate?.status || 'Unknown')}</dd></div>
      <div><dt>Last checked</dt><dd>${esc(updated)}</dd></div>
    </dl>
    <div style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap">
      <button type="button" class="btn outline sm" data-act="check-update">${ICONS.rotate} Check for update</button>
      <button type="button" class="btn ghost sm" data-act="refresh-diag">Refresh info</button>
    </div>
  `;
}

function renderWeeklySvg(week) {
  const maxVal = Math.max(state.daily.goal || 20, ...week.days.map((d) => d.count), 1);
  const barW = 28;
  const gap = 14;
  const width = week.days.length * barW + (week.days.length - 1) * gap + 16;
  const height = 96;
  const baseLine = 74;

  const bars = week.days.map((d, idx) => {
    const x = 8 + idx * (barW + gap);
    const barH = d.count > 0 ? Math.max(8, Math.round((d.count / maxVal) * 58)) : 4;
    const y = baseLine - barH;
    const fill = d.isToday ? 'var(--accent)' : d.count > 0 ? 'var(--accent-saffron)' : 'var(--bg-soft)';
    return `
      <rect x="${x}" y="${y}" width="${barW}" height="${barH}" rx="6" fill="${fill}">
        <title>${esc(d.label)} (${esc(d.day)}): ${d.count} items</title>
      </rect>
      <text x="${x + barW / 2}" y="${height - 4}" text-anchor="middle" font-size="11" fill="var(--ink-muted)">${esc(d.label)}</text>
      ${d.count > 0 ? `<text x="${x + barW / 2}" y="${y - 4}" text-anchor="middle" font-size="10" font-weight="700" fill="var(--ink)">${d.count}</text>` : ''}
    `;
  }).join('');

  return `
    <figure class="weekly-chart">
      <svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Weekly study activity totaling ${week.total} items over the last 7 days">
        <line x1="4" y1="${baseLine}" x2="${width - 4}" y2="${baseLine}" stroke="var(--border)" stroke-width="1"/>
        ${bars}
      </svg>
      <figcaption class="tr" style="font-size:12px;text-align:center;margin-top:4px">${week.total} items reviewed in the past 7 days</figcaption>
    </figure>
  `;
}

export function renderSettings() {
  const learnedIds = Object.keys(state.learned);
  const mastered = learnedIds.filter((id) => masteryLevel(id) === 'mastered').length;
  const due = dueItemIds(learnedIds).length;
  const acc = reviewAccuracy();
  const week = weeklyActivity();
  const stats = getAudioStats();
  const hasPacks = Object.keys(stats.packs || {}).some((k) => getPackFileCount(k) > 0);
  const weakItems = Object.entries(state.weak || {})
    .filter(([id, count]) => count > 0 && DB.itemMap[id])
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([id, count]) => ({ item: DB.itemMap[id], count }));

  const toggle = (key, title, desc) => `
    <div class="setting-row">
      <div style="min-width:0">
        <span class="setting-title">${esc(title)}</span>
        ${desc ? `<div class="setting-hint">${esc(desc)}</div>` : ''}
      </div>
      <button type="button" class="toggle ${state.set[key] ? 'on' : ''}" data-act="toggle-set" data-key="${key}" role="switch" aria-checked="${!!state.set[key]}" aria-label="${esc(title)}"></button>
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
          <div class="setting-hint">${busy ? `Saving ${packProgress.done}/${packProgress.total}…` : saved ? `Saved offline (${count} clips)` : `${count} audio clips`}</div>
          ${busy ? `<div class="progress-track" style="margin-top:6px;max-width:180px"><div class="progress-fill" style="width:${Math.round((packProgress.done / Math.max(1, packProgress.total)) * 100)}%"></div></div>` : ''}
        </div>
        ${saved ? `
          <button type="button" class="btn ghost sm" data-act="pack-remove" data-pack="${esc(key)}" aria-label="Remove ${esc(label)} offline audio">${ICONS.trash} Remove</button>
        ` : `
          <button type="button" class="btn outline sm" data-act="pack-download" data-pack="${esc(key)}" ${packBusy ? 'disabled' : ''}>${ICONS.download} ${busy ? 'Saving…' : 'Save'}</button>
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
            <label for="set-speed" class="setting-title">Speech speed</label>
          </div>
          <select class="select" id="set-speed" style="width:auto;min-width:110px">
            ${[0.75, 0.85, 1.0, 1.15].map((v) => `<option value="${v}" ${Number(state.set.speed) === v ? 'selected' : ''}>${v}×</option>`).join('')}
          </select>
        </div>

        <div class="setting-row">
          <div>
            <label for="set-theme" class="setting-title">Appearance</label>
          </div>
          <select class="select" id="set-theme" style="width:auto;min-width:130px">
            <option value="auto" ${state.set.theme === 'auto' ? 'selected' : ''}>Auto</option>
            <option value="light" ${state.set.theme === 'light' ? 'selected' : ''}>Light</option>
            <option value="dark" ${state.set.theme === 'dark' ? 'selected' : ''}>Dark</option>
          </select>
        </div>

        <div class="setting-row">
          <div>
            <label for="set-goal" class="setting-title">Daily goal</label>
          </div>
          <select class="select" id="set-goal" style="width:auto;min-width:130px">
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
          <div class="metric-card"><div class="metric-val">${acc != null ? `${acc}%` : '—'}</div><div class="metric-lbl">Review accuracy</div></div>
        </div>
        ${renderWeeklySvg(week)}
        ${weakItems.length ? `
          <div class="weak-section">
            <div class="kicker-sm" style="margin-top:14px">Needs review</div>
            <div class="weak-list">
              ${weakItems.map(({ item, count }) => `
                <button type="button" class="weak-row" data-act="lex-detail" data-id="${esc(item.id)}">
                  ${faSpan(item.fa, '')}
                  <span class="tr" style="flex:1;text-align:left;padding:0 10px">${esc(item.en)}</span>
                  <span class="tag">${count}× missed</span>
                </button>
              `).join('')}
            </div>
          </div>
        ` : ''}
        <div style="margin-top:16px">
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
        </div>
      </section>

      <details class="panel panel-details" id="diag-details">
        <summary class="details-summary">Offline diagnostics</summary>
        <div id="offline-diagnostics-body" style="margin-top:12px">
          ${renderDiagnosticsBody(cachedDiagnostics)}
        </div>
      </details>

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

      <section class="panel" id="gdrive-panel">
        <h3>Cloud Backup (Google Drive)</h3>
        <div id="gdrive-backup-body">
          ${renderGDriveBody()}
        </div>
      </section>

      <section class="panel">
        <h3>Backup</h3>
        <div style="display:flex;flex-wrap:wrap;gap:10px">
          <button type="button" class="btn outline" data-act="export-backup">${ICONS.download} Export</button>
          <button type="button" class="btn outline" data-act="import-backup">${ICONS.upload} Import</button>
          <button type="button" class="btn danger sm" style="margin-left:auto" data-act="confirm-reset">Reset</button>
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
