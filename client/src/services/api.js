export async function validateStyle(style, strict = false) {
  const res = await fetch('/api/validate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ style, strict })
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function prerenderStyle({ style, viewport, tileServerUrl, format = 'png', quality = 90, timeout = 30000 }) {
  const res = await fetch('/api/prerender', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ style, viewport, tileServerUrl, format, quality, timeout })
  });
  if (!res.ok) {
    if (res.headers.get('content-type')?.includes('application/json')) {
      const err = await res.json();
      throw new Error(err.error?.message || `HTTP ${res.status}`);
    }
    throw new Error(`HTTP ${res.status}`);
  }
  const blob = await res.blob();
  const renderTime = res.headers.get('X-Render-Time');
  const cacheHit = res.headers.get('X-Cache-Hit');
  const styleHash = res.headers.get('X-Style-Hash');
  const renderError = res.headers.get('X-Render-Error');
  return {
    url: URL.createObjectURL(blob),
    blob,
    renderTime: renderTime ? parseInt(renderTime, 10) : null,
    size: blob.size,
    format,
    cacheHit,
    styleHash,
    renderError: renderError ? decodeURIComponent(renderError) : null
  };
}

export async function getCacheStats() {
  const res = await fetch('/api/cache/stats', { method: 'GET' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function clearCache() {
  const res = await fetch('/api/cache/clear', { method: 'POST' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function healthCheck() {
  try {
    const res = await fetch('/api/health', { method: 'GET' });
    return res.ok;
  } catch (e) {
    return false;
  }
}

export async function diffStyles(styleA, styleB) {
  const res = await fetch('/api/diff/compare', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ styleA, styleB, format: 'structured' })
  });
  if (!res.ok) {
    if (res.headers.get('content-type')?.includes('application/json')) {
      const err = await res.json();
      throw new Error(err.error?.message || `HTTP ${res.status}`);
    }
    throw new Error(`HTTP ${res.status}`);
  }
  return res.json();
}

export async function diffVisual({ styleA, styleB, viewport, tileServerUrl, timeout = 45000, format = 'png' }) {
  const res = await fetch('/api/diff/visual', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ styleA, styleB, viewport, tileServerUrl, timeout, format })
  });
  if (!res.ok) {
    if (res.headers.get('content-type')?.includes('application/json')) {
      const err = await res.json();
      throw new Error(err.error?.message || `HTTP ${res.status}`);
    }
    throw new Error(`HTTP ${res.status}`);
  }
  return res.json();
}
