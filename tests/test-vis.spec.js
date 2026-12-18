import { test, expect } from '@playwright/test';

function trackErrors(page) {
  const errors = [];
  page.on('pageerror', (error) => errors.push(String(error)));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  return errors;
}

async function waitForGraph(page) {
  await page.waitForFunction(() => {
    const canvas = document.querySelector('.vis canvas');
    if (!(canvas instanceof HTMLCanvasElement) || canvas.width < 2 || canvas.height < 2) return false;
    const ctx = canvas.getContext('2d');
    if (!ctx) return false;
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    const r = data[0];
    const g = data[1];
    const b = data[2];
    for (let i = 0; i < data.length; i += 32 * 4) {
      if (data[i] !== r || data[i + 1] !== g || data[i + 2] !== b) return true;
    }
    return false;
  });
}

// Bubbles are the only small, roughly square marks. Labels and link runs are wider.
async function findPostBubble(page) {
  return readGraphMarks(page, 'post');
}

async function bubblePoints(page) {
  const points = await readGraphMarks(page, 'points');
  return Array.isArray(points) ? points : [];
}

async function readGraphMarks(page, mode) {
  return page.evaluate((mode) => {
    window.dispatchEvent(new Event('scroll'));
    const stage = document.querySelector('[data-entity-graph]');
    const canvas = stage && stage.querySelector('canvas');
    const card = document.querySelector('[data-vis-card]');
    const title = document.querySelector('[data-vis-title]');
    if (!(canvas instanceof HTMLCanvasElement) || !card || !title) return null;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    const rect = canvas.getBoundingClientRect();
    const w = canvas.width;
    const h = canvas.height;
    const img = ctx.getImageData(0, 0, w, h).data;
    const dpr = w / canvas.clientWidth;
    const bg = (2 * w + Math.min(w - 1, 8)) * 4;
    const br = img[bg];
    const bgg = img[bg + 1];
    const bb = img[bg + 2];
    const step = Math.max(2, Math.round(4 * dpr));
    const seen = new Set();
    const points = [];
    const diffAt = (x, y) => {
      const i = (y * w + x) * 4;
      return Math.abs(img[i] - br) + Math.abs(img[i + 1] - bgg) + Math.abs(img[i + 2] - bb);
    };
    for (let y = step; y < h - step; y += step) {
      for (let x = step; x < w - step; x += step) {
        if (diffAt(x, y) < 28) continue;
        const key = ((x / (12 * dpr)) | 0) + ':' + ((y / (12 * dpr)) | 0);
        if (seen.has(key)) continue;
        const rad = Math.round(11 * dpr);
        let minX = x;
        let maxX = x;
        let minY = y;
        let maxY = y;
        let count = 0;
        for (let yy = y - rad; yy <= y + rad; yy += step) {
          if (yy < 0 || yy >= h) continue;
          for (let xx = x - rad; xx <= x + rad; xx += step) {
            if (xx < 0 || xx >= w) continue;
            if (diffAt(xx, yy) < 28) continue;
            count += 1;
            if (xx < minX) minX = xx;
            if (xx > maxX) maxX = xx;
            if (yy < minY) minY = yy;
            if (yy > maxY) maxY = yy;
          }
        }
        const bw = maxX - minX;
        const bh = maxY - minY;
        if (count < 3 || bw > 24 * dpr || bh > 24 * dpr || bw < 3 * dpr || bh < 3 * dpr) continue;
        seen.add(key);
        points.push({ x: (minX + maxX) / 2 / dpr, y: (minY + maxY) / 2 / dpr });
      }
    }
    const cx = canvas.clientWidth / 2;
    const cy = canvas.clientHeight / 2;
    points.sort((a, b) => (a.x - cx) ** 2 + (a.y - cy) ** 2 - ((b.x - cx) ** 2 + (b.y - cy) ** 2));

    const blocked = (x, y) => {
      const pads = [
        { l: 8, r: 16 + 72 + 8, t: rect.height - 16 - 36 - 8, b: rect.height - 8 },
        { l: rect.width - 16 - 36 - 8, r: rect.width - 8, t: rect.height - 16 - 36 - 8, b: rect.height - 8 },
      ];
      return pads.some((pad) => x >= pad.l && x <= pad.r && y >= pad.t && y <= pad.b);
    };

    const found = [];
    for (let i = 0; i < points.length && i < 80; i++) {
      const point = points[i];
      if (blocked(point.x, point.y)) continue;
      const hit = { x: rect.left + point.x, y: rect.top + point.y };
      if (mode === 'points') {
        found.push(hit);
        continue;
      }
      stage.dispatchEvent(new PointerEvent('pointermove', {
        clientX: hit.x,
        clientY: hit.y,
        bubbles: true,
        pointerId: 1,
        pointerType: 'mouse',
        view: window,
      }));
      if (card.hidden || title.hidden || !title.textContent) continue;
      return { x: hit.x, y: hit.y, title: title.textContent };
    }
    return mode === 'points' ? found : null;
  }, mode);
}

async function hoverCompanyHub(page) {
  return page.evaluate(() => {
    const stage = document.querySelector('[data-entity-graph]');
    const canvas = stage && stage.querySelector('canvas');
    const card = document.querySelector('[data-vis-card]');
    const title = document.querySelector('[data-vis-title]');
    const meta = document.querySelector('[data-vis-meta]');
    if (!(canvas instanceof HTMLCanvasElement) || !stage || !card || !title || !meta) return null;
    const rect = canvas.getBoundingClientRect();
    let best = null;
    const step = 12;
    for (let y = 10; y < rect.height - 10; y += step) {
      for (let x = 10; x < rect.width - 10; x += step) {
        stage.dispatchEvent(new PointerEvent('pointermove', {
          clientX: rect.left + x,
          clientY: rect.top + y,
          bubbles: true,
          pointerId: 1,
          pointerType: 'mouse',
          view: window,
        }));
        if (card.hidden || !title.hidden) continue;
        const text = meta.textContent || '';
        const match = text.match(/(\d+)\s*篇文章/);
        if (!match) continue;
        const degree = Number(match[1]);
        if (!best || degree > best.degree) {
          best = { x: rect.left + x, y: rect.top + y, degree, meta: text };
        }
      }
    }
    if (!best) return null;
    stage.dispatchEvent(new PointerEvent('pointermove', {
      clientX: best.x,
      clientY: best.y,
      bubbles: true,
      pointerId: 1,
      pointerType: 'mouse',
      view: window,
    }));
    return best;
  });
}

async function waitForStillCanvas(page, quietMs) {
  const deadline = Date.now() + 12000;
  let last = -1;
  let since = Date.now();
  while (Date.now() < deadline) {
    const count = await page.evaluate(() => window.__visFillCount());
    if (count !== last) {
      last = count;
      since = Date.now();
    } else if (Date.now() - since >= quietMs) {
      return count;
    }
    await page.waitForTimeout(50);
  }
  throw new Error('canvas kept redrawing while the company hub stayed hovered');
}

test.describe('Entity graph', () => {
  test('renders without console or page errors and marks 图谱 active', async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto('/vis');
    await waitForGraph(page);

    await expect(page.locator('a.nav-link[href="/vis"]')).toHaveClass(/active/);
    await expect(page.locator('.nav-link.active')).toHaveText('图谱');
    await expect(page.locator('.vis canvas')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('trailing slashes still mark the current nav link', async ({ page }) => {
    await page.goto('/vis/');
    await expect(page.locator('a.nav-link[href="/vis"]')).toHaveClass(/active/);

    await page.goto('/about/');
    await expect(page.locator('a.nav-link[href="/about"]')).toHaveClass(/active/);
    await expect(page.locator('.nav-link.active')).toHaveText('关于');
  });

  test('zoom buttons update and stop at the limits', async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto('/vis');
    await waitForGraph(page);

    const zoomIn = page.locator('[data-vis-zoom="in"]');
    const zoomOut = page.locator('[data-vis-zoom="out"]');
    await expect(zoomIn).toBeEnabled();
    await expect(zoomOut).toBeEnabled();

    for (let i = 0; i < 16 && (await zoomIn.isEnabled()); i++) await zoomIn.click();
    await expect(zoomIn).toBeDisabled();
    await expect(zoomOut).toBeEnabled();

    for (let i = 0; i < 24 && (await zoomOut.isEnabled()); i++) await zoomOut.click();
    await expect(zoomOut).toBeDisabled();
    await expect(zoomIn).toBeEnabled();
    expect(errors).toEqual([]);
  });

  test('double-click on empty space resets the zoom', async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto('/vis');
    await waitForGraph(page);

    const zoomIn = page.locator('[data-vis-zoom="in"]');
    for (let i = 0; i < 16 && (await zoomIn.isEnabled()); i++) await zoomIn.click();
    await expect(zoomIn).toBeDisabled();

    await page.locator('.vis canvas').dblclick({ position: { x: 4, y: 4 } });
    await expect(zoomIn).toBeEnabled();
    expect(errors).toEqual([]);
  });

  test('theme toggle on the graph switches data-theme', async ({ page }) => {
    await page.goto('/vis');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

    const toggle = page.locator('.vis-theme');
    await expect(toggle).toBeVisible();
    await expect(toggle.locator('.theme-icon-light')).toBeVisible();
    await expect(toggle.locator('.theme-icon-dark')).toBeHidden();

    await toggle.click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(toggle.locator('.theme-icon-dark')).toBeVisible();
    await expect(toggle.locator('.theme-icon-light')).toBeHidden();

    await toggle.click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await expect(toggle.locator('.theme-icon-light')).toBeVisible();
  });

  test('hovering a post shows its card and clicking opens the article', async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto('/vis');
    await waitForGraph(page);

    const hit = await findPostBubble(page);
    expect(hit).not.toBeNull();
    await expect(page.locator('[data-vis-card]')).toBeVisible();
    await expect(page.locator('[data-vis-title]')).toHaveText(hit.title);
    await expect(page.locator('[data-vis-meta]')).not.toBeEmpty();

    await Promise.all([
      page.waitForURL(/\/blog\/[^/]+\/?$/),
      page.mouse.click(hit.x, hit.y),
    ]);
    expect(errors).toEqual([]);
  });

  test('dragging a post and releasing hides the hover card', async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto('/vis');
    await waitForGraph(page);

    const hit = await findPostBubble(page);
    expect(hit).not.toBeNull();
    await expect(page.locator('[data-vis-card]')).toBeVisible();

    await page.mouse.move(hit.x, hit.y);
    await page.mouse.down();
    await page.mouse.move(hit.x + 90, hit.y + 36, { steps: 12 });
    await page.mouse.up();

    await expect(page.locator('[data-vis-card]')).toBeHidden();
    await expect(page).toHaveURL(/\/vis\/?$/);
    expect(errors).toEqual([]);
  });

  test('hovering a company hub stops redrawing once the cluster settles', async ({ page }) => {
    const errors = trackErrors(page);
    await page.addInitScript(() => {
      let fills = 0;
      const fillRect = CanvasRenderingContext2D.prototype.fillRect;
      CanvasRenderingContext2D.prototype.fillRect = function (...args) {
        fills += 1;
        return fillRect.apply(this, args);
      };
      window.__visFillCount = () => fills;
    });
    await page.goto('/vis');
    await waitForGraph(page);

    const hub = await hoverCompanyHub(page);
    expect(hub).not.toBeNull();
    await expect(page.locator('[data-vis-card]')).toBeVisible();
    await expect(page.locator('[data-vis-title]')).toBeHidden();
    await expect(page.locator('[data-vis-meta]')).toContainText('篇文章');

    const settled = await waitForStillCanvas(page, 400);
    await page.waitForTimeout(400);
    expect(await page.evaluate(() => window.__visFillCount())).toBe(settled);

    await expect(page.locator('[data-vis-card]')).toBeVisible();
    await expect(page.locator('[data-vis-title]')).toBeHidden();
    await expect(page.locator('[data-vis-meta]')).toContainText('篇文章');
    expect(errors).toEqual([]);
  });

  test('zoom button animates smoothly and settles without endless redraws', async ({ page }) => {
    const errors = trackErrors(page);
    await page.addInitScript(() => {
      let fills = 0;
      const fillRect = CanvasRenderingContext2D.prototype.fillRect;
      CanvasRenderingContext2D.prototype.fillRect = function (...args) {
        fills += 1;
        return fillRect.apply(this, args);
      };
      window.__visFillCount = () => fills;
    });
    await page.goto('/vis');
    await waitForGraph(page);

    const before = await page.evaluate(() => window.__visFillCount());
    await page.locator('[data-vis-zoom="in"]').click();
    const settled = await waitForStillCanvas(page, 300);
    expect(settled - before).toBeGreaterThan(1);

    await page.waitForTimeout(300);
    expect(await page.evaluate(() => window.__visFillCount())).toBe(settled);
    expect(errors).toEqual([]);
  });

  test('panning stays clamped so the graph cannot be dragged completely off-screen', async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto('/vis');
    await waitForGraph(page);

    const box = await page.locator('.vis canvas').boundingBox();
    expect(box).not.toBeNull();
    // Pan aggressively in one direction from empty corner space several times.
    for (let i = 0; i < 6; i++) {
      await page.mouse.move(box.x + 8, box.y + 8);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width - 8, box.y + box.height - 8, { steps: 6 });
      await page.mouse.up();
    }

    const hasInk = await page.evaluate(() => {
      const canvas = document.querySelector('.vis canvas');
      if (!(canvas instanceof HTMLCanvasElement)) return false;
      const ctx = canvas.getContext('2d');
      if (!ctx) return false;
      const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      const r = data[0];
      const g = data[1];
      const b = data[2];
      for (let i = 0; i < data.length; i += 16 * 4) {
        if (data[i] !== r || data[i + 1] !== g || data[i + 2] !== b) return true;
      }
      return false;
    });
    expect(hasInk).toBe(true);
    expect(errors).toEqual([]);
  });
});

test.describe('Entity graph touch', () => {
  test.use({ hasTouch: true });

  test('first touch tap previews a post and the second opens it', async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto('/vis');
    await waitForGraph(page);

    const points = await bubblePoints(page);
    expect(points.length).toBeGreaterThan(0);

    let preview = null;
    for (let i = 0; i < points.length && i < 12; i++) {
      const point = points[i];
      await page.touchscreen.tap(point.x, point.y);
      const title = page.locator('[data-vis-title]');
      if (!(await page.locator('[data-vis-card]').isVisible())) continue;
      if (!(await title.isVisible())) continue;
      const text = ((await title.textContent()) || '').trim();
      if (!text) continue;
      preview = { ...point, title: text };
      break;
    }
    expect(preview).not.toBeNull();
    await expect(page).toHaveURL(/\/vis\/?$/);
    await expect(page.locator('[data-vis-card]')).toBeVisible();
    await expect(page.locator('[data-vis-title]')).toHaveText(preview.title);

    await Promise.all([
      page.waitForURL(/\/blog\/[^/]+\/?$/),
      page.touchscreen.tap(preview.x, preview.y),
    ]);
    expect(errors).toEqual([]);
  });
});
