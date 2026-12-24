chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
// Chrome slows the timers of pages that are not in front. While a case runs in the background, the page asks here for its waits.
chrome.runtime.onMessage.addListener((msg, _sender, send) => {
  if (!msg || typeof msg.zaSleep !== 'number') return false;
  setTimeout(() => send(true), Math.min(msg.zaSleep, 25000));
  return true;
});
