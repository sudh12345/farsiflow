/**
 * Classical Persian Poets — uncluttered list + detail view.
 * All couplets verified from Ganjoor (ganjoor.net); facts cross-checked against
 * Encyclopaedia Iranica with legends/disputed dates clearly noted.
 * Portraits are verified pre-1900 public-domain / CC0 manuscript artworks.
 */

import { DB } from '../services/curriculum.js';
import { state } from '../state.js';
import { ICONS, esc, safeExternalUrl } from '../ui/helpers.js';
import { openSheet } from '../ui/dialogs.js';

export function showPoetsSheet() {
  const poets = DB.poets || [];
  if (!poets.length) return;
  openSheet(`
    <p class="tr" style="font-size:13.5px">Eight voices that shaped Persian literature. Tap any poet to read verses and listen.</p>
    <div class="poet-list">
      ${poets.map((p) => `
        <button type="button" class="poet-row" data-act="poet-detail" data-poet="${esc(p.id)}">
          <img class="poet-thumb" src="${esc(p.artwork.src)}" alt="Artistic depiction of ${esc(p.name)}" width="52" height="52">
          <span class="poet-row-meta">
            <span class="poet-row-top">
              <strong>${esc(p.name)}</strong>
              <span class="fa" lang="fa" dir="rtl">${esc(p.faName)}</span>
            </span>
            <span class="tr" style="font-size:12px">${esc(p.dates)}</span>
            <span class="poet-tagline">${esc(p.tagline)}</span>
          </span>
        </button>
      `).join('')}
    </div>
    <div class="sheet-actions">
      <button type="button" class="btn outline" data-act="close-sheet">Close</button>
    </div>
  `, { title: 'Classical Poets', ariaLabel: 'Classical Persian poets' });
}

export function showPoetDetailSheet(poetId) {
  const p = (DB.poets || []).find((x) => x.id === poetId);
  if (!p) return;
  const bioUrl = safeExternalUrl(p.sourceUrl);
  openSheet(`
    <div class="poet-hero">
      <img class="poet-portrait" src="${esc(p.artwork.src)}" alt="Artistic depiction of ${esc(p.name)}" width="88" height="88">
      <div style="min-width:0;flex:1">
        <div class="poet-name-row">
          <span class="fa" lang="fa" dir="rtl" style="font-size:22px;color:var(--accent);font-weight:600">${esc(p.faName)}</span>
        </div>
        <div class="tr" style="font-size:13px;margin-top:2px">${esc(p.dates)} · ${esc(p.era)}</div>
        <div class="tr" style="font-size:11.5px;margin-top:4px;opacity:0.9">${esc(p.datesNote)}</div>
      </div>
    </div>

    <div class="poet-art-credit">
      <strong>Artwork:</strong> ${esc(p.artwork.note)}<br>
      ${esc(p.artwork.credit)} (${esc(p.artwork.license)}).
    </div>

    <p class="poet-bio">${esc(p.bio)}</p>

    <div class="poet-sec">
      <h3>Key facts</h3>
      <ul class="poet-bullets">
        ${(p.facts || []).map((f) => `<li>${esc(f)}</li>`).join('')}
      </ul>
    </div>

    <div class="poet-sec">
      <h3>Main works</h3>
      <div class="poet-works">
        ${(p.works || []).map((w) => `<span class="tag">${esc(w)}</span>`).join('')}
      </div>
    </div>

    <div class="poet-sec">
      <h3>Famous verses</h3>
      <div class="poet-couplets">
        ${(p.couplets || []).map((c) => `
          <div class="couplet-card">
            <div class="couplet-top">
              <span class="tr" style="font-size:12px">${esc(c.poemTitle)}</span>
              <div style="display:flex;gap:6px">
                <button type="button" class="audio-btn sm-btn" data-act="say-text" data-fa="${esc(c.fa)}" aria-label="Listen to verse">${ICONS.volume}</button>
                <button type="button" class="audio-btn slow sm-btn" data-act="say-text" data-fa="${esc(c.fa)}" data-slow="1" aria-label="Listen slowly">0.7×</button>
              </div>
            </div>
            <div class="couplet-fa" lang="fa" dir="rtl">
              ${c.fa.split(' / ').map((line) => `<div>${esc(line)}</div>`).join('')}
            </div>
            ${state.set.tr ? `<div class="tr" style="font-size:12.5px;margin-top:6px">${esc(c.tr)}</div>` : ''}
            <div class="couplet-en">${esc(c.en)}</div>
            <a class="poet-source-link" href="${esc(safeExternalUrl(c.sourceUrl))}" target="_blank" rel="noopener noreferrer">Source: ganjoor.net</a>
          </div>
        `).join('')}
      </div>
    </div>

    <div class="poet-meta-link">
      <a class="poet-source-link" href="${esc(bioUrl)}" target="_blank" rel="noopener noreferrer">Historical reference: ${esc(bioUrl.includes('iranica') ? 'Encyclopaedia Iranica' : 'Encyclopaedia Britannica')}</a>
    </div>

    <div class="sheet-actions">
      <button type="button" class="btn outline" data-act="show-poets">${ICONS.arrowLeft} All poets</button>
      <button type="button" class="btn" data-act="close-sheet">Close</button>
    </div>
  `, { title: p.name, ariaLabel: `${p.name} biography and verses` });
}
