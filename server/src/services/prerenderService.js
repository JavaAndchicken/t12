import puppeteer from 'puppeteer';
import { existsSync } from 'fs';
import { validateMapboxStyle } from './styleValidationService.js';
import { LRUCache, hashStyle, hashObject } from '../utils/cache.js';

const MAX_POOL_SIZE = 6;
const PAGE_IDLE_TIMEOUT = 120000;
const STYLE_CHANGE_DEBOUNCE = 150;

const validationCache = new LRUCache({
  maxSize: 200,
  maxAge: 10 * 60 * 1000,
  name: 'validation'
});

const pagePool = [];
let browser = null;
let poolStats = {
  totalRequests: 0,
  hitFull: 0,
  hitPartial: 0,
  miss: 0,
  errors: 0
};

async function getBrowser() {
  if (!browser) {
    const executablePath = process.env.PUPPETEER_EXECUTABLE_PATH || findChromePath();
    
    browser = await puppeteer.launch({
      headless: 'new',
      executablePath,
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--disable-gpu',
        '--ignore-certificate-errors',
        '--disk-cache-dir=./.cache/puppeteer',
        '--media-cache-size=104857600'
      ]
    });
    console.log(`[Prerender] Puppeteer browser launched (${executablePath ? 'system Chrome' : 'bundled'})`);
  }
  return browser;
}

function findChromePath() {
  const candidates = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
  ];
  
  for (const p of candidates) {
    if (existsSync(p)) return p;
  }
  return null;
}

async function createPoolPage() {
  const browserInst = await getBrowser();
  const page = await browserInst.newPage();

  page.on('console', (msg) => {
    const type = msg.type();
    if (type === 'error' || type === 'warn') {
      console.log(`[Page:${type}]`, msg.text());
    }
  });

  const pageData = {
    page,
    styleHash: null,
    style: null,
    isBusy: false,
    lastUsed: 0,
    createdAt: Date.now(),
    useCount: 0,
    viewport: { width: 800, height: 600 }
  };

  await setupPageEnvironment(page);

  pagePool.push(pageData);
  console.log(`[Prerender] Page pool: added new page, total=${pagePool.length}`);
  return pageData;
}

async function setupPageEnvironment(page) {
  const baseHtml = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <link href="https://unpkg.com/maplibre-gl@3.6.2/dist/maplibre-gl.css" rel="stylesheet">
  <script src="https://unpkg.com/maplibre-gl@3.6.2/dist/maplibre-gl.js"></script>
  <style>
    html, body { margin: 0; padding: 0; width: 100%; height: 100%; background: #f8f4f0; overflow: hidden; }
    #map { position: absolute; top: 0; left: 0; width: 100%; height: 100%; }
    .maplibregl-ctrl-attrib { display: none !important; }
    .maplibregl-ctrl-logo { display: none !important; }
  </style>
</head>
<body>
  <div id="map"></div>
</body>
</html>`;

  await page.setContent(baseHtml, { waitUntil: 'domcontentloaded' });

  await page.evaluate(() => {
    window.__MAP_READY__ = false;
    window.__MAP_ERRORS__ = [];
    window.__CURRENT_STYLE__ = null;
    window.__RENDER_PROMISE__ = null;
  });
}

async function acquirePage(styleHash, style, viewport) {
  poolStats.totalRequests++;

  const matchingPage = pagePool.find(
    (p) => !p.isBusy && p.styleHash === styleHash
  );
  if (matchingPage) {
    poolStats.hitFull++;
    matchingPage.isBusy = true;
    matchingPage.lastUsed = Date.now();
    matchingPage.useCount++;
    await ensureViewport(matchingPage, viewport);
    return { page: matchingPage, hitType: 'full' };
  }

  const idlePage = pagePool.find((p) => !p.isBusy);
  if (idlePage) {
    poolStats.hitPartial++;
    idlePage.isBusy = true;
    idlePage.lastUsed = Date.now();
    idlePage.useCount++;
    await ensureViewport(idlePage, viewport);
    return { page: idlePage, hitType: 'partial' };
  }

  if (pagePool.length < MAX_POOL_SIZE) {
    poolStats.miss++;
    const newPage = await createPoolPage();
    newPage.isBusy = true;
    newPage.lastUsed = Date.now();
    newPage.useCount++;
    await ensureViewport(newPage, viewport);
    return { page: newPage, hitType: 'cold' };
  }

  return new Promise((resolve) => {
    const checkInterval = setInterval(() => {
      const freePage = pagePool.find((p) => !p.isBusy);
      if (freePage) {
        clearInterval(checkInterval);
        poolStats.hitPartial++;
        freePage.isBusy = true;
        freePage.lastUsed = Date.now();
        freePage.useCount++;
        ensureViewport(freePage, viewport).then(() => {
          resolve({ page: freePage, hitType: 'partial-wait' });
        });
      }
    }, 50);
  });
}

function releasePage(pageData) {
  pageData.isBusy = false;
  pageData.lastUsed = Date.now();
}

async function ensureViewport(pageData, viewport) {
  const { width, height } = viewport;
  if (pageData.viewport.width !== width || pageData.viewport.height !== height) {
    await pageData.page.setViewport({ width, height, deviceScaleFactor: 2 });
    pageData.viewport = { width, height };
  }
}

async function setMapStyle(page, style, tileServerUrl) {
  return page.evaluate(
    (styleObj, tileUrl) => {
      return new Promise((resolve, reject) => {
        try {
          const styleCopy = JSON.parse(JSON.stringify(styleObj));
          
          Object.keys(styleCopy.sources || {}).forEach((key) => {
            const src = styleCopy.sources[key];
            if (src.type === 'vector' && !src.url && !src.tiles) {
              src.tiles = [tileUrl];
            }
          });

          if (!window.__MAP_INSTANCE__) {
            const map = new maplibregl.Map({
              container: 'map',
              style: styleCopy,
              center: [0, 0],
              zoom: 0,
              bearing: 0,
              pitch: 0,
              antialias: true,
              preserveDrawingBuffer: true,
              fadeDuration: 0,
              maxTileCacheSize: 100
            });

            window.__MAP_INSTANCE__ = map;
            window.__MAP_ERRORS__ = [];

            let readyTimer = null;
            const finish = () => {
              if (readyTimer) clearTimeout(readyTimer);
              readyTimer = null;
              window.__MAP_READY__ = true;
              window.__CURRENT_STYLE__ = styleCopy;
              resolve({ success: true, method: 'create' });
            };

            map.once('idle', () => {
              readyTimer = setTimeout(finish, 300);
            });

            map.on('error', (e) => {
              window.__MAP_ERRORS__.push(
                e.error && e.error.message ? e.error.message : String(e)
              );
            });

            setTimeout(finish, 20000);
          } else {
            const map = window.__MAP_INSTANCE__;
            window.__MAP_ERRORS__ = [];
            window.__MAP_READY__ = false;

            let finished = false;
            const finish = () => {
              if (finished) return;
              finished = true;
              window.__MAP_READY__ = true;
              window.__CURRENT_STYLE__ = styleCopy;
              resolve({ success: true, method: 'setStyle' });
            };

            map.once('idle', () => setTimeout(finish, 200));
            map.setStyle(styleCopy, { diff: false });

            setTimeout(finish, 15000);
          }
        } catch (e) {
          reject(e);
        }
      });
    },
    style,
    tileServerUrl
  );
}

async function jumpToViewport(page, viewport) {
  return page.evaluate((vp) => {
    return new Promise((resolve) => {
      const map = window.__MAP_INSTANCE__;
      if (!map) {
        resolve({ success: false, error: 'no map' });
        return;
      }

      let finished = false;
      const finish = () => {
        if (finished) return;
        finished = true;
        resolve({ success: true });
      };

      map.once('idle', () => setTimeout(finish, 150));
      map.jumpTo({
        center: vp.center,
        zoom: vp.zoom,
        bearing: vp.bearing,
        pitch: vp.pitch
      });

      setTimeout(finish, 5000);
    });
  }, viewport);
}

export async function prerenderMap({ style, viewport, tileServerUrl, timeout, format, quality }) {
  const startTime = Date.now();
  const styleHash = hashStyle(style, tileServerUrl);
  let pageData = null;
  let hitType = 'unknown';

  try {
    const cacheKey = styleHash + ':strict-false';
    let validation = validationCache.get(cacheKey);
    if (!validation) {
      validation = validateMapboxStyle(style);
      validationCache.set(cacheKey, validation);
    }

    if (!validation.valid) {
      throw new Error('样式验证失败: ' + validation.errors.map((e) => e.message).join('; '));
    }

    const acquired = await acquirePage(styleHash, style, viewport);
    pageData = acquired.page;
    hitType = acquired.hitType;
    const page = pageData.page;

    if (hitType === 'full') {
      await jumpToViewport(page, viewport);
    } else {
      await setMapStyle(page, style, tileServerUrl);
      pageData.styleHash = styleHash;
      pageData.style = style;
      await jumpToViewport(page, viewport);
    }

    const errors = await page.evaluate(() => window.__MAP_ERRORS__ || []);
    if (errors.length > 0) {
      console.warn('[Prerender] Map warnings:', errors.slice(0, 3));
    }

    const screenshot = await page.screenshot({
      type: format,
      quality: format !== 'png' ? quality : undefined,
      clip: {
        x: 0,
        y: 0,
        width: viewport.width,
        height: viewport.height
      }
    });

    const renderTime = Date.now() - startTime;
    console.log(
      `[Prerender] Rendered in ${renderTime}ms | hit=${hitType} | ${format} ${viewport.width}x${viewport.height}`
    );

    return {
      buffer: screenshot,
      renderTime,
      format,
      size: screenshot.length,
      hitType,
      styleHash
    };
  } catch (err) {
    poolStats.errors++;
    console.error('[Prerender] Error:', err.message);

    if (pageData) {
      try {
        const errorImg = await renderErrorImage(err, viewport.width, viewport.height);
        await pageData.page.setContent(errorImg.html, { waitUntil: 'domcontentloaded' });
        await pageData.page.waitForTimeout(100);
        const screenshot = await pageData.page.screenshot({
          type: format,
          quality: format !== 'png' ? quality : undefined,
          clip: { x: 0, y: 0, width: viewport.width, height: viewport.height }
        });
        return {
          buffer: screenshot,
          renderTime: Date.now() - startTime,
          format,
          size: screenshot.length,
          error: err.message,
          hitType
        };
      } catch (_) {}
    }

    throw err;
  } finally {
    if (pageData) {
      releasePage(pageData);
    }
  }
}

function renderErrorImage(error, width, height) {
  const message = error.message || '渲染出错';
  return {
    html: `<!DOCTYPE html>
<html>
<head>
  <style>
    body {
      margin: 0;
      padding: 0;
      width: ${width}px;
      height: ${height}px;
      display: flex;
      align-items: center;
      justify-content: center;
      background: linear-gradient(135deg, #ff6b6b 0%, #ee5a6f 100%);
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    }
    .error-box {
      background: rgba(255,255,255,0.95);
      border-radius: 12px;
      padding: 32px 40px;
      max-width: ${width - 80}px;
      text-align: center;
      box-shadow: 0 20px 60px rgba(0,0,0,0.3);
    }
    .error-icon { font-size: 48px; margin-bottom: 16px; }
    .error-title { font-size: 20px; font-weight: 700; color: #c0392b; margin-bottom: 12px; }
    .error-msg {
      font-size: 14px; color: #666; line-height: 1.6;
      word-break: break-word; font-family: Consolas, Monaco, monospace;
      background: #f8f8f8; padding: 12px; border-radius: 6px;
    }
  </style>
</head>
<body>
  <div class="error-box">
    <div class="error-icon">⚠️</div>
    <div class="error-title">地图渲染失败</div>
    <div class="error-msg">${message.replace(/['"<>&]/g, (c) => ({
      "'": '&#39;',
      '"': '&quot;',
      '<': '&lt;',
      '>': '&gt;',
      '&': '&amp;'
    }[c]))}</div>
  </div>
</body>
</html>`
  };
}

export function getCacheStats() {
  return {
    validation: validationCache.getStats(),
    pagePool: {
      size: pagePool.length,
      maxSize: MAX_POOL_SIZE,
      busyCount: pagePool.filter((p) => p.isBusy).length,
      totalRequests: poolStats.totalRequests,
      hitFull: poolStats.hitFull,
      hitPartial: poolStats.hitPartial,
      miss: poolStats.miss,
      errors: poolStats.errors,
      hitRate:
        poolStats.totalRequests > 0
          ? (((poolStats.hitFull + poolStats.hitPartial) / poolStats.totalRequests) * 100).toFixed(1) + '%'
          : 'N/A',
      pages: pagePool.map((p, i) => ({
        index: i,
        styleHash: p.styleHash ? p.styleHash.slice(0, 8) + '...' : null,
        isBusy: p.isBusy,
        useCount: p.useCount,
        lastUsedSec: p.lastUsed ? Math.floor((Date.now() - p.lastUsed) / 1000) : null,
        viewport: p.viewport
      }))
    }
  };
}

export function clearAllCaches() {
  validationCache.clear();
  const count = pagePool.length;
  pagePool.forEach((p) => p.page.close().catch(() => {}));
  pagePool.length = 0;
  poolStats = {
    totalRequests: 0,
    hitFull: 0,
    hitPartial: 0,
    miss: 0,
    errors: 0
  };
  return { cleared: true, pagesClosed: count };
}

setInterval(() => {
  const now = Date.now();
  const toRemove = [];

  for (const pageData of pagePool) {
    if (!pageData.isBusy && now - pageData.lastUsed > PAGE_IDLE_TIMEOUT && pagePool.length > 1) {
      toRemove.push(pageData);
    }
  }

  for (const pageData of toRemove) {
    const idx = pagePool.indexOf(pageData);
    if (idx > -1) {
      pagePool.splice(idx, 1);
      pageData.page.close().catch(() => {});
      console.log(`[Prerender] Page pool: evicted idle page, total=${pagePool.length}`);
    }
  }
}, 10000);

process.on('SIGINT', async () => {
  for (const p of pagePool) {
    try {
      await p.page.close();
    } catch (_) {}
  }
  pagePool.length = 0;
  if (browser) {
    await browser.close();
    browser = null;
  }
  process.exit(0);
});
