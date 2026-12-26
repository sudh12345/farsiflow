/**
 * Shared UI helpers, crisp stroke SVG icons, sheets, toasts, and text formatters.
 * Feedback tones live in feedback.js and are re-exported here for convenience.
 */

export { playToneOk, playToneBad } from './feedback.js';

export const ICONS = {
  compass: '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/></svg>',
  pen: '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19l7-7 3 3-7 7-3-3z"/><path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z"/><circle cx="11" cy="11" r="2"/></svg>',
  sparkles: '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2z"/></svg>',
  book: '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>',
  sliders: '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/></svg>',
  volume: '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>',
  volumeLg: '<svg class="icon lg" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>',
  turtle: '<svg class="icon sm" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 14"/></svg>',
  check: '<svg class="icon sm" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>',
  x: '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
  search: '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>',
  star: '<svg class="icon sm" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>',
  starFill: '<svg class="icon sm" aria-hidden="true" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.5"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>',
  flame: '<svg class="icon sm" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/></svg>',
  layers: '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>',
  headphones: '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 18v-6a9 9 0 0 1 18 0v6"/><path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z"/></svg>',
  rotate: '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/></svg>',
  arrowRight: '<svg class="icon sm" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>',
  arrowLeft: '<svg class="icon sm" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg>',
  chevronDown: '<svg class="icon sm" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>',
  note: '<svg class="icon sm" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="13" y2="17"/></svg>',
  download: '<svg class="icon sm" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>',
  upload: '<svg class="icon sm" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>',
  filter: '<svg class="icon sm" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/></svg>',
  sun: '<svg class="icon sm" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/></svg>',
  trash: '<svg class="icon sm" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/></svg>'
};

export const $ = (sel, root = document) => root.querySelector(sel);

export const esc = (s) =>
  String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function faSpan(text, cls = '') {
  return `<span class="fa ${cls}" lang="fa" dir="rtl">${esc(text)}</span>`;
}

// Wrap inline Persian/Arabic script runs (incl. ZWNJ and vowel marks) inside English text
const FA_RUN_RE = /([\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF\u200C]+(?:[\s\u060C\u061B\u061F]+[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF\u200C]+)*)/g;
export function richText(text) {
  return esc(text).replace(FA_RUN_RE, '<span class="fa-inline" lang="fa" dir="rtl">$1</span>');
}

export function registerTag(register) {
  if (!register || register === 'neutral') return '';
  const labels = { formal: 'Formal', spoken: 'Spoken', literary: 'Literary' };
  return `<span class="tag ${esc(register)}">${labels[register] || esc(register)}</span>`;
}

export function progressRing(pct, size = 34, stroke = 3.5) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(100, pct));
  const offset = c - (clamped / 100) * c;
  return `<svg class="ring" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-hidden="true">
    <circle class="ring-bg" cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke-width="${stroke}"/>
    <circle class="ring-fg" cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke-width="${stroke}" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${offset.toFixed(1)}"/>
  </svg>`;
}

export function toast(message) {
  const root = $('#toast-root');
  if (!root) return;
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = message;
  root.appendChild(el);
  setTimeout(() => el.remove(), 2900);
}

let onSheetCloseCb = null;

export function isSheetOpen() {
  return Boolean($('#active-sheet'));
}

export function openSheet(html, { dismissible = true, ariaLabel = 'Details', title = null, onClose = null } = {}) {
  closeSheet({ silent: true });
  onSheetCloseCb = onClose;

  const backdrop = document.createElement('div');
  backdrop.className = 'sheet-backdrop';
  backdrop.id = 'active-sheet';

  const dialog = document.createElement('div');
  dialog.className = 'sheet enter';
  dialog.setAttribute('role', 'dialog');
  dialog.setAttribute('aria-modal', 'true');
  dialog.setAttribute('aria-label', ariaLabel);

  const body = document.createElement('div');
  body.className = 'sheet-body';
  body.innerHTML = html;

  // Determine pinned header title without duplicating the top heading inside body
  let headerTitleHtml = '';
  if (title != null) {
    headerTitleHtml = richText(title);
  } else {
    const first = body.firstElementChild;
    if (first && first.tagName === 'H3') {
      headerTitleHtml = first.innerHTML;
      first.remove();
    } else if (ariaLabel) {
      headerTitleHtml = esc(ariaLabel);
    }
  }

  // Always show a pinned header when we have a title or a dismiss button
  if (headerTitleHtml || dismissible) {
    const head = document.createElement('div');
    head.className = 'sheet-head';
    head.innerHTML = `
      <h3 class="sheet-title">${headerTitleHtml || ''}</h3>
      ${dismissible ? `<button type="button" class="sheet-close" data-act="close-sheet" aria-label="Close">${ICONS.x}</button>` : ''}
    `;
    dialog.appendChild(head);
  }

  // Pin .sheet-actions into a sticky footer so Close/Done/action buttons stay reachable
  let foot = null;
  const actionsEl = body.querySelector(':scope > .sheet-actions') || body.querySelector('.sheet-actions');
  if (actionsEl) {
    actionsEl.removeAttribute('style');
    foot = document.createElement('div');
    foot.className = 'sheet-foot';
    foot.appendChild(actionsEl);
  }

  dialog.appendChild(body);
  if (foot) dialog.appendChild(foot);
  backdrop.appendChild(dialog);

  // Prevent background scrolling when dragging backdrop outside the scrollable sheet body
  backdrop.addEventListener('touchmove', (e) => {
    if (!body.contains(e.target)) e.preventDefault();
  }, { passive: false });

  if (dismissible) {
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) closeSheet();
    });
  }

  document.body.classList.add('sheet-open');
  $('#sheet-root').appendChild(backdrop);

  // Guarantee every sheet opens at the very top
  body.scrollTop = 0;
  requestAnimationFrame(() => {
    body.scrollTop = 0;
  });

  // Focus inside the header/body without scrolling the body downward
  const focusTarget = dialog.querySelector('.sheet-close') || dialog.querySelector('button, input, select');
  if (focusTarget) setTimeout(() => focusTarget.focus({ preventScroll: true }), 40);
}

export function closeSheet({ silent = false } = {}) {
  const el = $('#sheet-root');
  if (el) el.innerHTML = '';
  document.body.classList.remove('sheet-open');
  const cb = onSheetCloseCb;
  onSheetCloseCb = null;
  if (!silent && typeof cb === 'function') cb();
}

export function celebratePetals() {
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  const colors = ['#0e7c7b', '#c97b18', '#26408b', '#9e3645', '#2c7a4b'];
  for (let i = 0; i < 24; i++) {
    const p = document.createElement('span');
    p.className = 'petal';
    p.style.left = `${Math.random() * 100}vw`;
    p.style.background = colors[i % colors.length];
    p.style.animationDelay = `${Math.random() * 0.6}s`;
    p.style.animationDuration = `${1.8 + Math.random() * 1.0}s`;
    document.body.appendChild(p);
    setTimeout(() => p.remove(), 3200);
  }
}

/**
 * Scale Persian unit-icon words inside fixed-width tiles (.unit-row-glyph, .hero-fa)
 * by rendered bounding-box width & height so no word ever clips, wraps, or overflows.
 */
export function fitUnitGlyphs(root = document) {
  if (typeof window === 'undefined' || !root?.querySelectorAll) return;
  const tiles = root.querySelectorAll('.unit-row-glyph, .hero-fa');
  for (const tile of tiles) {
    const textEl = tile.querySelector('.glyph-text');
    if (!textEl) continue;
    if (tile.clientWidth <= 0 || tile.clientHeight <= 0) continue;

    textEl.style.fontSize = '';
    const tileStyle = getComputedStyle(tile);
    const padX = (parseFloat(tileStyle.paddingLeft) || 0) + (parseFloat(tileStyle.paddingRight) || 0);
    const padY = (parseFloat(tileStyle.paddingTop) || 0) + (parseFloat(tileStyle.paddingBottom) || 0);
    const availW = Math.max(8, tile.clientWidth - padX - 2);
    const availH = Math.max(8, tile.clientHeight - padY - 1);

    const baseSize = parseFloat(getComputedStyle(textEl).fontSize) || 19;
    let rect = textEl.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) continue;

    let ratio = Math.min(1, availW / rect.width, availH / rect.height);
    if (ratio < 1) {
      let nextSize = Math.floor(baseSize * ratio * 10) / 10;
      textEl.style.fontSize = `${Math.max(8, nextSize)}px`;
      // Second pass handles sub-pixel font rounding after resizing
      rect = textEl.getBoundingClientRect();
      if (rect.width > availW || rect.height > availH) {
        const fix = Math.min(availW / rect.width, availH / rect.height);
        nextSize = Math.floor(nextSize * fix * 10) / 10;
        textEl.style.fontSize = `${Math.max(7.5, nextSize)}px`;
      }
    }
  }
}
