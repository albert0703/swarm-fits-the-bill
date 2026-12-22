// parts.mjs: what the pages of the site share: formats, the header, the theme and the bar chart.

export const REPO = 'https://github.com/albert0703/affordable-agent-swarm';

// ---- numbers for the eye ----

const cut = (x, d) => x.toFixed(d).replace(/\.0+$/, '');
export function tokens(n) {                     // a count of tokens: 950, 12k, 1.4M, 2.7B
  const a = Math.abs(n);
  if (a < 1000) return String(Math.round(n));
  if (a < 999500) return `${cut(n / 1e3, a < 9950 ? 1 : 0)}k`;
  if (a < 999.5e6) return `${cut(n / 1e6, a < 99.5e6 ? 1 : 0)}M`;
  return `${cut(n / 1e9, a < 99.5e9 ? 1 : 0)}B`;
}
export function usd(x) {
  const a = Math.abs(x);
  if (a < 0.005) return '$0.00';
  if (a < 100) return `$${x.toFixed(2)}`;
  return `$${Math.round(x).toLocaleString('en-US')}`;
}
export function minutes(m) {
  if (m < 1) return `${Math.round(m * 60)} s`;
  if (m < 90) return `${Math.round(m)} min`;
  if (m < 60 * 48) return `${cut(m / 60, m < 600 ? 1 : 0)} h`;
  return `${cut(m / 1440, m < 14400 ? 1 : 0)} days`;
}
export const percent = (x, d = 0) => `${(x * 100).toFixed(d)}%`;
export const count = (n) => Math.round(n).toLocaleString('en-US');

// ---- the page's frame ----

// An element: el('a', { class: 'x', href: '#' }, 'text', child). Text goes in as text, never as HTML.
export function el(tag, attrs = {}, ...children) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...children.flat().filter((c) => c !== null && c !== undefined));
  return e;
}

const LINKS = [['context', '#context', 'Context'], ['bill', '#bill', 'The bill'], ['log', '#log', 'Your log'], ['run', 'run/index.html', 'How it was built']];

// Fills <header id="top">. `here` is the id of the page, 'home' or 'run'; `base` the way from the page to site/.
export function header(here = 'home', base = '') {
  const top = document.getElementById('top');
  top.className = 'wrap top';
  const theme = el('button', { type: 'button', 'aria-label': 'Switch between light and dark' }, 'Light / dark');
  theme.addEventListener('click', () => {
    const dark = getComputedStyle(document.documentElement).colorScheme.includes('dark');
    document.documentElement.dataset.theme = dark ? 'light' : 'dark';
    try { localStorage.setItem('theme', document.documentElement.dataset.theme); } catch { /* a page from a folder may have no storage */ }
    repaint();
  });
  top.replaceChildren(
    el('a', { class: 'name', href: here === 'home' ? '#context' : `${base}index.html` }, 'affordable-agent-swarm', el('small', {}, 'a Claude Code plugin')),
    el('nav', { 'aria-label': 'Pages' }, LINKS.map(([id, href, text]) => el('a', {
      href: id === 'run' ? base + href : here === 'home' ? href : `${base}index.html${href}`, 'aria-current': id === here ? 'page' : null }, text)),
    el('a', { href: REPO }, 'GitHub')),
    theme,
  );
}
try { const t = localStorage.getItem('theme'); if (t) document.documentElement.dataset.theme = t; } catch { /* no storage */ }

// ---- drawing ----

const painters = new Set();
// Calls draw() now, and again when the size of `node` or the theme changes.
export function onPaint(node, draw) {
  painters.add(draw);
  new ResizeObserver(() => draw()).observe(node);
  return draw;
}
export function repaint() { for (const draw of painters) draw(); }
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', repaint);

export function colour(name) { return getComputedStyle(document.documentElement).getPropertyValue(`--${name}`).trim(); }

// Sizes a canvas to its box in device pixels and returns its context in CSS pixels.
export function sheet(canvas, w = canvas.clientWidth, h = canvas.clientHeight) {
  const dpr = Math.min(3, globalThis.devicePixelRatio || 1);
  const W = Math.max(1, Math.round(w * dpr)), H = Math.max(1, Math.round(h * dpr));
  if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
  const g = canvas.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);
  return { g, w, h, dpr };
}

// The bars: one per reply, as tall as its context; the tip is what was new. bars: [{ context, fresh }].
// x, y, w, h: the box; max: the context at full height; slots: how many replies the width stands for;
// lit: replies drawn in ink, the rest in the pale colour. More replies than pixels: a bar is the mean of its replies.
// Returns { at(x) -> index, xOf(index) }.
export function bars(g, list, { x = 0, y = 0, w, h, max, slots = list.length, lit = list.length, colours, dpr = 1 }) {
  const c = colours ?? { hist: colour('hist'), new: colour('new'), off: colour('hist-off') };
  const per = Math.max(1, Math.ceil(slots / (w * dpr / 2)));
  const n = Math.ceil(slots / per), bw = w / n;
  const snap = (v) => Math.round(v * dpr) / dpr;
  const gap = bw >= 5 ? 1.5 : bw >= 2.5 ? 1 : bw >= 1.4 ? 0.5 : 0;
  for (let i = 0; i * per < list.length; i++) {
    let ctx = 0, fresh = 0, k = 0;
    for (let j = i * per; j < Math.min(list.length, (i + 1) * per); j++) { ctx += list[j].context; fresh += list[j].fresh; k++; }
    ctx /= k; fresh /= k;
    const x0 = snap(x + i * bw), x1 = Math.max(x0 + 1 / dpr, snap(x + (i + 1) * bw - gap));
    const top = snap(y + h - Math.min(1, ctx / max) * h);
    const on = i * per < lit;
    g.fillStyle = on ? c.hist : c.off;
    g.fillRect(x0, top, x1 - x0, y + h - top);
    if (on) {
      const tip = Math.min(y + h - top, Math.max(2, fresh / max * h));
      g.fillStyle = c.new;
      g.fillRect(x0, top, x1 - x0, tip);
    }
  }
  return { at: (px) => Math.max(0, Math.min(list.length - 1, Math.floor((px - x) / w * slots))), xOf: (i) => x + (i + 0.5) / slots * w };
}
