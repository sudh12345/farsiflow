/**
 * Script Lab — interactive Persian alphabet studio showing all 33 letters
 * grouped by shape family with contextual forms, connector rules, IPA, and audio.
 */

import { DB } from '../data.js';
import { ICONS, esc, faSpan } from '../ui.js';

let activeChar = 'آ';

export function setActiveChar(ch) {
  activeChar = ch;
}

export function renderScript() {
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

  return `
    <div class="stage-inner enter">
      <div class="page-head">
        <div>
          <h1 class="page-title">Persian Script Lab</h1>
          <p class="page-sub">Tap any letter to inspect its four connected shapes, sound, and joining behavior. Warm amber tiles are the <strong>7 non-connectors</strong> that never join on the left.</p>
        </div>
        <span class="tag spoken">Right-to-Left · 32 + آ</span>
      </div>

      <div class="script-layout">
        <div class="panel" style="margin:0">
          ${groups.map((g) => `
            <div class="script-group-title">${esc(g.name)}</div>
            <div class="letter-grid">
              ${g.items.map((l) => `
                <button class="letter-tile ${l.char === current.char ? 'active' : ''} ${!l.connectsLeft ? 'non-conn' : ''}"
                        data-act="pick-char" data-ch="${esc(l.char)}"
                        aria-label="${esc(l.tr)}">
                  <span class="fa" lang="fa" dir="rtl">${esc(l.char)}</span>
                  <small>${esc(l.tr.split(' ')[0])}</small>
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
              <div class="tr">${esc(current.name)} · ${esc(current.tr)} · <code>${esc(current.ipa)}</code></div>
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

          <div class="note-callout">${esc(current.tip)}</div>

          <div class="example-bar">
            <div>
              <div style="font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:0.06em;color:var(--ink-muted)">Example Word</div>
              <div style="display:flex;align-items:baseline;gap:10px;margin-top:2px">
                ${faSpan(current.example.fa, '')}
                <span class="tr"><strong>${esc(current.example.tr)}</strong> · ${esc(current.example.en)}</span>
              </div>
            </div>
            <div style="display:flex;gap:6px">
              <button class="audio-btn" data-act="say-text" data-fa="${esc(current.example.fa)}" aria-label="Listen to example">${ICONS.volume}</button>
              <button class="audio-btn slow" data-act="say-text" data-fa="${esc(current.example.fa)}" data-slow="1" title="Slow playback">0.7× </button>
            </div>
          </div>
        </aside>
      </div>
    </div>
  `;
}
