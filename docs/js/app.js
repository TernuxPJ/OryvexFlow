'use strict';

(async () => {
  const dlBtn = document.getElementById('download-latest');
  const metaEl = document.getElementById('release-meta');
  const verEl = document.getElementById('version-badge');
  const repo = 'TernuxPJ/OryvexFlow';

  try {
    const res = await fetch(`https://api.github.com/repos/${repo}/releases/latest`, {
      headers: { Accept: 'application/vnd.github+json' },
    });
    if (!res.ok) throw new Error('no release yet');
    const rel = await res.json();
    const zipAsset = (rel.assets || []).find((a) => a.name.endsWith('.zip'));
    if (zipAsset && dlBtn) {
      dlBtn.href = zipAsset.browser_download_url;
      dlBtn.textContent = `Download ${rel.tag_name}`;
    }
    if (verEl) verEl.textContent = `${rel.tag_name} · 100% Local`;
    if (metaEl) {
      const sizeKb = zipAsset ? `${Math.round(zipAsset.size / 1024)} KB` : '';
      const dateStr = rel.published_at ? new Date(rel.published_at).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' }) : '';
      metaEl.textContent = [rel.tag_name, sizeKb, dateStr].filter(Boolean).join(' · ');
    }
  } catch {
    if (metaEl) metaEl.textContent = 'Check GitHub Releases for the latest package.';
  }
})();
