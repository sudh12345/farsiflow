/**
 * Minimal event helpers including ARIA tablist arrow-key roving navigation.
 */

export function handleTablistKeydown(e) {
  const tab = e.target.closest?.('[role="tab"]');
  if (!tab) return false;
  const list = tab.closest('[role="tablist"]');
  if (!list) return false;
  const tabs = Array.from(list.querySelectorAll('[role="tab"]:not([disabled])'));
  const idx = tabs.indexOf(tab);
  if (idx < 0 || tabs.length < 2) return false;

  let nextIdx = -1;
  if (e.key === 'ArrowRight') nextIdx = (idx + 1) % tabs.length;
  else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + tabs.length) % tabs.length;
  else if (e.key === 'Home') nextIdx = 0;
  else if (e.key === 'End') nextIdx = tabs.length - 1;
  if (nextIdx < 0) return false;

  e.preventDefault();
  const target = tabs[nextIdx];
  target.focus();
  target.click();
  return true;
}
