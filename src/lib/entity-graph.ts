// One bubble per article, one box per company, springs between an article and
// the companies it covers. Hover shortens those springs; a drag stretches
// them, and letting go sends the node back through the same forces.

export interface GraphPost {
  id: string;
  title: string;
  date: string;
  href: string;
  entities: string[];
}

interface SimNode {
  i: number;
  kind: 'post' | 'entity';
  id: string;
  label: string;
  title: string;
  date: string;
  href: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  w: number;
  h: number;
  mass: number;
  degree: number;
  fixed: boolean;
  near: number[];
  cloud: number;
}

interface SimLink {
  a: number;
  b: number;
}

interface LabelBox {
  index: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Bounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

interface CamTween {
  fromX: number;
  fromY: number;
  fromK: number;
  toX: number;
  toY: number;
  toK: number;
  start: number;
  duration: number;
}

const POST_R = 8;
const RING_GAP = POST_R * 2 + 4;
const LABEL_H = 30;
const LABEL_PAD_X = 12;
const FONT =
  '500 13.5px -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';
// Company boxes collide as if labels were this zoom. Screen labels stay a
// constant size, so this keeps bubbles outside the label at the overview zoom.
const EXPECT_K = 0.9;
const TAU = Math.PI * 2;
const FRAME_PAD = 16;

export function mountEntityGraph(stage: HTMLElement, posts: GraphPost[]): () => void {
  const canvas = stage.querySelector('canvas');
  const card = stage.querySelector<HTMLElement>('[data-vis-card]');
  const cardTitle = stage.querySelector<HTMLElement>('[data-vis-title]');
  const cardMeta = stage.querySelector<HTMLElement>('[data-vis-meta]');
  if (!canvas || !card || !cardTitle || !cardMeta) return () => {};
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) return () => {};

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const nodes = buildNodes(ctx, posts);
  const links = buildLinks(nodes);

  const cam = { x: 0, y: 0, k: 1 };
  let viewW = 0;
  let viewH = 0;
  let dpr = 1;
  let alpha = 1;
  let hoverIndex = -1;
  let dragIndex = -1;
  let panning = false;
  let moved = false;
  let customized = false;
  let running = false;
  let raf = 0;
  let throwX = 0;
  let throwY = 0;
  let lastWorldX = 0;
  let lastWorldY = 0;
  let lastSX = 0;
  let lastSY = 0;
  let downSX = 0;
  let downSY = 0;
  let pinchDist = 0;
  let pinchMidX = 0;
  let pinchMidY = 0;
  let pinched = false;
  let camTween: CamTween | null = null;
  let stillFrames = 0;
  const pointers = new Map<number, { sx: number; sy: number }>();
  let labels: LabelBox[] = [];
  const hot = new Set<number>();
  const stepX = new Float64Array(nodes.length);
  const stepY = new Float64Array(nodes.length);
  const theme = {
    fill: '#e6e9ee',
    stroke: '#202327',
    link: '#c3ccd6',
    accent: '#2563eb',
    label: '#202327',
    bg: '#ffffff',
  };
  let themeSerial = 0;
  let stageLeft = 0;
  let stageTop = 0;
  let cardW = 0;
  let cardH = 0;
  let selectedOnPress = false;
  const postIds: number[] = [];
  const entityIds: number[] = [];
  for (let i = 0; i < nodes.length; i++) {
    if (nodes[i].kind === 'post') postIds.push(i);
    else entityIds.push(i);
  }
  entityIds.sort((a, b) => nodes[b].degree - nodes[a].degree);
  const postGrid = new Map<number, number[]>();
  const entGrid = new Map<number, number[]>();
  const gridPool: number[][] = [];
  const sprites = new Map<string, HTMLCanvasElement>();
  let controlKey = '';
  let controlCache: LabelBox[] = [];

  const zoomInBtn = stage.querySelector<HTMLButtonElement>('[data-vis-zoom="in"]');
  const zoomOutBtn = stage.querySelector<HTMLButtonElement>('[data-vis-zoom="out"]');

  warmup();
  const restX = new Float64Array(nodes.length);
  const restY = new Float64Array(nodes.length);
  for (const n of nodes) {
    restX[n.i] = n.x;
    restY[n.i] = n.y;
    stepX[n.i] = n.x;
    stepY[n.i] = n.y;
  }
  const allBox = bounds(() => true) || { minX: -200, minY: -200, maxX: 200, maxY: 200 };
  const worldCX = (allBox.minX + allBox.maxX) / 2;
  const worldCY = (allBox.minY + allBox.maxY) / 2;
  let worldR = 160;
  for (const n of nodes) {
    const pad = n.kind === 'post' ? n.r : Math.hypot(halfW(n), halfH(n));
    worldR = Math.max(worldR, Math.hypot(n.x - worldCX, n.y - worldCY) + pad);
  }
  readTheme();
  resize();
  if (viewW > 0 && viewH > 0) fitHome(false);
  draw();

  const resizeObserver = new ResizeObserver(() => {
    const prevW = viewW;
    const prevH = viewH;
    camTween = null;
    resize();
    if (viewW === 0 || viewH === 0) return;
    if (!customized || prevW === 0 || prevH === 0) fitHome(false);
    else {
      const clamped = clampCamera(cam.x, cam.y, cam.k);
      cam.x = clamped.x;
      cam.y = clamped.y;
    }
    wake();
  });
  resizeObserver.observe(stage);

  const themeObserver = new MutationObserver(() => {
    readTheme();
    wake();
  });
  themeObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme'],
  });

  zoomInBtn?.addEventListener('click', onZoomClick);
  zoomOutBtn?.addEventListener('click', onZoomClick);
  syncZoomButtons();

  stage.addEventListener('pointerdown', onPointerDown);
  stage.addEventListener('pointermove', onPointerMove);
  stage.addEventListener('pointerup', onPointerUp);
  stage.addEventListener('pointercancel', onPointerUp);
  stage.addEventListener('pointerleave', onPointerLeave);
  stage.addEventListener('wheel', onWheel, { passive: false });
  stage.addEventListener('dblclick', onDoubleClick);
  stage.addEventListener('auxclick', onAuxClick);
  window.addEventListener('pageshow', onPageShow);
  window.addEventListener('resize', onViewport);
  window.addEventListener('scroll', onViewport, true);

  return () => {
    running = false;
    cancelAnimationFrame(raf);
    resizeObserver.disconnect();
    themeObserver.disconnect();
    zoomInBtn?.removeEventListener('click', onZoomClick);
    zoomOutBtn?.removeEventListener('click', onZoomClick);
    stage.removeEventListener('pointerdown', onPointerDown);
    stage.removeEventListener('pointermove', onPointerMove);
    stage.removeEventListener('pointerup', onPointerUp);
    stage.removeEventListener('pointercancel', onPointerUp);
    stage.removeEventListener('pointerleave', onPointerLeave);
    stage.removeEventListener('wheel', onWheel);
    stage.removeEventListener('dblclick', onDoubleClick);
    stage.removeEventListener('auxclick', onAuxClick);
    window.removeEventListener('pageshow', onPageShow);
    window.removeEventListener('resize', onViewport);
    window.removeEventListener('scroll', onViewport, true);
  };

  function readTheme() {
    const style = getComputedStyle(stage);
    theme.fill = paint(style, '--vis-fill', theme.fill);
    theme.stroke = paint(style, '--vis-stroke', theme.stroke);
    theme.link = paint(style, '--vis-link', theme.link);
    theme.accent = paint(style, '--vis-accent', theme.accent);
    theme.label = paint(style, '--vis-label', theme.label);
    theme.bg = style.backgroundColor || theme.bg;
    themeSerial += 1;
    sprites.clear();
  }

  function wake() {
    if (running) return;
    running = true;
    raf = requestAnimationFrame(tick);
  }

  function tick() {
    const dragging = dragIndex >= 0;
    // Keep the hover pull while the cluster is still moving, then stop.
    // A settled hover used to repaint and resimulate every frame.
    if (dragging) alpha = Math.max(alpha, 0.55);
    else if (hoverIndex >= 0 && alpha > 0) alpha = Math.max(alpha, 0.38);
    let energy = 0;
    if (alpha > 0.012) {
      simulate();
      if (dragging) simulate();
      if (hoverIndex < 0 && !dragging) alpha *= reduceMotion ? 0.8 : 0.92;
      // step is the largest squared world displacement this frame. Sleep only
      // after it stays subpixel, so a throw can ease out instead of halting.
      // collide() can park a node on a contact and leave its velocity intact,
      // so a bubble that did not move still counts as energy. Drop that
      // residual before deciding whether the picture has stopped.
      let step = 0;
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        const dx = n.x - stepX[i];
        const dy = n.y - stepY[i];
        const dist = dx * dx + dy * dy;
        if (dist > step) step = dist;
        if (dist < 0.04) {
          n.vx = 0;
          n.vy = 0;
        }
        stepX[i] = n.x;
        stepY[i] = n.y;
      }
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        const speed = n.vx * n.vx + n.vy * n.vy;
        if (speed > energy) energy = speed;
      }
      if (!dragging && step < 0.04) stillFrames += 1;
      else stillFrames = 0;
      // A dense hub keeps alpha high, and collide() shifts nodes without
      // clearing their velocity, so energy can stay above the floor after the
      // picture has already stopped. Either signal is enough to sleep.
      if ((stillFrames >= 8 || energy < 0.004) && !dragging) {
        alpha = 0;
        stillFrames = 0;
        for (let i = 0; i < nodes.length; i++) {
          nodes[i].vx = 0;
          nodes[i].vy = 0;
        }
      }
    }
    if (camTween) {
      const t = Math.min(1, (performance.now() - camTween.start) / camTween.duration);
      const e = 1 - (1 - t) * (1 - t) * (1 - t);
      cam.x = camTween.fromX + (camTween.toX - camTween.fromX) * e;
      cam.y = camTween.fromY + (camTween.toY - camTween.fromY) * e;
      cam.k = camTween.fromK + (camTween.toK - camTween.fromK) * e;
      if (t >= 1) camTween = null;
      syncZoomButtons();
    }
    draw();
    placeCard();
    if (dragging || alpha > 0.012 || camTween) raf = requestAnimationFrame(tick);
    else running = false;
  }

  function warmup() {
    alpha = 1;
    const rounds = reduceMotion ? 30 : 120;
    for (let i = 0; i < rounds; i++) simulate();
    alpha = 0;
    for (const n of nodes) {
      n.vx = 0;
      n.vy = 0;
    }
  }

  function simulate() {
    for (const link of links) {
      const a = nodes[link.a];
      const b = nodes[link.b];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy) || 0.01;
      const ux = dx / dist;
      const uy = dy / dist;
      const focused =
        hoverIndex === link.a || hoverIndex === link.b || dragIndex === link.a || dragIndex === link.b;
      const rest = extent(a, ux, uy) + extent(b, -ux, -uy) + (focused ? 8 : 18);
      const stiff = (focused ? 0.2 : 0.045) * (focused ? Math.max(alpha, 0.72) : alpha);
      const force = (dist - rest) * stiff;
      shove(a, ux * force, uy * force);
      shove(b, -ux * force, -uy * force);
    }

    const damp = reduceMotion ? 0.45 : 0.66;
    for (const n of nodes) {
      if (n.fixed) {
        n.vx = 0;
        n.vy = 0;
        continue;
      }
      n.vx *= damp;
      n.vy *= damp;
      const speed = Math.hypot(n.vx, n.vy);
      if (speed > 20) {
        n.vx = (n.vx / speed) * 20;
        n.vy = (n.vy / speed) * 20;
      }
      n.x += n.vx;
      n.y += n.vy;
    }
    // A single pass leaves contacts unresolved. The leftover shove keeps a
    // hovered hub above the sleep threshold, so resolve the overlaps again.
    for (let pass = 0; pass < 4; pass++) collide();
  }

  function extent(n: SimNode, ux: number, uy: number) {
    if (n.kind === 'post') return n.r;
    const hw = halfW(n);
    const hh = halfH(n);
    const tx = Math.abs(ux) > 1e-4 ? hw / Math.abs(ux) : 1e9;
    const ty = Math.abs(uy) > 1e-4 ? hh / Math.abs(uy) : 1e9;
    return Math.min(tx, ty);
  }

  function shove(n: SimNode, fx: number, fy: number) {
    if (n.fixed) return;
    n.vx += fx / n.mass;
    n.vy += fy / n.mass;
  }

  function collide() {
    const postCell = RING_GAP + 2;
    recycleGrid(postGrid);
    recycleGrid(entGrid);

    for (let p = 0; p < postIds.length; p++) {
      const i = postIds[p];
      const n = nodes[i];
      acquireBucket(postGrid, gridKey(Math.floor(n.x / postCell), Math.floor(n.y / postCell))).push(i);
    }

    for (const [key, bucket] of postGrid) {
      const gx = (key >> 14) - 8192;
      const gy = (key & 16383) - 8192;
      pairPosts(bucket);
      const neighbors = [
        postGrid.get(gridKey(gx + 1, gy)),
        postGrid.get(gridKey(gx, gy + 1)),
        postGrid.get(gridKey(gx + 1, gy + 1)),
        postGrid.get(gridKey(gx - 1, gy + 1)),
      ];
      for (let n = 0; n < neighbors.length; n++) {
        const other = neighbors[n];
        if (!other) continue;
        for (let a = 0; a < bucket.length; a++) {
          for (let b = 0; b < other.length; b++) separatePosts(nodes[bucket[a]], nodes[other[b]]);
        }
      }
    }

    // Articles only touch the company boxes near them. The grid is the same
    // test as checking every pair, without visiting the pairs that cannot overlap.
    const entCell = 48;
    const reach = 3 + POST_R;
    for (let e = 0; e < entityIds.length; e++) {
      const ent = nodes[entityIds[e]];
      const hw = halfW(ent) + reach;
      const hh = halfH(ent) + reach;
      const x0 = Math.floor((ent.x - hw) / entCell);
      const x1 = Math.floor((ent.x + hw) / entCell);
      const y0 = Math.floor((ent.y - hh) / entCell);
      const y1 = Math.floor((ent.y + hh) / entCell);
      for (let gx = x0; gx <= x1; gx++) {
        for (let gy = y0; gy <= y1; gy++) acquireBucket(entGrid, gridKey(gx, gy)).push(ent.i);
      }
    }
    for (let p = 0; p < postIds.length; p++) {
      const post = nodes[postIds[p]];
      const bucket = entGrid.get(gridKey(Math.floor(post.x / entCell), Math.floor(post.y / entCell)));
      if (!bucket) continue;
      for (let b = 0; b < bucket.length; b++) separatePostEntity(post, nodes[bucket[b]]);
    }

    for (let i = 0; i < entityIds.length; i++) {
      for (let j = i + 1; j < entityIds.length; j++) {
        separateEntities(nodes[entityIds[i]], nodes[entityIds[j]]);
      }
    }
  }

  function gridKey(gx: number, gy: number) {
    return ((gx + 8192) << 14) | (gy + 8192);
  }

  function acquireBucket(grid: Map<number, number[]>, key: number) {
    const existing = grid.get(key);
    if (existing) return existing;
    const bucket = gridPool.pop() || [];
    grid.set(key, bucket);
    return bucket;
  }

  function recycleGrid(grid: Map<number, number[]>) {
    for (const bucket of grid.values()) {
      bucket.length = 0;
      gridPool.push(bucket);
    }
    grid.clear();
  }

  function pairPosts(bucket: number[]) {
    for (let i = 0; i < bucket.length; i++) {
      for (let j = i + 1; j < bucket.length; j++) separatePosts(nodes[bucket[i]], nodes[bucket[j]]);
    }
  }

  function separatePosts(a: SimNode, b: SimNode) {
    let dx = b.x - a.x;
    let dy = b.y - a.y;
    const min = a.r + b.r + 2.5;
    let d2 = dx * dx + dy * dy;
    if (d2 >= min * min) return;
    if (d2 < 0.01) {
      const ang = hash01(a.id + b.id) * TAU;
      dx = Math.cos(ang);
      dy = Math.sin(ang);
      d2 = 1;
    }
    const d = Math.sqrt(d2);
    shift(a, b, dx * ((min - d) / d), dy * ((min - d) / d));
  }

  function separateEntities(a: SimNode, b: SimNode) {
    let dx = b.x - a.x;
    let dy = b.y - a.y;
    // Keep each company's bubble cloud intact. Label-only collision lets the
    // large hubs collapse into one knot; the cloud radius is what separates them.
    const min = Math.max((a.cloud + b.cloud) * 1.08 + 20, halfW(a) + halfW(b) + 18);
    let d2 = dx * dx + dy * dy;
    if (d2 >= min * min) return;
    if (d2 < 0.01) {
      const ang = hash01(a.id + b.id) * TAU;
      dx = Math.cos(ang);
      dy = Math.sin(ang);
      d2 = 1;
    }
    const d = Math.sqrt(d2);
    const scale = (min - d) / d;
    shift(a, b, dx * scale, dy * scale);
  }

  function separatePostEntity(post: SimNode, ent: SimNode) {
    const hw = halfW(ent) + 3;
    const hh = halfH(ent) + 3;
    const closestX = clamp(post.x, ent.x - hw, ent.x + hw);
    const closestY = clamp(post.y, ent.y - hh, ent.y + hh);
    const dx = post.x - closestX;
    const dy = post.y - closestY;
    const d2 = dx * dx + dy * dy;
    if (d2 >= post.r * post.r) return;
    if (d2 > 0.04) {
      const d = Math.sqrt(d2);
      const push = post.r - d;
      shift(ent, post, (dx / d) * push, (dy / d) * push);
      return;
    }
    const left = post.x - (ent.x - hw);
    const right = ent.x + hw - post.x;
    const top = post.y - (ent.y - hh);
    const bottom = ent.y + hh - post.y;
    const min = Math.min(left, right, top, bottom);
    if (min === left) shift(ent, post, -(left + post.r), 0);
    else if (min === right) shift(ent, post, right + post.r, 0);
    else if (min === top) shift(ent, post, 0, -(top + post.r));
    else shift(ent, post, 0, bottom + post.r);
  }

  function resize() {
    const rect = stage.getBoundingClientRect();
    stageLeft = rect.left;
    stageTop = rect.top;
    viewW = Math.max(1, rect.width);
    viewH = Math.max(1, rect.height);
    const nextDpr = Math.min(window.devicePixelRatio || 1, 2);
    if (nextDpr !== dpr) {
      dpr = nextDpr;
      sprites.clear();
    }
    const bw = Math.round(viewW * dpr);
    const bh = Math.round(viewH * dpr);
    if (canvas.width !== bw || canvas.height !== bh) {
      canvas.width = bw;
      canvas.height = bh;
    }
  }

  function syncStageOrigin() {
    const rect = stage.getBoundingClientRect();
    stageLeft = rect.left;
    stageTop = rect.top;
  }

  function onViewport() {
    syncStageOrigin();
  }

  function fitHome(animate = false) {
    // Frame the companies that anchor the archive. A fixed degree cutoff
    // drifts as posts accumulate; the top few stay a readable cluster.
    const coreIds = new Set<number>();
    const take = Math.min(4, entityIds.length);
    for (let i = 0; i < take; i++) coreIds.add(entityIds[i]);
    const core =
      take > 0
        ? bounds((n) => {
            if (n.kind === 'entity') return coreIds.has(n.i);
            return n.near.length > 0 && n.near.every((ei) => coreIds.has(ei));
          })
        : null;
    const linked = bounds((n) => n.near.length > 0);
    const box = core || linked;
    if (!box) return;
    const fitted = fitScale(box);
    const minK = viewW > 800 ? 0.72 : 0.42;
    applyFrame(box, clamp(fitted, minK, 1.35), animate);
  }

  function fitScale(box: Bounds) {
    const bw = Math.max(1, box.maxX - box.minX);
    const bh = Math.max(1, box.maxY - box.minY);
    return Math.min((viewW - 36) / bw, (viewH - FRAME_PAD * 2) / bh);
  }

  function applyFrame(box: Bounds, k: number, animate = false) {
    const targetK = clamp(k, 0.28, 1.9);
    const cx = (box.minX + box.maxX) / 2;
    const cy = (box.minY + box.maxY) / 2;
    const targetX = viewW / 2 - cx * targetK;
    const targetY = FRAME_PAD + (viewH - FRAME_PAD * 2) / 2 - cy * targetK;
    moveCamera(targetX, targetY, targetK, animate);
  }

  function clampCamera(x: number, y: number, k: number) {
    if (viewW <= 1 || viewH <= 1) return { x, y };
    // Keep the viewport center within the graph's bounding circle so every
    // outer node can be centered, while diagonal pans never drift into empty corners.
    const wx = (viewW / 2 - x) / k - worldCX;
    const wy = (viewH / 2 - y) / k - worldCY;
    const d = Math.hypot(wx, wy);
    if (d <= worldR) return { x, y };
    const s = worldR / d;
    return {
      x: viewW / 2 - (worldCX + wx * s) * k,
      y: viewH / 2 - (worldCY + wy * s) * k,
    };
  }

  function moveCamera(x: number, y: number, k: number, animate: boolean) {
    const clamped = clampCamera(x, y, k);
    if (!animate || reduceMotion || viewW <= 1 || viewH <= 1) {
      camTween = null;
      cam.x = clamped.x;
      cam.y = clamped.y;
      cam.k = k;
      syncZoomButtons();
      return;
    }
    camTween = {
      fromX: cam.x,
      fromY: cam.y,
      fromK: cam.k,
      toX: clamped.x,
      toY: clamped.y,
      toK: k,
      start: performance.now(),
      duration: 180,
    };
    syncZoomButtons();
    wake();
  }

  function bounds(pred: (n: SimNode) => boolean): Bounds | null {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    let any = false;
    for (const n of nodes) {
      if (!pred(n)) continue;
      any = true;
      const hw = n.kind === 'post' ? n.r : halfW(n);
      const hh = n.kind === 'post' ? n.r : halfH(n);
      minX = Math.min(minX, n.x - hw);
      minY = Math.min(minY, n.y - hh);
      maxX = Math.max(maxX, n.x + hw);
      maxY = Math.max(maxY, n.y + hh);
    }
    if (!any) return null;
    return { minX, minY, maxX, maxY };
  }

  function draw() {
    if (viewW <= 1 || viewH <= 1) return;
    paintFrame(ctx, hoverIndex >= 0 || dragIndex >= 0);
  }

  function paintFrame(g: CanvasRenderingContext2D, focused: boolean) {
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.globalAlpha = 1;
    g.fillStyle = theme.bg;
    g.fillRect(0, 0, viewW, viewH);

    const placed = layoutLabels();
    labels = placed;
    const labelAt = new Array<LabelBox | null>(nodes.length).fill(null);
    for (let i = 0; i < placed.length; i++) labelAt[placed[i].index] = placed[i];

    const focus = focused ? (dragIndex >= 0 ? dragIndex : hoverIndex) : -1;
    const idleLinks = new Path2D();
    const hotLinks = new Path2D();
    const dimLinks = new Path2D();
    for (let i = 0; i < links.length; i++) {
      const link = links[i];
      const post = nodes[link.a].kind === 'post' ? nodes[link.a] : nodes[link.b];
      const ent = nodes[link.a].kind === 'entity' ? nodes[link.a] : nodes[link.b];
      const px = post.x * cam.k + cam.x;
      const py = post.y * cam.k + cam.y;
      const ex = ent.x * cam.k + cam.x;
      const ey = ent.y * cam.k + cam.y;
      if (px < -40 && ex < -40) continue;
      if (py < -40 && ey < -40) continue;
      if (px > viewW + 40 && ex > viewW + 40) continue;
      if (py > viewH + 40 && ey > viewH + 40) continue;
      const dx = ex - px;
      const dy = ey - py;
      const len = Math.hypot(dx, dy) || 1;
      const pr = Math.max(1.7, post.r * cam.k);
      const x1 = px + (dx / len) * pr;
      const y1 = py + (dy / len) * pr;
      const box = labelAt[ent.i];
      let x2 = ex - (dx / len) * 5;
      let y2 = ey - (dy / len) * 5;
      if (box) {
        const edge = rectEdge(box.x + box.w / 2, box.y + box.h / 2, box.w / 2, box.h / 2, x1, y1);
        x2 = edge[0];
        y2 = edge[1];
      }
      const path = !focused ? idleLinks : hot.has(link.a) && hot.has(link.b) ? hotLinks : dimLinks;
      path.moveTo(x1, y1);
      path.lineTo(x2, y2);
    }

    g.lineJoin = 'round';
    g.lineCap = 'butt';
    if (!focused) {
      g.globalAlpha = 0.38;
      g.strokeStyle = theme.link;
      g.lineWidth = 1;
      g.stroke(idleLinks);
    } else {
      g.globalAlpha = 0.04;
      g.strokeStyle = theme.link;
      g.lineWidth = 1;
      g.stroke(dimLinks);
      g.globalAlpha = 0.95;
      g.strokeStyle = theme.accent;
      g.lineWidth = 1.6;
      g.stroke(hotLinks);
    }

    const radius = Math.max(1.7, POST_R * cam.k);
    if (!focused) {
      const idleBubbles = new Path2D();
      let idleBubbleN = 0;
      for (let p = 0; p < postIds.length; p++) {
        const n = nodes[postIds[p]];
        const sx = n.x * cam.k + cam.x;
        const sy = n.y * cam.k + cam.y;
        if (sx < -radius || sy < -radius || sx > viewW + radius || sy > viewH + radius) continue;
        idleBubbles.moveTo(sx + radius, sy);
        idleBubbles.arc(sx, sy, radius, 0, TAU);
        idleBubbleN += 1;
      }
      if (idleBubbleN) fillBubbles(g, idleBubbles, 1, theme.stroke, 1.35);
    } else {
      const hotBubbles = new Path2D();
      const dimBubbles = new Path2D();
      const focusBubble = new Path2D();
      let hotBubbleN = 0;
      let dimBubbleN = 0;
      let focusBubbleN = 0;
      for (let p = 0; p < postIds.length; p++) {
        const i = postIds[p];
        const n = nodes[i];
        const sx = n.x * cam.k + cam.x;
        const sy = n.y * cam.k + cam.y;
        if (sx < -radius || sy < -radius || sx > viewW + radius || sy > viewH + radius) continue;
        const path = i === focus ? focusBubble : hot.has(i) ? hotBubbles : dimBubbles;
        path.moveTo(sx + radius, sy);
        path.arc(sx, sy, radius, 0, TAU);
        if (i === focus) focusBubbleN += 1;
        else if (hot.has(i)) hotBubbleN += 1;
        else dimBubbleN += 1;
      }
      if (dimBubbleN) fillBubbles(g, dimBubbles, 0.13, theme.stroke, 1.35);
      if (hotBubbleN) fillBubbles(g, hotBubbles, 1, theme.accent, 1.35);
      if (focusBubbleN) fillBubbles(g, focusBubble, 1, theme.accent, 2);
    }

    if (!focused) {
      const idleDots = new Path2D();
      let idleDotN = 0;
      for (let e = 0; e < entityIds.length; e++) {
        const i = entityIds[e];
        if (labelAt[i]) continue;
        const n = nodes[i];
        const sx = n.x * cam.k + cam.x;
        const sy = n.y * cam.k + cam.y;
        if (sx < -8 || sy < -8 || sx > viewW + 8 || sy > viewH + 8) continue;
        traceRoundRect(idleDots, sx - 4, sy - 4, 8, 8, 2);
        idleDotN += 1;
      }
      if (idleDotN) fillDots(g, idleDots, 1, theme.stroke);
    } else {
      const hotDots = new Path2D();
      const dimDots = new Path2D();
      let hotDotN = 0;
      let dimDotN = 0;
      for (let e = 0; e < entityIds.length; e++) {
        const i = entityIds[e];
        if (labelAt[i]) continue;
        const n = nodes[i];
        const sx = n.x * cam.k + cam.x;
        const sy = n.y * cam.k + cam.y;
        if (sx < -8 || sy < -8 || sx > viewW + 8 || sy > viewH + 8) continue;
        const path = hot.has(i) ? hotDots : dimDots;
        traceRoundRect(path, sx - 4, sy - 4, 8, 8, 2);
        if (hot.has(i)) hotDotN += 1;
        else dimDotN += 1;
      }
      if (dimDotN) fillDots(g, dimDots, 0.2, theme.stroke);
      if (hotDotN) fillDots(g, hotDots, 1, theme.accent);
    }

    paintLabels(g, placed, focused);
    g.globalAlpha = 1;
  }

  function fillBubbles(g: CanvasRenderingContext2D, path: Path2D, alpha: number, stroke: string, width: number) {
    g.globalAlpha = alpha;
    g.fillStyle = theme.fill;
    g.fill(path);
    g.lineWidth = width;
    g.strokeStyle = stroke;
    g.stroke(path);
  }

  function fillDots(g: CanvasRenderingContext2D, path: Path2D, alpha: number, stroke: string) {
    g.globalAlpha = alpha;
    g.fillStyle = theme.fill;
    g.fill(path);
    g.lineWidth = 1.25;
    g.strokeStyle = stroke;
    g.stroke(path);
  }

  function paintLabels(g: CanvasRenderingContext2D, placed: LabelBox[], focused: boolean) {
    const focus = focused ? (dragIndex >= 0 ? dragIndex : hoverIndex) : -1;
    const pad = 3;
    g.globalAlpha = 1;
    for (let i = 0; i < placed.length; i++) {
      const box = placed[i];
      const mode = !focused ? 'plain' : box.index === focus ? 'focus' : hot.has(box.index) ? 'hot' : 'dim';
      const sprite = labelSprite(box.index, mode);
      const n = nodes[box.index];
      g.drawImage(sprite, box.x - pad, box.y - pad, n.w + pad * 2, n.h + pad * 2);
    }
  }

  function labelSprite(index: number, mode: 'plain' | 'dim' | 'hot' | 'focus') {
    const key = index + mode + themeSerial + ':' + dpr;
    const cached = sprites.get(key);
    if (cached) return cached;
    const n = nodes[index];
    const pad = 3;
    const w = n.w + pad * 2;
    const h = n.h + pad * 2;
    const sprite = document.createElement('canvas');
    sprite.width = Math.max(1, Math.ceil(w * dpr));
    sprite.height = Math.max(1, Math.ceil(h * dpr));
    const g = sprite.getContext('2d');
    if (!g) return sprite;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.font = FONT;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.beginPath();
    traceRoundRect(g, pad, pad, n.w, n.h, 6);
    const accent = mode === 'hot' || mode === 'focus';
    g.globalAlpha = mode === 'dim' ? 0.16 : 1;
    g.fillStyle = theme.fill;
    g.fill();
    g.lineWidth = mode === 'focus' ? 2 : 1.5;
    g.strokeStyle = accent ? theme.accent : theme.stroke;
    g.stroke();
    g.globalAlpha = mode === 'dim' ? 0.28 : 1;
    g.fillStyle = theme.label;
    g.fillText(n.label, pad + n.w / 2, pad + n.h / 2 + 0.5);
    sprites.set(key, sprite);
    return sprite;
  }

  function layoutLabels(): LabelBox[] {
    const placed: LabelBox[] = [];
    const obstacles = controlBoxes();
    // entityIds is already degree-descending. Hot labels go first so they
    // win overlaps, without sorting a fresh copy every frame.
    for (let pass = 0; pass < 2; pass++) {
      const wantHot = pass === 0;
      for (let e = 0; e < entityIds.length; e++) {
        const index = entityIds[e];
        if (hot.has(index) !== wantHot) continue;
        const n = nodes[index];
        const sx = n.x * cam.k + cam.x;
        const sy = n.y * cam.k + cam.y;
        const box = { index, x: sx - n.w / 2, y: sy - n.h / 2, w: n.w, h: n.h };
        const offscreen = box.x < 8 || box.y < 8 || box.x + box.w > viewW - 8 || box.y + box.h > viewH - 8;
        let covered = false;
        for (let o = 0; o < obstacles.length; o++) {
          if (overlaps(box, obstacles[o], 6)) {
            covered = true;
            break;
          }
        }
        if ((offscreen || covered) && !wantHot) continue;
        let blocked = false;
        for (let i = 0; i < placed.length; i++) {
          if (overlaps(box, placed[i], 8)) {
            blocked = true;
            break;
          }
        }
        if (blocked && !wantHot) continue;
        if (blocked) {
          for (let i = placed.length - 1; i >= 0; i--) {
            if (overlaps(box, placed[i], 4)) placed.splice(i, 1);
          }
        }
        placed.push(box);
      }
    }
    return placed;
  }

  function screenOf(n: SimNode): [number, number] {
    return [n.x * cam.k + cam.x, n.y * cam.k + cam.y];
  }

  function hit(sx: number, sy: number, wx: number, wy: number) {
    for (let i = labels.length - 1; i >= 0; i--) {
      const box = labels[i];
      if (sx >= box.x && sx <= box.x + box.w && sy >= box.y && sy <= box.y + box.h) return box.index;
    }
    let best = -1;
    let bestD = Infinity;
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      if (n.kind !== 'post') continue;
      const dx = wx - n.x;
      const dy = wy - n.y;
      const d2 = dx * dx + dy * dy;
      if (d2 <= n.r * n.r && d2 < bestD) {
        best = i;
        bestD = d2;
      }
    }
    if (best >= 0) return best;
    const anchor = 14 / cam.k;
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      if (n.kind !== 'entity') continue;
      const dx = wx - n.x;
      const dy = wy - n.y;
      if (dx * dx + dy * dy <= anchor * anchor) return i;
    }
    return -1;
  }

  function onPointerDown(event: PointerEvent) {
    if (event.target instanceof Element && event.target.closest('.vis-zoom, .vis-theme')) return;
    if (event.pointerType === 'mouse' && event.button === 1) {
      event.preventDefault();
      syncStageOrigin();
      const p = locate(event);
      const index = hit(p.sx, p.sy, p.x, p.y);
      if (index >= 0 && nodes[index].kind === 'post') window.open(nodes[index].href, '_blank', 'noopener');
      return;
    }
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    syncStageOrigin();
    const p = locate(event);
    pointers.set(event.pointerId, { sx: p.sx, sy: p.sy });
    stage.setPointerCapture(event.pointerId);
    downSX = p.sx;
    downSY = p.sy;
    moved = false;
    if (pointers.size >= 2) {
      if (dragIndex >= 0) {
        nodes[dragIndex].fixed = false;
        dragIndex = -1;
      }
      camTween = null;
      panning = false;
      pinched = true;
      pinchDist = pointerSpan();
      const mid = pointerMid();
      pinchMidX = mid.sx;
      pinchMidY = mid.sy;
      return;
    }
    const index = hit(p.sx, p.sy, p.x, p.y);
    if (index >= 0) {
      camTween = null;
      selectedOnPress = hoverIndex === index;
      dragIndex = index;
      nodes[index].fixed = true;
      nodes[index].vx = 0;
      nodes[index].vy = 0;
      lastWorldX = p.x;
      lastWorldY = p.y;
      throwX = 0;
      throwY = 0;
      setHover(index);
    } else {
      camTween = null;
      selectedOnPress = false;
      panning = true;
      lastSX = p.sx;
      lastSY = p.sy;
      setHover(-1);
    }
    updateCursor();
    wake();
  }

  function onPointerMove(event: PointerEvent) {
    const p = locate(event);
    if (pointers.has(event.pointerId)) pointers.set(event.pointerId, { sx: p.sx, sy: p.sy });
    if (pointers.size >= 2 && pinchDist > 0) {
      const span = pointerSpan();
      const mid = pointerMid();
      cam.x += mid.sx - pinchMidX;
      cam.y += mid.sy - pinchMidY;
      if (span > 0) zoomAt(mid.sx, mid.sy, span / pinchDist);
      else {
        const clamped = clampCamera(cam.x, cam.y, cam.k);
        cam.x = clamped.x;
        cam.y = clamped.y;
      }
      pinchDist = span;
      pinchMidX = mid.sx;
      pinchMidY = mid.sy;
      customized = true;
      wake();
      return;
    }
    if (dragIndex >= 0) {
      const n = nodes[dragIndex];
      if (Math.hypot(p.sx - downSX, p.sy - downSY) > 4) moved = true;
      throwX = p.x - lastWorldX;
      throwY = p.y - lastWorldY;
      lastWorldX = p.x;
      lastWorldY = p.y;
      n.x = p.x;
      n.y = p.y;
      updateCursor();
      wake();
      return;
    }
    if (panning) {
      if (Math.hypot(p.sx - downSX, p.sy - downSY) > 4) {
        moved = true;
        customized = true;
      }
      const clamped = clampCamera(cam.x + (p.sx - lastSX), cam.y + (p.sy - lastSY), cam.k);
      cam.x = clamped.x;
      cam.y = clamped.y;
      lastSX = p.sx;
      lastSY = p.sy;
      updateCursor();
      wake();
      return;
    }
    setHover(hit(p.sx, p.sy, p.x, p.y));
    updateCursor();
  }

  function onPointerUp(event: PointerEvent) {
    const wasDrag = dragIndex;
    const didMove = moved;
    releasePointer(event.pointerId);
    pointers.delete(event.pointerId);
    if (pointers.size < 2) pinchDist = 0;
    if (wasDrag >= 0) {
      const n = nodes[wasDrag];
      if (!didMove && !pinched && n.kind === 'post' && shouldOpenPost(event)) {
        const href = n.href;
        const newTab = event.metaKey || event.ctrlKey || event.shiftKey;
        dragIndex = -1;
        // A modifier click opens another tab and the pointer is still over
        // this post. Unpinning it here lets the bubble slide away under the cursor.
        n.fixed = newTab ? hoverIndex === wasDrag : false;
        n.vx = 0;
        n.vy = 0;
        panning = false;
        if (pointers.size === 0) pinched = false;
        updateCursor();
        if (newTab) {
          window.open(href, '_blank', 'noopener');
          wake();
        } else {
          window.location.assign(href);
        }
        return;
      }
      if (didMove) {
        // Hover was set on pointerdown and never updated during the drag, so
        // comparing it to wasDrag used to pin every release and skip the throw.
        n.fixed = false;
        n.vx = clamp(throwX * 0.85, -24, 24);
        n.vy = clamp(throwY * 0.85, -24, 24);
        dragIndex = -1;
        setHover(-1);
        alpha = Math.max(alpha, 0.6);
      } else {
        // A click, or the first touch tap, only previews. Keep the node pinned
        // under the pointer instead of throwing it.
        dragIndex = -1;
        n.fixed = hoverIndex === wasDrag;
        n.vx = 0;
        n.vy = 0;
      }
    }
    panning = false;
    if (pointers.size === 0) pinched = false;
    updateCursor();
    wake();
  }

  function shouldOpenPost(event: PointerEvent) {
    if (event.pointerType !== 'touch') return true;
    // The first tap only previews. pointerdown already moved hover onto this
    // bubble, so use the selection from before the press.
    return selectedOnPress || event.metaKey || event.ctrlKey || event.shiftKey;
  }

  function onAuxClick(event: MouseEvent) {
    if (event.button === 1) event.preventDefault();
  }

  function onPageShow(event: PageTransitionEvent) {
    if (!event.persisted) return;
    settle();
  }

  function releasePointer(pointerId: number) {
    if (stage.hasPointerCapture(pointerId)) stage.releasePointerCapture(pointerId);
  }

  function settle() {
    for (const pointerId of pointers.keys()) releasePointer(pointerId);
    pointers.clear();
    dragIndex = -1;
    hoverIndex = -1;
    panning = false;
    moved = false;
    pinched = false;
    pinchDist = 0;
    camTween = null;
    throwX = 0;
    throwY = 0;
    alpha = 0;
    hot.clear();
    card.hidden = true;
    customized = false;
    running = false;
    cancelAnimationFrame(raf);
    for (const n of nodes) {
      n.fixed = false;
      n.vx = 0;
      n.vy = 0;
      n.x = restX[n.i];
      n.y = restY[n.i];
    }
    resize();
    if (viewW > 0 && viewH > 0) fitHome();
    stage.style.cursor = 'default';
    draw();
  }

  function onPointerLeave(event: PointerEvent) {
    if (event.pointerType === 'touch') return;
    if (dragIndex >= 0 || panning || pointers.size > 0) return;
    setHover(-1);
    updateCursor();
  }

  function onWheel(event: WheelEvent) {
    event.preventDefault();
    camTween = null;
    syncStageOrigin();
    const p = locate(event);
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? viewH : 1;
    zoomAt(p.sx, p.sy, Math.exp(-event.deltaY * unit * 0.00115));
    customized = true;
    wake();
  }

  function onDoubleClick(event: MouseEvent) {
    if (event.target instanceof Element && event.target.closest('.vis-zoom, .vis-theme')) return;
    const p = locate(event);
    if (hit(p.sx, p.sy, p.x, p.y) >= 0) return;
    customized = false;
    fitHome(true);
    wake();
  }

  function zoomAt(sx: number, sy: number, factor: number, animate = false) {
    const baseK = animate && camTween ? camTween.toK : cam.k;
    const baseX = animate && camTween ? camTween.toX : cam.x;
    const baseY = animate && camTween ? camTween.toY : cam.y;
    const next = clamp(baseK * factor, 0.22, 3.2);
    const wx = (sx - baseX) / baseK;
    const wy = (sy - baseY) / baseK;
    moveCamera(sx - wx * next, sy - wy * next, next, animate);
  }

  function onZoomClick(event: MouseEvent) {
    const btn = event.currentTarget;
    if (!(btn instanceof HTMLButtonElement) || btn.disabled) return;
    zoomAt(viewW / 2, viewH / 2, btn.dataset.visZoom === 'in' ? 1.28 : 1 / 1.28, true);
    customized = true;
    wake();
  }

  function syncZoomButtons() {
    const targetK = camTween ? camTween.toK : cam.k;
    if (zoomInBtn) zoomInBtn.disabled = targetK >= 3.2 - 0.01;
    if (zoomOutBtn) zoomOutBtn.disabled = targetK <= 0.22 + 0.01;
  }

  function controlBoxes(): LabelBox[] {
    const key = viewW + 'x' + viewH + '@' + stageLeft + ',' + stageTop;
    if (controlKey === key) return controlCache;
    const next: LabelBox[] = [];
    const zoom = stage.querySelector('.vis-zoom');
    const themeBtn = stage.querySelector('.vis-theme');
    if (zoom) next.push(controlBox(zoom));
    if (themeBtn) next.push(controlBox(themeBtn));
    controlCache = next;
    controlKey = key;
    return controlCache;
  }

  function controlBox(el: Element): LabelBox {
    const box = el.getBoundingClientRect();
    return {
      index: -1,
      x: box.left - stageLeft,
      y: box.top - stageTop,
      w: box.width,
      h: box.height,
    };
  }

  function setHover(index: number) {
    if (index === hoverIndex) return;
    if (hoverIndex >= 0 && hoverIndex !== dragIndex) nodes[hoverIndex].fixed = false;
    hoverIndex = index;
    if (index >= 0 && dragIndex < 0) {
      nodes[index].fixed = true;
      nodes[index].vx = 0;
      nodes[index].vy = 0;
    }
    markHot(index);
    fillCard();
    // Leaving a settled bubble has alpha at 0. Kick the springs so it returns.
    alpha = Math.max(alpha, index >= 0 ? 0.42 : 0.5);
    wake();
  }

  function markHot(index: number) {
    hot.clear();
    if (index < 0) return;
    hot.add(index);
    const n = nodes[index];
    for (const other of n.near) {
      hot.add(other);
      if (n.kind === 'entity') {
        for (const ent of nodes[other].near) hot.add(ent);
      }
    }
  }

  function fillCard() {
    if (hoverIndex < 0) {
      card.hidden = true;
      return;
    }
    const n = nodes[hoverIndex];
    card.hidden = false;
    if (n.kind === 'entity') {
      cardTitle.hidden = true;
      cardTitle.textContent = '';
      cardMeta.textContent = `${n.label} · ${n.degree} 篇文章`;
    } else {
      cardTitle.hidden = false;
      cardTitle.textContent = n.title;
      cardMeta.textContent = n.date;
    }
    cardW = card.offsetWidth;
    cardH = card.offsetHeight;
  }

  function placeCard() {
    if (card.hidden || hoverIndex < 0) return;
    const n = nodes[hoverIndex];
    const [sx, sy] = screenOf(n);
    let label: LabelBox | undefined;
    for (let i = 0; i < labels.length; i++) {
      if (labels[i].index === hoverIndex) {
        label = labels[i];
        break;
      }
    }
    const cw = cardW;
    const ch = cardH;
    let left = label ? label.x + label.w + 14 : sx + Math.max(1.7, n.r * cam.k) + 14;
    let top = label ? label.y + (label.h - ch) / 2 : sy - ch / 2;
    if (left + cw > viewW - 10) left = (label ? label.x : sx) - cw - 12;
    card.style.left = `${clamp(left, 10, Math.max(10, viewW - cw - 10))}px`;
    card.style.top = `${clamp(top, 10, Math.max(10, viewH - ch - 10))}px`;
  }

  function updateCursor() {
    if (dragIndex >= 0 || panning) stage.style.cursor = 'grabbing';
    else if (hoverIndex >= 0) stage.style.cursor = nodes[hoverIndex].kind === 'post' ? 'pointer' : 'grab';
    else stage.style.cursor = 'default';
  }

  function locate(event: { clientX: number; clientY: number }) {
    const sx = event.clientX - stageLeft;
    const sy = event.clientY - stageTop;
    return { sx, sy, x: (sx - cam.x) / cam.k, y: (sy - cam.y) / cam.k };
  }

  function pointerSpan() {
    const pair = pointerPair();
    return pair ? Math.hypot(pair.ax - pair.bx, pair.ay - pair.by) : 0;
  }

  function pointerMid() {
    const pair = pointerPair();
    if (!pair) return { sx: viewW / 2, sy: viewH / 2 };
    return { sx: (pair.ax + pair.bx) / 2, sy: (pair.ay + pair.by) / 2 };
  }

  function pointerPair() {
    let ax = 0;
    let ay = 0;
    let bx = 0;
    let by = 0;
    let n = 0;
    for (const p of pointers.values()) {
      if (n === 0) {
        ax = p.sx;
        ay = p.sy;
        n = 1;
      } else {
        bx = p.sx;
        by = p.sy;
        n = 2;
        break;
      }
    }
    if (n < 2) return null;
    return { ax, ay, bx, by };
  }
}

function buildNodes(ctx: CanvasRenderingContext2D, posts: GraphPost[]): SimNode[] {
  ctx.font = FONT;
  const sorted = [...posts].sort((a, b) => a.id.localeCompare(b.id));
  const entities: SimNode[] = [];
  const byName = new Map<string, number>();

  for (const post of sorted) {
    for (const name of post.entities) {
      if (byName.has(name)) continue;
      const size = measureLabel(ctx, name);
      byName.set(name, entities.length);
      entities.push(blankNode('entity', name, name, '', '', size.w, size.h));
    }
  }

  const postNodes = sorted.map((post) =>
    blankNode('post', post.id, post.title, post.title, post.date, POST_R * 2, POST_R * 2),
  );
  for (let i = 0; i < sorted.length; i++) postNodes[i].href = sorted[i].href;

  const nodes = entities.concat(postNodes);
  nodes.forEach((n, i) => {
    n.i = i;
  });

  const postOffset = entities.length;
  sorted.forEach((post, i) => {
    const pi = postOffset + i;
    for (const name of post.entities) {
      const ei = byName.get(name);
      if (ei == null) continue;
      nodes[pi].near.push(ei);
      nodes[ei].near.push(pi);
    }
  });

  for (const n of nodes) {
    n.degree = n.near.length;
    n.mass = n.kind === 'entity' ? 2.4 + n.degree * 0.09 : 1;
  }

  place(nodes, entities.length);
  return nodes;
}

function blankNode(
  kind: 'post' | 'entity',
  id: string,
  label: string,
  title: string,
  date: string,
  w: number,
  h: number,
): SimNode {
  return {
    i: -1,
    kind,
    id,
    label,
    title,
    date,
    href: '',
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    r: kind === 'post' ? POST_R : 0,
    w,
    h,
    mass: 1,
    degree: 0,
    fixed: false,
    near: [],
    cloud: 0,
  };
}

function measureLabel(ctx: CanvasRenderingContext2D, name: string) {
  return { w: Math.max(52, Math.ceil(ctx.measureText(name).width + LABEL_PAD_X * 2)), h: LABEL_H };
}

function place(nodes: SimNode[], entityCount: number) {
  const entities = nodes.slice(0, entityCount);
  const groups = new Map<number, SimNode[]>();
  const bridges: SimNode[] = [];
  const isolates: SimNode[] = [];

  for (let i = entityCount; i < nodes.length; i++) {
    const post = nodes[i];
    if (post.near.length === 0) isolates.push(post);
    else if (post.near.length === 1) {
      const ei = post.near[0];
      const group = groups.get(ei);
      if (group) group.push(post);
      else groups.set(ei, [post]);
    } else bridges.push(post);
  }

  for (const entity of entities) {
    const group = groups.get(entity.i) || [];
    const inner = Math.hypot(halfW(entity), halfH(entity)) + POST_R + 6;
    const pts = ring(group.length, inner, RING_GAP, hash01(entity.label) * TAU);
    let cloud = Math.hypot(halfW(entity), halfH(entity)) + 6;
    group.forEach((post, i) => {
      post.x = pts[i][0];
      post.y = pts[i][1];
      cloud = Math.max(cloud, Math.hypot(post.x, post.y) + POST_R);
    });
    entity.cloud = cloud;
  }

  relaxEntities(entities, nodes);

  for (const entity of entities) {
    const group = groups.get(entity.i) || [];
    for (const post of group) {
      post.x += entity.x;
      post.y += entity.y;
    }
  }

  for (const post of bridges) {
    let x = 0;
    let y = 0;
    for (const ei of post.near) {
      x += nodes[ei].x;
      y += nodes[ei].y;
    }
    const n = post.near.length || 1;
    post.x = x / n + (hash01(post.id) - 0.5) * 28;
    post.y = y / n + (hash01(post.id + ':') - 0.5) * 28;
  }

  if (entities.length) {
    let cx = 0;
    let cy = 0;
    for (const e of entities) {
      cx += e.x;
      cy += e.y;
    }
    cx /= entities.length;
    cy /= entities.length;
    const isolateSet = new Set(isolates);
    for (const n of nodes) {
      if (isolateSet.has(n)) continue;
      n.x -= cx;
      n.y -= cy;
    }
  }

  const placed = nodes.filter((n) => n.near.length > 0 || n.kind === 'entity');
  let reach = 80;
  for (const n of placed) reach = Math.max(reach, Math.hypot(n.x, n.y) + (n.kind === 'post' ? n.r : halfW(n)));
  isolates.forEach((post, i) => {
    const ang = (i / Math.max(1, isolates.length)) * TAU - Math.PI / 2;
    const rad = reach + 64 + (i % 4) * 16;
    post.x = Math.cos(ang) * rad;
    post.y = Math.sin(ang) * rad;
  });
}

function relaxEntities(entities: SimNode[], nodes: SimNode[]) {
  const n = entities.length;
  const weight = new Uint16Array(n * n);
  for (const node of nodes) {
    if (node.kind !== 'post' || node.near.length < 2) continue;
    const near = node.near;
    for (let i = 0; i < near.length; i++) {
      const a = near[i];
      for (let j = i + 1; j < near.length; j++) {
        const b = near[j];
        weight[a * n + b] += 1;
        weight[b * n + a] += 1;
      }
    }
  }

  entities.forEach((e, i) => {
    const ang = i * Math.PI * (3 - Math.sqrt(5));
    e.x = Math.cos(ang) * 24;
    e.y = Math.sin(ang) * 24;
  });

  for (let iter = 0; iter < 280; iter++) {
    const pullLinks = iter > 160;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const a = entities[i];
        const b = entities[j];
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        let d = Math.hypot(dx, dy);
        if (d < 0.1) {
          const ang = hash01(a.label + b.label) * TAU;
          dx = Math.cos(ang);
          dy = Math.sin(ang);
          d = 0.1;
        }
        const min = a.cloud + b.cloud + 16;
        if (d < min) {
          const push = ((min - d) / d) * 0.52;
          a.x -= dx * push * 0.5;
          a.y -= dy * push * 0.5;
          b.x += dx * push * 0.5;
          b.y += dy * push * 0.5;
        } else if (pullLinks) {
          const w = weight[a.i * n + b.i];
          if (w === 0) continue;
          const pull = ((d - min) / d) * 0.06 * Math.min(w, 8);
          a.x += dx * pull * 0.5;
          a.y += dy * pull * 0.5;
          b.x -= dx * pull * 0.5;
          b.y -= dy * pull * 0.5;
        }
      }
    }
  }
}

function ring(count: number, inner: number, gap: number, spin: number): Array<[number, number]> {
  const pts: Array<[number, number]> = [];
  let left = count;
  let r = Math.max(inner, gap);
  let guard = 0;
  while (left > 0 && guard++ < 48) {
    const cap = Math.max(1, Math.floor((TAU * r) / gap));
    const n = Math.min(left, cap);
    for (let i = 0; i < n; i++) {
      const ang = spin + (i / n) * TAU;
      pts.push([Math.cos(ang) * r, Math.sin(ang) * r]);
    }
    left -= n;
    r += gap;
  }
  return pts;
}

function buildLinks(nodes: SimNode[]): SimLink[] {
  const links: SimLink[] = [];
  for (const n of nodes) {
    if (n.kind !== 'post') continue;
    for (const ei of n.near) links.push({ a: n.i, b: ei });
  }
  return links;
}

function halfW(n: SimNode) {
  return n.w / (2 * EXPECT_K);
}

function halfH(n: SimNode) {
  return n.h / (2 * EXPECT_K);
}

function shift(a: SimNode, b: SimNode, dx: number, dy: number) {
  let wa = a.fixed ? 0 : 1 / a.mass;
  let wb = b.fixed ? 0 : 1 / b.mass;
  const sum = wa + wb;
  if (sum === 0) return;
  wa /= sum;
  wb /= sum;
  const adx = -dx * wa;
  const ady = -dy * wa;
  const bdx = dx * wb;
  const bdy = dy * wb;
  a.x += adx;
  a.y += ady;
  b.x += bdx;
  b.y += bdy;
  // Position correction alone leaves the velocity that caused the overlap,
  // so the next frame repeats it and a hovered hub never sleeps.
  killInto(a, adx, ady);
  killInto(b, bdx, bdy);
}

function killInto(n: SimNode, cx: number, cy: number) {
  const len2 = cx * cx + cy * cy;
  if (len2 < 1e-8 || n.fixed) return;
  const into = -(n.vx * cx + n.vy * cy);
  if (into <= 0) return;
  n.vx += (cx * into) / len2;
  n.vy += (cy * into) / len2;
}

function traceRoundRect(
  ctx: CanvasRenderingContext2D | Path2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function rectEdge(
  cx: number,
  cy: number,
  hw: number,
  hh: number,
  tx: number,
  ty: number,
): [number, number] {
  const dx = tx - cx;
  const dy = ty - cy;
  const ax = Math.abs(dx);
  const ay = Math.abs(dy);
  if (ax < 1e-4 && ay < 1e-4) return [cx, cy];
  const sx = ax > 1e-4 ? hw / ax : Infinity;
  const sy = ay > 1e-4 ? hh / ay : Infinity;
  const t = Math.min(sx, sy, 1);
  return [cx + dx * t, cy + dy * t];
}

function overlaps(a: LabelBox, b: LabelBox, pad: number) {
  return a.x < b.x + b.w + pad && a.x + a.w + pad > b.x && a.y < b.y + b.h + pad && a.y + a.h + pad > b.y;
}

function hash01(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967296;
}

function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n));
}

function paint(style: CSSStyleDeclaration, name: string, fallback: string) {
  return style.getPropertyValue(name).trim() || fallback;
}
