'use strict';

(() => {
  const SPEC_MESSAGE = 'oryvex-flow-spec';
  const SPEC_REQUEST = 'oryvex-flow-spec-request';
  const WAKE_RETRY_MS = [150, 300, 600];

  let cached = null;
  let inFlight = null;

  async function askWorker() {
    try {
      const response = await chrome.runtime.sendMessage({ type: 'getSpec' });
      if (response?.ok && response.spec) cached = response.spec;
    } catch {}
    return cached;
  }

  function requestSpec() {
    if (cached) return Promise.resolve(cached);
    if (inFlight) return inFlight;
    inFlight = askWorker().finally(() => { inFlight = null; });
    return inFlight;
  }

  async function resolveSpec() {
    for (let attempt = 0; attempt < WAKE_RETRY_MS.length; attempt++) {
      const spec = await requestSpec();
      if (spec) return spec;
      await new Promise((resolve) => setTimeout(resolve, WAKE_RETRY_MS[attempt]));
    }
    return requestSpec();
  }

  function publish(spec) {
    window.postMessage({ type: SPEC_MESSAGE, spec: spec || null }, location.origin);
  }

  window.addEventListener('message', (event) => {
    if (event.source !== window) return;
    if (event.data?.type !== SPEC_REQUEST) return;
    resolveSpec().then(publish);
  });

  resolveSpec().then(publish);
})();
