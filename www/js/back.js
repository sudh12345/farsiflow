/**
 * Pure back-navigation decision helper used by both browser popstate
 * and Capacitor Android @capacitor/app hardware backButton.
 *
 * Returns true if the back event was handled inside the app, or false
 * if the host (Android) may exit.
 */
export function routeBackAction({
  sheetOpen = false,
  lessonOpen = false,
  deckOpen = false,
  activeTab = 'learn',
  closeSheet = () => {},
  requestQuitLesson = () => {},
  closeDeck = () => {},
  goLearn = () => {}
} = {}) {
  if (sheetOpen) {
    closeSheet();
    return true;
  }
  if (lessonOpen) {
    requestQuitLesson();
    return true;
  }
  if (activeTab === 'studio' && deckOpen) {
    closeDeck();
    return true;
  }
  if (activeTab !== 'learn') {
    goLearn();
    return true;
  }
  return false;
}
