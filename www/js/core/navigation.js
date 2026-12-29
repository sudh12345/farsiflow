/**
 * Lightweight route/navigation helpers (hash parsing, sync, scroll memory, document.title).
 */

const TAB_TITLES = Object.freeze({
  learn: 'Journey — FarsiFlow',
  script: 'Script Lab — FarsiFlow',
  studio: 'Studio — FarsiFlow',
  lexicon: 'Lexicon — FarsiFlow',
  settings: 'Settings — FarsiFlow'
});

export function parseHashRoute(hashStr, validTabs) {
  const raw = String(hashStr || '').replace(/^#\/?/, '').trim();
  const [tab, sub] = raw.split('/');
  if (validTabs.has(tab)) {
    return { tab, sub: sub || '' };
  }
  return { tab: 'learn', sub: '' };
}

export function buildHash(tab, { scriptMode = '', lexTab = '' } = {}) {
  if (tab === 'script' && scriptMode) return `#script/${scriptMode}`;
  if (tab === 'lexicon' && lexTab) return `#lexicon/${lexTab}`;
  return `#${tab}`;
}

export function syncHash(target, { push = false } = {}) {
  if (typeof location === 'undefined' || location.hash === target) return;
  try {
    if (push) history.pushState({ hash: target }, '', target);
    else history.replaceState({ hash: target }, '', target);
  } catch {
    location.hash = target;
  }
}

export function updateDocumentTitle(tab) {
  if (typeof document !== 'undefined' && TAB_TITLES[tab]) {
    document.title = TAB_TITLES[tab];
  }
}
