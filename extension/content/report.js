'use strict';

const DIAGNOSTIC_ATTRIBUTE = 'data-oryvex-flow-diag';
const MAX_STATE_LENGTH = 80;
const UNSUPPORTED_SUFFIX = '/unsupported-country';

function currentReport() {
  let diagnostic = null;
  try {
    diagnostic = JSON.parse(document.documentElement.getAttribute(DIAGNOSTIC_ATTRIBUTE) || 'null');
  } catch {}

  const UNUSUAL = /we noticed some unusual activity/i;
  const unusual = UNUSUAL.test(document.body?.textContent || '') && UNUSUAL.test(document.body?.innerText || '');

  return {
    generationIssue: unusual ? 'unusual-activity' : null,
    blocked: location.pathname.endsWith(UNSUPPORTED_SUFFIX),
    state: typeof diagnostic?.state === 'string' ? diagnostic.state.slice(0, MAX_STATE_LENGTH) : 'not-loaded',
    applied: diagnostic?.applied > 0,
  };
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (sender.id !== chrome.runtime.id || message?.type !== 'status') return undefined;
  sendResponse(currentReport());
  return undefined;
});

let lastSent = '';
function publish() {
  const report = currentReport();
  const key = JSON.stringify(report);
  if (key === lastSent) return;
  lastSent = key;
  chrome.runtime.sendMessage({ type: 'diagnostic', report }).catch(() => {});
}

new MutationObserver(publish).observe(document.documentElement, {
  attributes: true,
  attributeFilter: [DIAGNOSTIC_ATTRIBUTE],
});
window.navigation?.addEventListener('currententrychange', () => setTimeout(publish, 300));
setInterval(publish, 5000);
publish();
