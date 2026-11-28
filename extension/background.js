'use strict';

/**
 * Oryvex Flow — Service Worker
 * 100% local, zero external network requests.
 */

const LOCAL_SPEC = Object.freeze({
  v: 1,
  origin: 'https://flow.google.com',
  path: '/_/AiSandboxAngularFrontend/data/batchexecute',
  rpcids: 'cPZSdc',
  tag: 'wrb.fr',
  flagIndex: 30,
  minLength: 32,
});

const PATCH_SCRIPT = {
  id: 'oryvex-flow-patch',
  matches: ['https://flow.google.com/*'],
  js: ['vendor/flow-patch.js'],
  runAt: 'document_start',
  world: 'MAIN',
  persistAcrossSessions: true,
};
const PATCH_IDS = [PATCH_SCRIPT.id];

const FLOW_TAB_FILTER = 'https://flow.google.com/*';
const UNSUPPORTED_SUFFIX = '/unsupported-country';
const KEY_ENABLED = 'enabled';
const LOG_TAG = '[Oryvex Flow]';

const BADGE = {
  ok: { text: 'ON', color: '#51c672' },
  warn: { text: '!', color: '#f5ae39' },
  blocked: { text: '!', color: '#f85452' },
  off: { text: 'OFF', color: '#777a83' },
  none: { text: '', color: '#777a83' },
};

function badgeKind(enabled, report) {
  if (!enabled) return 'off';
  if (!report) return 'none';
  if (report.blocked) return 'blocked';
  if (report.generationIssue) return 'warn';
  if (report.applied) return 'ok';
  if (/^(schema mismatch|Expected one config response|Unexpected frame length)/.test(report.state || '')) return 'warn';
  return 'none';
}

async function setBadge(kind, tabId) {
  const badge = BADGE[kind] || BADGE.none;
  const target = tabId === undefined ? {} : { tabId };
  try {
    await chrome.action.setBadgeBackgroundColor({ ...target, color: badge.color });
    await chrome.action.setBadgeText({ ...target, text: badge.text });
  } catch {
    /* tab closed mid-update */
  }
}

async function isEnabled() {
  try {
    return (await chrome.storage.local.get(KEY_ENABLED))[KEY_ENABLED] !== false;
  } catch {
    return true;
  }
}

let registrationQueue = Promise.resolve();
function serialize(task) {
  const next = registrationQueue.then(task, task);
  registrationQueue = next.catch(() => {});
  return next;
}

async function isPatchRegistered() {
  try {
    const registered = await chrome.scripting.getRegisteredContentScripts({ ids: PATCH_IDS });
    return registered.length > 0;
  } catch {
    return false;
  }
}

function applyRegistration(enabled) {
  return serialize(async () => {
    const registered = await isPatchRegistered();
    if (enabled && !registered) {
      try {
        await chrome.scripting.registerContentScripts([PATCH_SCRIPT]);
      } catch (err) {
        if (!/duplicate/i.test(err.message)) throw err;
      }
    } else if (!enabled && registered) {
      await chrome.scripting.unregisterContentScripts({ ids: PATCH_IDS });
    }
  });
}

async function syncRegistration() {
  let enabled = true;
  try {
    const stored = (await chrome.storage.local.get(KEY_ENABLED))[KEY_ENABLED];
    if (stored === undefined) {
      await chrome.storage.local.set({ [KEY_ENABLED]: true });
    } else {
      enabled = stored !== false;
    }
  } catch {
    /* default on */
  }

  try {
    await applyRegistration(enabled);
  } catch (err) {
    console.error(`${LOG_TAG} could not sync registration:`, err.message);
  }
  await setBadge(enabled ? 'none' : 'off');
  return enabled;
}

async function reloadFlowTabs() {
  let tabs = [];
  try {
    tabs = await chrome.tabs.query({ url: FLOW_TAB_FILTER });
  } catch {
    return 0;
  }

  await Promise.all(
    tabs.map(async (tab) => {
      try {
        const url = new URL(tab.url);
        if (url.pathname.endsWith(UNSUPPORTED_SUFFIX)) {
          url.pathname = url.pathname.slice(0, -UNSUPPORTED_SUFFIX.length) || '/';
          await chrome.tabs.update(tab.id, { url: url.href });
        } else {
          await chrome.tabs.reload(tab.id);
        }
      } catch {
        /* tab closed or navigated away */
      }
    })
  );
  return tabs.length;
}

chrome.runtime.onInstalled.addListener((details) => {
  void (async () => {
    if (details.reason === 'install') {
      try {
        await chrome.storage.local.set({ [KEY_ENABLED]: true });
      } catch {}
    }
    await syncRegistration();
    if (details.reason === 'install') {
      chrome.tabs.create({ url: chrome.runtime.getURL('welcome/welcome.html') }).catch(() => {});
    }
  })();
});

chrome.runtime.onStartup.addListener(() => {
  void syncRegistration();
});

void syncRegistration();

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (sender.id !== chrome.runtime.id) return undefined;

  if (message?.type === 'getSpec') {
    sendResponse({ ok: true, spec: LOCAL_SPEC });
    return false;
  }

  if (message?.type === 'diagnostic' && sender.tab) {
    isEnabled().then((enabled) => setBadge(badgeKind(enabled, message.report), sender.tab.id));
    return undefined;
  }

  if (message?.type === 'enableFromPage' && sender.tab) {
    (async () => {
      await chrome.storage.local.set({ [KEY_ENABLED]: true });
      await applyRegistration(true);
      await setBadge('none');
      sendResponse({ ok: true, reloaded: await reloadFlowTabs() });
    })().catch((err) => sendResponse({ ok: false, error: err.message }));
    return true;
  }

  if (message?.type === 'reloadFlow') {
    reloadFlowTabs()
      .then((reloaded) => sendResponse({ ok: true, reloaded }))
      .catch((err) => sendResponse({ ok: false, error: err.message }));
    return true;
  }

  if (sender.tab) return undefined;

  if (message?.type === 'getState') {
    (async () => {
      const [stored, registered] = await Promise.all([
        chrome.storage.local.get([KEY_ENABLED]),
        isPatchRegistered(),
      ]);
      sendResponse({
        ok: true,
        enabled: stored[KEY_ENABLED] !== false,
        registered,
      });
    })().catch((err) => sendResponse({ ok: false, error: err.message }));
    return true;
  }

  if (message?.type === 'setEnabled') {
    (async () => {
      const enabled = !!message.enabled;
      await chrome.storage.local.set({ [KEY_ENABLED]: enabled });
      await applyRegistration(enabled);
      await setBadge(enabled ? 'none' : 'off');
      const reloaded = await reloadFlowTabs();
      sendResponse({ ok: true, enabled, reloaded });
    })().catch((err) => sendResponse({ ok: false, error: err.message }));
    return true;
  }

  return undefined;
});
