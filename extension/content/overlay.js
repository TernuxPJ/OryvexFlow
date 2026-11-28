'use strict';

(() => {
  const FONT = 'OryvexGeist';

  const CSS = `
    :host { all: initial; }
    * { box-sizing: border-box; }
    .root {
      font: 13.5px/1.55 "${FONT}", ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif;
      color: #f4f5f8;
      -webkit-font-smoothing: antialiased;
    }
    button { font: inherit; }

    .card {
      position: fixed; z-index: 2147483647; width: min(350px, calc(100vw - 32px));
      padding: 18px 18px 16px; border-radius: 18px;
      background: #0b0d13; border: 1px solid #20232a;
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, .07), 0 26px 50px -24px rgba(0, 0, 0, .92);
      animation: oxCardIn .38s cubic-bezier(.16, 1, .3, 1) backwards;
    }
    .close {
      position: absolute; right: 12px; top: 12px;
      width: 26px; height: 26px; border: 1px solid #20232a; border-radius: 999px;
      background: #12151c; color: #abaeb6; font-size: 16px; line-height: 1; cursor: pointer;
      display: grid; place-items: center;
    }
    .close:hover { background: #1c1f27; color: #f4f5f8; }
    .card h2 { margin: 0 32px 6px 0; font-size: 15px; font-weight: 600; letter-spacing: -.02em; color: #f4f5f8; }
    .card p { margin: 0; color: #abaeb6; font-size: 13px; }
    .card ol { margin: 6px 0 0; padding-left: 18px; color: #abaeb6; font-size: 12.5px; }
    .card li + li { margin-top: 4px; }
    .warn { right: 18px; bottom: 18px; border-color: rgba(245, 174, 57, .35); }
    .warn h2 { color: #f5ae39; }
    .rescue { top: 84px; left: 50%; transform: translateX(-50%); text-align: center; border-color: rgba(55, 142, 255, .45); }
    .rescue h2 { margin: 0 0 6px; }
    .actions { display: flex; gap: 8px; margin-top: 14px; flex-wrap: wrap; }
    .rescue .actions { justify-content: center; }
    .btn {
      height: 36px; padding: 0 16px; border-radius: 999px; border: 1px solid transparent;
      background: #378eff; color: #ffffff; font-weight: 600; font-size: 13px; cursor: pointer;
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, .18), 0 6px 18px -10px rgba(55, 142, 255, .42);
      transition: background-color .18s ease, transform .2s cubic-bezier(.34, 1.45, .64, 1);
    }
    .btn:hover { background: #4ca1ff; }
    .btn:active { transform: scale(.96); }
    .btn:disabled { opacity: .5; cursor: progress; }
    @keyframes oxCardIn { from { opacity: 0; filter: blur(8px); transform: scale(.95); } to { opacity: 1; filter: none; transform: none; } }
    @keyframes oxRescueIn { from { opacity: 0; filter: blur(8px); transform: translateX(-50%) scale(.95); } to { opacity: 1; filter: none; transform: translateX(-50%); } }
    .rescue { animation-name: oxRescueIn; }
  `;

  const host = document.createElement('oryvex-flow-overlay');
  const shadow = host.attachShadow({ mode: 'closed' });
  const style = document.createElement('style');
  style.textContent = CSS;
  const root = document.createElement('div');
  root.className = 'root';
  shadow.append(style, root);

  Promise.all([
    fetch(chrome.runtime.getURL('fonts/Geist-Regular.ttf')).then((r) => r.arrayBuffer()).then((d) => new FontFace(FONT, d, { weight: '400' }).load()),
    fetch(chrome.runtime.getURL('fonts/Geist-SemiBold.ttf')).then((r) => r.arrayBuffer()).then((d) => new FontFace(FONT, d, { weight: '600' }).load()),
  ]).then((faces) => faces.forEach((f) => document.fonts.add(f))).catch(() => {});

  function mount() {
    if (!host.isConnected) document.documentElement.append(host);
  }

  function el(tag, props = {}, children = []) {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children);
    return node;
  }

  function closeButton(onClose) {
    const button = el('button', { className: 'close', type: 'button', textContent: '×' });
    button.setAttribute('aria-label', 'Close');
    button.addEventListener('click', onClose);
    return button;
  }

  let unusualCard = null;
  let unusualDismissed = false;
  function showUnusual() {
    if (unusualCard || unusualDismissed) return;
    unusualCard = el('section', { className: 'card warn', role: 'alert' }, [
      el('h2', { textContent: 'Flow reported unusual activity' }),
      el('ol', {}, [
        el('li', { textContent: 'Wait two or three minutes before retrying. Rapid retries can trigger rate limits.' }),
        el('li', { textContent: 'If you are running an extra proxy or VPN, try disabling it — Oryvex Flow works locally.' }),
        el('li', { textContent: 'Reload the tab once the cooldown clears.' }),
      ]),
    ]);
    unusualCard.append(closeButton(() => { unusualDismissed = true; unusualCard?.remove(); unusualCard = null; }));
    root.append(unusualCard);
  }
  function hideUnusual() {
    unusualCard?.remove();
    unusualCard = null;
    unusualDismissed = false;
  }

  let rescueCard = null;
  function showRescue(enabled) {
    const kind = enabled ? 'miss' : 'off';
    if (rescueCard?.dataset.kind === kind) return;
    rescueCard?.remove();
    const action = el('button', {
      className: 'btn',
      type: 'button',
      textContent: enabled ? 'Reload Flow' : 'Enable Oryvex Flow',
    });
    action.addEventListener('click', async () => {
      action.disabled = true;
      try {
        await chrome.runtime.sendMessage({ type: enabled ? 'reloadFlow' : 'enableFromPage' });
      } catch {
        action.disabled = false;
      }
    });
    rescueCard = el('section', { className: 'card rescue', role: 'status' }, [
      el('h2', { textContent: enabled ? 'Flow did not unlock on this load' : 'Oryvex Flow is turned off' }),
      el('p', { textContent: enabled ? 'Reloading the tab usually applies the availability patch immediately.' : 'Enable Oryvex Flow to open Google Flow.' }),
      el('div', { className: 'actions' }, [action]),
    ]);
    rescueCard.dataset.kind = kind;
    root.append(rescueCard);
  }

  let enabled = true;
  let started = Date.now();
  function update() {
    mount();
    const report = currentReport();
    if (report.generationIssue) showUnusual(); else hideUnusual();

    if (report.blocked && Date.now() - started > 1200) showRescue(enabled);
    else if (!report.blocked) { rescueCard?.remove(); rescueCard = null; }
  }

  chrome.storage.local.get(['enabled']).then((stored) => {
    enabled = stored.enabled !== false;
    update();
  }).catch(update);

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    if (changes.enabled) enabled = changes.enabled.newValue !== false;
    update();
  });

  new MutationObserver(update).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-oryvex-flow-diag'],
  });
  window.navigation?.addEventListener('currententrychange', () => { started = Date.now(); setTimeout(update, 1500); });
  setInterval(update, 3000);
})();
