/**
 * Accessible modal / bottom sheet controller.
 * Features:
 *   - Saves & restores focus to the opener element on close.
 *   - Marks background containers (#app, #lesson) `inert` while open.
 *   - Traps Tab / Shift+Tab focus cleanly inside the sheet dialog.
 *   - Pinned header/Close button and sticky action footer so long content scrolls internally.
 */

import { $, ICONS, esc, richText } from './helpers.js';

let onSheetCloseCb = null;
let returnFocusEl = null;
let trapHandler = null;
const inertPrev = new Map();

const FOCUSABLE_SEL = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function isSheetOpen() {
  return Boolean($('#active-sheet'));
}

function setBackgroundInert(on) {
  const targets = [$('#app'), $('#lesson')].filter(Boolean);
  if (on) {
    for (const el of targets) {
      if (!inertPrev.has(el)) {
        inertPrev.set(el, el.hasAttribute('inert'));
      }
      el.setAttribute('inert', '');
    }
  } else {
    for (const [el, wasInert] of inertPrev.entries()) {
      if (!wasInert) el.removeAttribute('inert');
    }
    inertPrev.clear();
  }
}

function attachFocusTrap(dialog) {
  detachFocusTrap();
  trapHandler = (e) => {
    if (e.key !== 'Tab') return;
    const focusables = Array.from(dialog.querySelectorAll(FOCUSABLE_SEL))
      .filter((el) => el.offsetParent !== null || el === document.activeElement);
    if (!focusables.length) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (e.shiftKey) {
      if (document.activeElement === first || !dialog.contains(document.activeElement)) {
        e.preventDefault();
        last.focus({ preventScroll: true });
      }
    } else if (document.activeElement === last || !dialog.contains(document.activeElement)) {
      e.preventDefault();
      first.focus({ preventScroll: true });
    }
  };
  document.addEventListener('keydown', trapHandler);
}

function detachFocusTrap() {
  if (trapHandler) {
    document.removeEventListener('keydown', trapHandler);
    trapHandler = null;
  }
}

export function openSheet(html, {
  dismissible = true,
  ariaLabel = 'Details',
  title = null,
  onClose = null,
  preserveReturnFocus = false
} = {}) {
  if (!preserveReturnFocus && !isSheetOpen() && document.activeElement instanceof HTMLElement) {
    returnFocusEl = document.activeElement;
  }
  closeSheet({ silent: true, restoreFocus: false });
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

  if (headerTitleHtml || dismissible) {
    const head = document.createElement('div');
    head.className = 'sheet-head';
    head.innerHTML = `
      <h2 class="sheet-title">${headerTitleHtml || ''}</h2>
      ${dismissible ? `<button type="button" class="sheet-close" data-act="close-sheet" aria-label="Close">${ICONS.x}</button>` : ''}
    `;
    dialog.appendChild(head);
  }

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
  setBackgroundInert(true);
  attachFocusTrap(dialog);

  body.scrollTop = 0;
  requestAnimationFrame(() => {
    body.scrollTop = 0;
  });

  const focusTarget = dialog.querySelector('.sheet-close') || dialog.querySelector(FOCUSABLE_SEL);
  if (focusTarget) setTimeout(() => {
    if (dialog.isConnected) focusTarget.focus({ preventScroll: true });
  }, 40);
}

export function closeSheet({ silent = false, restoreFocus = true } = {}) {
  detachFocusTrap();
  const el = $('#sheet-root');
  if (el) el.innerHTML = '';
  document.body.classList.remove('sheet-open');
  setBackgroundInert(false);

  const cb = onSheetCloseCb;
  onSheetCloseCb = null;

  const target = restoreFocus ? returnFocusEl : null;
  if (restoreFocus) returnFocusEl = null;

  if (!silent && typeof cb === 'function') cb();

  if (target && target.isConnected && typeof target.focus === 'function') {
    requestAnimationFrame(() => {
      try { target.focus({ preventScroll: true }); } catch { /* ignore */ }
    });
  }
}
