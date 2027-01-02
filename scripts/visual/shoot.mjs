#!/usr/bin/env node
/**
 * Reproducible visual / layout / contrast audit harness for the Swarm Formation UI.
 *
 *   node scripts/visual/shoot.mjs [--repo <checkout>] [--out /tmp/swarm-v10/visual]
 *                                 [--write-docs] [--only name1,name2] [--no-build]
 *
 * What it does
 *   1. builds scripts/visual/entry.tsx (real React components from <repo>/src) with the repo's vite;
 *   2. serves the bundle locally and drives headless Chrome through CDP (Node 22 WebSocket, no deps);
 *   3. for every scenario in scenarios.json: renders it at a true CSS viewport (720/420/340/300/360),
 *      injects real DSH host tokens for light/dark (fallback injects nothing), captures a 2x PNG,
 *      and measures: page/section/card heights, font-size histogram + min, visible-text contrast
 *      (WCAG 2.x against the composited effective background), horizontal overflow, animations /
 *      keyframes, gradient / shadow / radius-999 declarations, visible scope copy counts
 *      (非计费 / 非自动验收 / 覆盖 ≠ 通过 / English eyebrows).
 *   4. writes <out>/metrics.json + <out>/screenshots/*.png; --write-docs copies the
 *      scenario's `docs` (and `crop`) screenshots to <repo>/docs/screenshots/.
 *
 * Requirements: Node 22+, Chrome/Chromium (CHROME_PATH overrides the macOS default), repo deps
 * installed (vite, react, react-dom). No npm packages are added by this script.
 */
import { spawnSync } from 'node:child_process'
import { createServer } from 'node:http'
import { existsSync, mkdirSync, readFileSync, writeFileSync, copyFileSync, readdirSync, rmSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import net from 'node:net'

const here = path.dirname(fileURLToPath(import.meta.url))
const scriptRepo = path.resolve(here, '..', '..')
const args = process.argv.slice(2)
const arg = (name, fallback) => {
  const i = args.indexOf(`--${name}`)
  return i >= 0 && args[i + 1] !== undefined ? args[i + 1] : fallback
}
const flag = (name) => args.includes(`--${name}`)
const repo = path.resolve(arg('repo', scriptRepo))
const outDir = path.resolve(arg('out', '/tmp/swarm-v10/visual'))
const writeDocs = flag('write-docs')
const noBuild = flag('no-build')
const only = arg('only', '') === '' ? null : new Set(arg('only', '').split(','))
const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const scenarioFile = JSON.parse(readFileSync(path.join(here, 'scenarios.json'), 'utf8'))
const scenarios = scenarioFile.scenarios.filter((s) => only === null || only.has(s.name))

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

function findVite(root) {
  const candidates = []
  for (const base of [root, scriptRepo]) {
    const direct = path.join(base, 'node_modules', 'vite', 'bin', 'vite.js')
    if (existsSync(direct)) candidates.push(direct)
    const pnpm = path.join(base, 'node_modules', '.pnpm')
    if (existsSync(pnpm)) {
      for (const entry of readdirSync(pnpm)) {
        if (!entry.startsWith('vite@')) continue
        const bin = path.join(pnpm, entry, 'node_modules', 'vite', 'bin', 'vite.js')
        if (existsSync(bin)) candidates.push(bin)
      }
    }
  }
  return candidates[0]
}

function freePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer()
    srv.once('error', reject)
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address()
      srv.close(() => resolve(port))
    })
  })
}

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.css': 'text/css; charset=utf-8',
}

/** In-page audit (runs inside Chrome via Runtime.evaluate; keep self-contained). */
const PAGE_AUDIT = String.raw`(() => {
  const round = (n) => Math.round(n * 10) / 10;
  const parseColor = (input) => {
    if (!input || input === 'transparent') return null;
    let m = input.match(/^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+))?\s*\)$/i);
    if (m) return { r: +m[1], g: +m[2], b: +m[3], a: m[4] === undefined ? 1 : +m[4] };
    m = input.match(/^color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+))?\)$/i);
    if (m) return { r: +m[1] * 255, g: +m[2] * 255, b: +m[3] * 255, a: m[4] === undefined ? 1 : +m[4] };
    return null;
  };
  const over = (fg, bg) => {
    const a = fg.a + bg.a * (1 - fg.a);
    if (a === 0) return { r: 0, g: 0, b: 0, a: 0 };
    return { r: (fg.r * fg.a + bg.r * bg.a * (1 - fg.a)) / a, g: (fg.g * fg.a + bg.g * bg.a * (1 - fg.a)) / a, b: (fg.b * fg.a + bg.b * bg.a * (1 - fg.a)) / a, a };
  };
  const lum = (c) => {
    const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
    return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
  };
  const ratio = (a, b) => { const l1 = lum(a), l2 = lum(b); const hi = Math.max(l1, l2), lo = Math.min(l1, l2); return (hi + 0.05) / (lo + 0.05); };
  const visible = (el) => {
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity === 0) return false;
    const r = el.getBoundingClientRect();
    if (!(r.width > 0 && r.height > 0)) return false;
    // Content of a closed <details> is not visible even if the UA keeps a layout box.
    for (let p = el; p; p = p.parentElement) {
      if (p.tagName === 'DETAILS' && !p.open) {
        const summary = p.querySelector(':scope > summary');
        if (!(summary && summary.contains(el))) return false;
      }
    }
    return true;
  };
  const ownText = (el) => {
    let t = '';
    for (const n of el.childNodes) if (n.nodeType === 3) t += n.nodeValue;
    return t.replace(/\s+/g, ' ').trim();
  };
  const all = [...document.querySelectorAll('body *')];
  const textEls = all.filter((el) => visible(el) && ownText(el) !== '');
  // ---- fonts ----
  const fontHist = {};
  const small = [];
  const fontViolations = [];
  const weightViolations = [];
  const nonBillingEls = [];
  for (const el of textEls) {
    const cs = getComputedStyle(el);
    const size = Math.round(parseFloat(cs.fontSize) * 10) / 10;
    if (!Number.isFinite(size)) continue;
    fontHist[size] = (fontHist[size] || 0) + 1;
    const fullTxt = ownText(el);
    const txt = fullTxt.slice(0, 46);
    const anchor = el.closest('[data-hero-stat],[data-cost-total],[data-mini-cost],[data-receipt-card],[data-chart],[data-sidebar-ready],[data-aside-open],[data-section]');
    const hint = anchor ? [...anchor.attributes].map((a) => a.name + '=' + a.value.slice(0, 18)).slice(0, 2).join(' ') : (el.parentElement ? el.parentElement.tagName.toLowerCase() : '');
    if (size < 12) small.push({ tag: el.tagName.toLowerCase(), size, weight: cs.fontWeight, text: txt });
    if (![12, 13, 14, 16, 20, 28].includes(size)) fontViolations.push({ tag: el.tagName.toLowerCase(), size, weight: cs.fontWeight, text: txt, hint, strong: el.closest('strong,b') !== null });
    if (![400, 500, 600].includes(Number(cs.fontWeight))) weightViolations.push({ tag: el.tagName.toLowerCase(), weight: cs.fontWeight, size, text: txt, hint, strong: el.closest('strong,b') !== null, inlineFontWeight: (el.getAttribute('style') || '').includes('fontWeight') });
    if (fullTxt.includes('非计费')) { const det = el.closest('details'); nonBillingEls.push({ tag: el.tagName.toLowerCase(), text: fullTxt.slice(0, 120), hint, inDetails: det ? (det.open ? 'open' : 'closed') : null }); }
  }
  const sizes = Object.keys(fontHist).map(Number).sort((a, b) => a - b);
  // ---- contrast ----
  const low = [];
  const bgGradients = new Set();
  let minRatio = Infinity;
  let minSample = null;
  let audited = 0;
  for (const el of textEls) {
    const cs = getComputedStyle(el);
    let fg = parseColor(cs.color);
    if (!fg) continue;
    // effective background: composite ancestor backgrounds from the root down
    const chain = [];
    let gradientBg = false;
    for (let p = el; p; p = p.parentElement) {
      const pcs = getComputedStyle(p);
      if (pcs.backgroundImage && pcs.backgroundImage !== 'none') { gradientBg = true; bgGradients.add(pcs.backgroundImage.slice(0, 60)); }
      const c = parseColor(pcs.backgroundColor);
      if (c && c.a > 0) chain.push(c);
      if (c && c.a >= 1) break;
    }
    let bg = { r: 255, g: 255, b: 255, a: 1 };
    if (document.documentElement.dataset.hostTheme === 'dark' && chain.length === 0) bg = { r: 35, g: 35, b: 36, a: 1 };
    for (let i = chain.length - 1; i >= 0; i--) bg = over(chain[i], bg);
    if (gradientBg) { bgGradients.add('element:' + el.tagName.toLowerCase()); continue; }
    const cr = ratio(fg, bg);
    audited++;
    if (cr < minRatio) { minRatio = cr; minSample = { text: ownText(el).slice(0, 60), color: cs.color, bg: 'rgb(' + Math.round(bg.r) + ',' + Math.round(bg.g) + ',' + Math.round(bg.b) + ')', size: parseFloat(cs.fontSize), tag: el.tagName.toLowerCase() }; }
    if (cr < 4.5) low.push({ text: ownText(el).slice(0, 70), color: cs.color, bg: 'rgb(' + Math.round(bg.r) + ',' + Math.round(bg.g) + ',' + Math.round(bg.b) + ')', size: parseFloat(cs.fontSize), ratio: round(cr), tag: el.tagName.toLowerCase() });
  }
  low.sort((a, b) => a.ratio - b.ratio);
  // ---- overflow ----
  const vw = window.innerWidth;
  const beyond = [];
  for (const el of all) {
    if (!visible(el)) continue;
    const r = el.getBoundingClientRect();
    if (r.right <= vw + 0.5 && r.left >= -0.5) continue;
    let clipped = false;
    for (let p = el.parentElement; p; p = p.parentElement) {
      const pcs = getComputedStyle(p);
      if (/(hidden|auto|scroll|clip)/.test(pcs.overflowX)) { const pr = p.getBoundingClientRect(); if (pr.left <= r.left + 0.5 && pr.right >= r.right - 0.5) { clipped = true; break; } }
    }
    if (!clipped) beyond.push({ tag: el.tagName.toLowerCase(), text: (el.textContent || '').trim().slice(0, 40), right: round(r.right), left: round(r.left) });
  }
  // ---- sections / heights ----
  const sections = [...document.querySelectorAll('section[aria-label]')].map((el) => {
    const r = el.getBoundingClientRect();
    return { label: el.getAttribute('aria-label'), top: round(r.top + window.scrollY), bottom: round(r.bottom + window.scrollY), height: round(r.height) };
  });
  const details = [...document.querySelectorAll('details')].map((el) => { const r = el.getBoundingClientRect(); return { summary: (el.querySelector('summary')?.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40), open: el.open, top: round(r.top + window.scrollY), height: round(r.height) }; });
  const host = document.querySelector('[data-shot]');
  const hostRect = host ? host.getBoundingClientRect() : null;
  const card = document.querySelector('[data-card]');
  const cardRect = card ? card.getBoundingClientRect() : null;
  const mini = document.querySelector('[data-chart="mini-formation"]');
  const miniRect = mini ? mini.getBoundingClientRect() : null;
  // sidebar: FormationPanel root = host.firstElementChild; aside: compact card content = FormationPanel root inside the card's padded body.
  const panelRoot = host ? (host.getAttribute('data-shot') === 'aside' ? (card ? card.lastElementChild?.firstElementChild ?? null : null) : host.firstElementChild) : null;
  const panelRect = panelRoot ? panelRoot.getBoundingClientRect() : null;
  // ---- motion / declarations ----
  let keyframes = 0; let gradientRules = 0; let shadowRules = 0; let radius999Rules = 0; let uppercaseRules = 0; let reducedMotionRules = 0;
  const ruleTexts = [];
  const scanRules = (rules) => {
    for (const rule of rules) {
      try {
        if (rule.cssRules) scanRules(rule.cssRules);
        if (rule.type === 7) keyframes++; // CSSKeyframesRule
        const css = rule.cssText || '';
        if (/linear-gradient|radial-gradient|conic-gradient/i.test(css)) gradientRules++;
        if (/box-shadow\s*:/i.test(css)) shadowRules++;
        if (/border-radius\s*:\s*999/i.test(css)) radius999Rules++;
        if (/text-transform\s*:\s*uppercase/i.test(css)) uppercaseRules++;
        if (/prefers-reduced-motion/i.test(css)) reducedMotionRules++;
      } catch {}
    }
  };
  for (const sheet of [...document.styleSheets]) { try { scanRules(sheet.cssRules); } catch {} }
  const animations = document.getAnimations ? document.getAnimations().length : 0;
  const animatedEls = all.filter((el) => { const cs = getComputedStyle(el); return cs.animationName && cs.animationName !== 'none'; }).length;
  const gradientElements = all.filter((el) => { const cs = getComputedStyle(el); return cs.backgroundImage && cs.backgroundImage !== 'none' && /gradient/.test(cs.backgroundImage); }).length;
  const shadowElements = all.filter((el) => { const cs = getComputedStyle(el); return cs.boxShadow && cs.boxShadow !== 'none'; }).length;
  const radius999Elements = all.filter((el) => { const cs = getComputedStyle(el); return cs.borderRadius === '999px'; }).length;
  const upperEls = textEls.filter((el) => getComputedStyle(el).textTransform === 'uppercase').length;
  // ---- copy / scope counts + eyebrow ----
  const visibleText = textEls.map((el) => ownText(el)).join('\n');
  const countOf = (re) => (visibleText.match(re) || []).length;
  const eyebrows = textEls.map((el) => ownText(el)).filter((t) => /SWARM FORMATION|SWARM\s*·|SESSION COST|DELIVERY RECEIPT|\bLEAD\b|·\s*v0\.9\b/i.test(t));
  const ariaImg = document.querySelectorAll('[role="img"]').length;
  const ariaLabels = document.querySelectorAll('[aria-label]').length;
  const focusVisible = (() => { for (const sheet of [...document.styleSheets]) { try { if (sheet.cssRules && [...sheet.cssRules].some((r) => /focus-visible/.test(r.cssText || ''))) return true; } catch {} } return false; })();
  const lang = document.documentElement.lang || document.body.getAttribute('lang') || null;
  // ---- v0.10 contract checks (fonts / weights / letter-spacing / eyebrow / data hooks) ----
  const weightHist = {};
  for (const el of textEls) { const w = String(getComputedStyle(el).fontWeight); weightHist[w] = (weightHist[w] || 0) + 1; }
  const cjk = /[\u4e00-\u9fff]/;
  const letterSpacingViolations = textEls.filter((el) => { const ls = getComputedStyle(el).letterSpacing; return cjk.test(ownText(el)) && ls && ls !== 'normal' && Math.abs(parseFloat(ls)) > 0.01; }).map((el) => ({ text: ownText(el).slice(0, 30), ls: getComputedStyle(el).letterSpacing }));
  const chineseEyebrow = textEls.filter((el) => ownText(el).includes('蜂群编队 / 编队与执行')).length;
  const hookNames = ['data-hero-stat', 'data-run-details', 'data-plan-details', 'data-execution-details', 'data-lead-guidance', 'data-source-notes', 'data-chart', 'data-mini-cost', 'data-mini-receipt', 'data-receipt-card', 'data-receipt-self-report', 'data-cost-total'];
  const hooks = {};
  for (const h of hookNames) hooks[h] = document.querySelectorAll('[' + h + ']').length;
  const receiptSec = sections.find((s2) => s2.label === '交付回执');
  const firstFourBottom = receiptSec ? receiptSec.bottom : null;
  return {
    viewport: { width: window.innerWidth, height: window.innerHeight, dpr: window.devicePixelRatio },
    document: { scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth, scrollHeight: document.documentElement.scrollHeight, bodyBackground: getComputedStyle(document.body).backgroundColor },
    hostTheme: document.documentElement.dataset.hostTheme || null,
    heights: { host: hostRect ? round(hostRect.height) : null, hostBottom: hostRect ? round(hostRect.bottom + window.scrollY) : null, card: cardRect ? round(cardRect.height) : null, panel: panelRect ? round(panelRect.height) : null, mini: miniRect ? round(miniRect.height) : null, page: document.documentElement.scrollHeight },
    sections, details,
    fonts: { histogram: fontHist, min: sizes[0] ?? null, sizes, below12: small.length, below12Samples: small.slice(0, 12) },
    contrast: { audited, min: Number.isFinite(minRatio) ? round(minRatio) : null, minSample, below45: low.length, below45Samples: low.slice(0, 20), gradientBackgrounds: [...bgGradients].slice(0, 8) },
    overflow: { docScrollWidth: document.documentElement.scrollWidth, innerWidth: vw, beyondViewport: beyond.length, samples: beyond.slice(0, 10) },
    motion: { keyframes, animations, animatedElements: animatedEls, reducedMotionRules },
    declarations: { gradientRules, shadowRules, radius999Rules, uppercaseRules, gradientElements, shadowElements, radius999Elements, upperElems: upperEls },
    copy: {
      nonBilling: countOf(/非计费/g), nonAuto: countOf(/非自动验收/g), coverageNeqPass: countOf(/覆盖\s*≠\s*通过|「覆盖」≠「通过」/g),
      passWord: countOf(/通过/g), eyebrowCount: eyebrows.length, eyebrows: eyebrows.slice(0, 10),
      tokens: countOf(/Token/g), englishEyebrowSample: eyebrows.slice(0, 5),
    },
    a11y: { roleImg: ariaImg, ariaLabels, focusVisible, lang },
    textNodes: textEls.length,
    heightsExtra: { firstFourBottom },
    contract: {
      fontSizes: sizes,
      fontSizesAllowed: sizes.every((x) => [12, 13, 14, 16, 20, 28].includes(x)),
      weights: Object.keys(weightHist).map(Number).sort((a, b) => a - b),
      weightsAllowed: Object.keys(weightHist).every((w) => [400, 500, 600].includes(Number(w))),
      weightHistogram: weightHist,
      fontViolations: fontViolations.slice(0, 12),
      weightViolations: weightViolations.slice(0, 12),
      nonBillingEls: nonBillingEls.slice(0, 8),
      letterSpacingViolations: letterSpacingViolations.length,
      letterSpacingSamples: letterSpacingViolations.slice(0, 6),
      chineseEyebrowCount: chineseEyebrow,
      englishEyebrowCount: eyebrows.length,
      hooks,
    },
  };
})()`

// ---------------- build ----------------
if (!noBuild) {
  const vite = findVite(repo)
  if (!vite) { console.error('vite not found (looked in repo/script node_modules); run with --no-build and set VISUAL_DIST?'); process.exit(1) }
  const dist = path.resolve(arg('dist', path.join(outDir, 'dist')))
  const res = spawnSync(process.execPath, [vite, 'build', '--config', path.join(here, 'vite.config.mjs')], {
    cwd: scriptRepo,
    env: { ...process.env, VISUAL_REPO: repo, VISUAL_OUT: dist },
    stdio: 'inherit',
  })
  if (res.status !== 0) process.exit(res.status ?? 1)
}
const dist = path.resolve(arg('dist', path.join(outDir, 'dist')))

// ---------------- static server ----------------
const server = createServer((req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1')
  let file = path.join(dist, decodeURIComponent(url.pathname))
  if (url.pathname === '/' || !path.extname(file)) file = path.join(dist, 'index.html')
  if (!existsSync(file)) { res.writeHead(404); res.end('not found'); return }
  res.writeHead(200, { 'content-type': MIME[path.extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' })
  res.end(readFileSync(file))
})
const port = await freePort()
await new Promise((resolve) => server.listen(port, '127.0.0.1', resolve))

// ---------------- chrome + CDP ----------------
const chromeDir = path.join(outDir, 'chrome-profile')
rmSync(chromeDir, { recursive: true, force: true })
const cdpPort = await freePort()
const chrome = spawnSync('true')
const { spawn } = await import('node:child_process')
const chromeProc = spawn(CHROME, [
  '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--no-default-browser-check',
  `--remote-debugging-port=${cdpPort}`, `--user-data-dir=${chromeDir}`, '--window-size=1280,900', 'about:blank',
], { stdio: 'ignore' })
const cleanup = () => { try { chromeProc.kill('SIGTERM') } catch {} ; try { server.close() } catch {} }
process.on('exit', cleanup)

async function waitForCdp() {
  for (let i = 0; i < 80; i++) {
    try { const r = await fetch(`http://127.0.0.1:${cdpPort}/json/list`); if (r.ok) return await r.json() } catch {}
    await sleep(150)
  }
  throw new Error('Chrome CDP did not become ready (' + CHROME + ')')
}
const targets = await waitForCdp()
const page = targets.find((t) => t.type === 'page')
if (!page) throw new Error('no page target')
const ws = new WebSocket(page.webSocketDebuggerUrl)
let msgId = 0
const pending = new Map()
ws.addEventListener('message', (ev) => {
  const m = JSON.parse(ev.data)
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id) }
})
await new Promise((resolve, reject) => { ws.addEventListener('open', resolve); ws.addEventListener('error', reject) })
const cdp = (method, params = {}) => new Promise((resolve, reject) => {
  const id = ++msgId
  pending.set(id, (m) => (m.error ? reject(new Error(method + ': ' + JSON.stringify(m.error))) : resolve(m.result)))
  ws.send(JSON.stringify({ id, method, params }))
})
const evalJs = async (expression) => {
  const r = await cdp('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
  if (r.exceptionDetails) throw new Error('evaluate failed: ' + JSON.stringify(r.exceptionDetails).slice(0, 300))
  return r.result?.value
}
await cdp('Page.enable')
await cdp('Runtime.enable')

mkdirSync(path.join(outDir, 'screenshots'), { recursive: true })
const results = {}
const commit = spawnSync('git', ['-C', repo, 'rev-parse', '--short', 'HEAD'], { encoding: 'utf8' })

for (const sc of scenarios) {
  const q = new URLSearchParams({ variant: sc.variant, fixture: sc.fixture, theme: sc.theme, w: String(sc.width), card: String(sc.card ?? 340) })
  if (sc.open) q.set('open', sc.open)
  const url = `http://127.0.0.1:${port}/?${q.toString()}`
  await cdp('Emulation.setDeviceMetricsOverride', { width: sc.width, height: 900, deviceScaleFactor: 2, mobile: false })
  await cdp('Page.navigate', { url })
  // wait for React mount + at least one rendered block, then settle
  let ready = false
  for (let i = 0; i < 80; i++) {
    try {
      const ok = await evalJs(`(()=>{const h=document.querySelector('[data-shot]'); if(!h) return false; const r=h.getBoundingClientRect(); return r.height>120 && (h.querySelector('section, [data-chart], [data-hero-stat], [data-receipt-card], [data-cost-total]')!==null);})()`)
      if (ok) { ready = true; break }
    } catch {}
    await sleep(150)
  }
  if (sc.open && sc.open !== 'none') await sleep(900)
  await sleep(500)
  if (!ready) console.error(`  ! ${sc.name}: mount wait timed out; auditing anyway`)
  const m = await evalJs(PAGE_AUDIT)
  m.heights.firstFourBottom = m.heightsExtra?.firstFourBottom ?? null
  delete m.heightsExtra
  const { cssContentSize } = await cdp('Page.getLayoutMetrics')
  const width = Math.ceil(cssContentSize.width)
  // Fit the capture to the rendered surface: the host wrapper height (so compact cards do not
  // include the empty remainder of the 900px audit viewport), capped by the document height.
  const height = Math.ceil(Math.min(cssContentSize.height, m.heights.hostBottom ?? cssContentSize.height))
  const shot = async (clip, file) => {
    const r = await cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { ...clip, scale: 1 } })
    writeFileSync(file, Buffer.from(r.data, 'base64'))
  }
  const fullPath = path.join(outDir, 'screenshots', `${sc.name}.png`)
  await shot({ x: 0, y: 0, width: Math.max(width, sc.width), height }, fullPath)
  m.screenshot = { file: fullPath, cssWidth: Math.max(width, sc.width), cssHeight: height }
  m.heights.page = Math.ceil(cssContentSize.height)
  // optional crop: top of page -> bottom of the named section (default 交付回执) + 16px
  if (sc.crop) {
    const label = sc.cropLabel ?? '交付回执'
    const sec = (m.sections || []).find((s) => s.label === label)
    let end = sec ? sec.bottom + 16 : null
    if (end === null) {
      const firstDetail = (m.details || []).map((d) => d.top).filter((t) => t > 100).sort((a, b) => a - b)[0]
      end = firstDetail !== undefined ? firstDetail - 8 : Math.min(height, 2400)
    }
    const cropHeight = Math.min(Math.max(200, Math.ceil(end)), height)
    m.crop = { file: path.join(outDir, 'screenshots', sc.crop), label, cssHeight: cropHeight, sectionFound: Boolean(sec) }
    await shot({ x: 0, y: 0, width: Math.max(width, sc.width), height: cropHeight }, m.crop.file)
  }
  // frozen height matrix (lead, 2027-01-02): closed-details page height; first four blocks; bare/shell card
  const t = sc.targets ?? {}
  const ev = {}
  if (t.pageMax !== undefined) ev.page = { actual: height, max: t.pageMax, pass: height <= t.pageMax }
  if (t.firstFourMax !== undefined) ev.firstFour = { actual: m.heights.firstFourBottom, max: t.firstFourMax, pass: m.heights.firstFourBottom !== null && m.heights.firstFourBottom <= t.firstFourMax }
  if (t.cardBareMax !== undefined) ev.cardBare = { actual: m.heights.panel, max: t.cardBareMax, pass: m.heights.panel !== null && m.heights.panel <= t.cardBareMax }
  if (t.cardShellMax !== undefined) ev.cardShell = { actual: m.heights.card, max: t.cardShellMax, pass: m.heights.card !== null && m.heights.card <= t.cardShellMax }
  m.targets = { reportOnly: t.reportOnly === true, checks: ev, allPass: Object.values(ev).every((x) => x.pass) }
  results[sc.name] = { config: sc, metrics: m }
  const flagLow = m.contrast.below45 > 0 ? ` LOW=${m.contrast.below45}` : ''
  const flagSmall = m.fonts.below12 > 0 ? ` SMALL=${m.fonts.below12}` : ''
  const flagOver = m.overflow.beyondViewport > 0 ? ` OVER=${m.overflow.beyondViewport}` : ''
  const c = m.contract
  const flagW = c.weightsAllowed ? '' : ` WEIGHTS=${c.weights.join('/')}`
  const flagF = c.fontSizesAllowed ? '' : ` FONTS=${c.fontSizes.join('/')}`
  const flagLS = c.letterSpacingViolations > 0 ? ` LS=${c.letterSpacingViolations}` : ''
  const flagEyebrow = c.englishEyebrowCount > 0 ? ` EN-EYEBROW=${c.englishEyebrowCount}` : ''
  const tgt = Object.entries(m.targets.checks).map(([k, v]) => `${k}:${v.actual}${v.pass ? '≤' : '>'}${v.max}${v.pass ? '' : '!'}`).join(' ')
  console.log(`${sc.name}: ${m.screenshot.cssWidth}x${m.screenshot.cssHeight} css=${m.heights.page}px minFont=${m.fonts.min} contrastMin=${m.contrast.min} anim=${m.motion.animations} grad=${m.declarations.gradientRules} sh=${m.declarations.shadowElements} bias=${m.copy.nonBilling} nonAuto=${m.copy.nonAuto} cov≠pass=${m.copy.coverageNeqPass}${flagLow}${flagSmall}${flagOver}${flagW}${flagF}${flagLS}${flagEyebrow}${tgt ? ' | ' + tgt + (m.targets.allPass ? ' PASS' : (m.targets.reportOnly ? ' (report)' : ' FAIL')) : ''}`)
}

ws.close()
cleanup()

// ---------------- outputs ----------------
const manifest = {
  generatedAt: new Date().toISOString(),
  repo, gitHead: (commit.stdout || '').trim() || null,
  chrome: CHROME, scenariosFile: 'scripts/visual/scenarios.json',
  note: 'Metrics come from the real React components + fixed fixture + real DSH host tokens (light/dark; fallback injects none). Contrast is a DOM/computed-style audit (not axe/WCAG certification). Gradients/shadows/animations are counted from stylesheet rules + computed styles.',
  scenarios: results,
}
mkdirSync(outDir, { recursive: true })
writeFileSync(path.join(outDir, 'metrics.json'), JSON.stringify(manifest, null, 2))

if (writeDocs) {
  const docsDir = path.join(repo, 'docs', 'screenshots')
  if (!existsSync(docsDir)) throw new Error('--write-docs: missing ' + docsDir)
  const written = []
  for (const [name, r] of Object.entries(results)) {
    const { config, metrics } = r
    if (config.docs && metrics.screenshot) { copyFileSync(metrics.screenshot.file, path.join(docsDir, config.docs)); written.push(config.docs) }
    if (config.crop && metrics.crop) { copyFileSync(metrics.crop.file, path.join(docsDir, config.crop)); written.push(config.crop) }
  }
  console.log('docs screenshots written:', written.join(', '))
}
console.log(`metrics: ${path.join(outDir, 'metrics.json')}  screenshots: ${path.join(outDir, 'screenshots')}/`)
