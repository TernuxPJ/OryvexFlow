'use strict';

const FLOW_URL = 'https://flow.google.com/';

const DETAIL = {
  off: { tone: 'closed', key: 'off' },
  idle: { tone: 'open', key: 'idle' },
  applied: { tone: 'open', key: 'applied' },
  armed: { tone: 'wait', key: 'armed' },
  preparing: { tone: 'wait', key: 'preparing' },
  outdated: { tone: 'warn', key: 'outdated', fix: 'outdated' },
  reload: { tone: 'wait', key: 'reload', fix: 'reload' },
  reloaded: { tone: 'open', key: 'reloaded' },
  unregistered: { tone: 'warn', key: 'unregistered', fix: 'unregistered' },
  blocked: { tone: 'warn', key: 'blocked', fix: 'blocked' },
  unusualActivity: { tone: 'warn', key: 'unusualActivity' },
};
const FIX_LABEL = {
  outdated: 'fixOutdated',
  reload: 'fixReload',
  unregistered: 'fixUnregistered',
  blocked: 'fixBlocked',
};

let flowTab = null;

const els = {
  body: document.body,
  headline: document.getElementById('headline'),
  detail: document.getElementById('detail'),
  switch: document.getElementById('switch'),
  fix: document.getElementById('fix'),
  error: document.getElementById('error'),
  unusual: document.getElementById('unusual'),
  services: document.getElementById('services'),
  openFlow: document.getElementById('open-flow'),
};

function renderServices() {
  els.services.replaceChildren(...Sites.filter((site) => !site.adapter).map((site) => {
    const item = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'service';
    button.style.setProperty('--hue', site.hue);

    const mark = document.createElement('span');
    mark.className = 'service-mark';
    mark.setAttribute('aria-hidden', 'true');
    mark.textContent = site.mark;

    const text = document.createElement('span');
    text.className = 'service-text';
    const name = document.createElement('span');
    name.className = 'service-name';
    name.textContent = site.name;
    const desc = document.createElement('span');
    desc.className = 'service-desc';
    desc.textContent = I18n.t(`siteShort_${site.id}`);
    text.append(name, desc);

    button.append(mark, text);
    button.addEventListener('click', () => openSite(site));
    item.append(button);
    return item;
  }));
}

els.openFlow.addEventListener('click', () => openSite(Sites.find((site) => site.adapter)));
document.getElementById('more').addEventListener('toggle', (event) => {
  if (event.target.open) event.target.scrollIntoView({ block: 'start', behavior: 'smooth' });
});

async function openSite(site) {
  showError('');
  try {
    const [existing] = site.match ? await chrome.tabs.query({ url: site.match }) : [];
    if (existing) {
      await chrome.tabs.update(existing.id, { active: true });
      await chrome.windows.update(existing.windowId, { focused: true });
    } else {
      await chrome.tabs.create({ url: site.url });
    }
    window.close();
  } catch (error) {
    showError(error.message);
  }
}

function render(enabled, key) {
  const detail = DETAIL[key] || DETAIL.idle;
  els.headline.textContent = I18n.t(enabled ? 'enabled' : 'disabled');
  els.detail.textContent = I18n.t(detail.key);
  els.body.dataset.tone = detail.tone;
  els.switch.setAttribute('aria-checked', String(enabled));
  els.unusual.hidden = key !== 'unusualActivity';
  els.fix.hidden = !detail.fix;
  els.fix.dataset.fix = detail.fix || '';
  if (detail.fix) els.fix.textContent = I18n.t(FIX_LABEL[detail.fix]);
}

function showError(message) {
  els.error.textContent = message;
  els.error.hidden = !message;
}

function keyFromDiagnostic(report) {
  if (!report) return 'reload';
  if (report.generationIssue === 'unusual-activity') return 'unusualActivity';
  if (report.blocked) return 'blocked';
  if (report.applied) return 'applied';
  const state = report.state || '';
  if (state === 'armed') return 'armed';
  if (state.startsWith('schema mismatch') || state === 'Expected one config response' || state === 'Unexpected frame length') return 'outdated';
  return 'reload';
}

async function activeFlowTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab?.url?.startsWith(FLOW_URL) ? tab : null;
}

async function refresh(override) {
  const state = await chrome.runtime.sendMessage({ type: 'getState' });
  if (!state?.ok) throw new Error(state?.error || I18n.t('stateError'));

  const { enabled, registered } = state;
  if (!enabled) return render(false, 'off');
  if (!registered) return render(true, 'unregistered');
  if (override) return render(true, override);

  flowTab = await activeFlowTab();
  if (!flowTab) return render(true, 'idle');

  try {
    const report = await chrome.tabs.sendMessage(flowTab.id, { type: 'status' });
    render(true, keyFromDiagnostic(report));
  } catch {
    render(true, 'reload');
  }
}

async function setEnabled(next) {
  const result = await chrome.runtime.sendMessage({ type: 'setEnabled', enabled: next });
  if (!result?.ok) throw new Error(result?.error || I18n.t('saveError'));
  return result;
}

els.switch.addEventListener('click', async () => {
  const next = els.switch.getAttribute('aria-checked') !== 'true';
  els.switch.disabled = true;
  showError('');
  render(next, next ? 'idle' : 'off');
  try {
    const result = await setEnabled(next);
    await refresh(next && result.reloaded > 0 ? 'reloaded' : undefined);
  } catch (err) {
    render(!next, !next ? 'idle' : 'off');
    showError(err.message);
  } finally {
    els.switch.disabled = false;
  }
});

els.fix.addEventListener('click', async () => {
  const fix = els.fix.dataset.fix;
  els.fix.disabled = true;
  showError('');
  try {
    if (fix === 'unregistered') {
      const result = await setEnabled(true);
      await refresh(result.reloaded > 0 ? 'reloaded' : undefined);
    } else {
      await chrome.runtime.sendMessage({ type: 'reloadFlow' });
      await refresh('reloaded');
    }
  } catch (err) {
    showError(err.message);
  } finally {
    els.fix.disabled = false;
  }
});

renderServices();
refresh().catch((err) => showError(err.message)).finally(() => { els.switch.disabled = false; });
