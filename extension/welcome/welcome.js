'use strict';

function showError(message) {
  const error = document.getElementById('error');
  error.textContent = message;
  error.hidden = !message;
}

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
  } catch (error) {
    showError(error.message);
  }
}

function renderServices() {
  document.getElementById('services').replaceChildren(...Sites.map((site) => {
    const item = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'service' + (site.adapter ? ' service-featured' : '');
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
    desc.textContent = I18n.t(`site_${site.id}`) + (site.note ? ' ' + I18n.t(`siteNote_${site.id}`) : '');
    text.append(name, desc);

    const chip = document.createElement('span');
    chip.className = 'chip' + (site.adapter ? ' chip-on' : '');
    chip.textContent = I18n.t(site.adapter ? 'chipUnlocked' : 'chipDirect');

    button.append(mark, text, chip);
    button.addEventListener('click', () => openSite(site));
    item.append(button);
    return item;
  }));
}

document.getElementById('open').addEventListener('click', () => openSite(Sites[0]));
renderServices();
