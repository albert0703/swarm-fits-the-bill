#!/usr/bin/env node
// card.mjs: writes site/card.png, 1200 x 630, the picture of the page for a link's preview.
// It is the header's name line over the first block of index.html in an installed Edge or Chrome, laid out for that
// size: on the left the headline, the job and the five switches, on the right the pay and under it the bill of the four
// columns, its sums in the largest type and this skill's column marked. The rest is left out: the header's links and
// button, the arcs, the line under the switches, the folds, the copy button and the page under the block.
// It exits 1 when a part runs past the lower or the right edge, when a sum runs past its column, or when the sums are
// not the largest type on the card. Run it after a change of that block.

import { fileURLToPath } from 'node:url';
import { launch, sleep } from './tests/cdp.mjs';

const WIDTH = 1200, HEIGHT = 630;
const browser = await launch();
try {
  await browser.viewport(WIDTH, HEIGHT);
  await browser.open(new URL('./index.html', import.meta.url).href);
  await browser.waitFor('document.body.dataset.ready === "true"');
  // The page's own rule refuses a new style sheet, so each element is set by itself.
  const styled = (rules) => browser.evaluate(`(() => {
    for (const [selector, css] of ${JSON.stringify(rules)}) for (const e of document.querySelectorAll(selector)) Object.assign(e.style, css);
  })()`);
  // The layout first, then the type: the page sizes the bill's sums again when the receipt's width changes, and that
  // takes a size set on them before off again.
  await styled([
    ['html', { scrollbarWidth: 'none' }],
    ['.top nav, .top button, .skip, #links, #loss, #bill details, .copyrow, #log, footer', { display: 'none' }],
    ['.top', { width: 'auto', margin: '0', padding: '18px 40px 0' }],
    ['#bill', { padding: '0' }],
    ['#bill .wrap', { width: 'auto', padding: '16px 40px 0' }],
    ['.till', { gridTemplateColumns: '380px minmax(0, 1fr)', gap: '32px' }],
    ['.slip', { position: 'static' }],
    ['#slip', { padding: '14px 16px 28px' }],
    ['.web', { paddingRight: '0' }],
  ]);
  await sleep(500);
  await styled([
    ['.top .name', { fontSize: '30px' }],
    ['.top .name small', { fontSize: '19px', display: 'inline' }],
    ['#h-bill', { fontSize: '50px', marginBottom: '22px' }],
    ['.order', { gap: '12px' }],
    ['.field label, .there', { fontSize: '20px' }],
    ['.field output', { fontSize: '32px' }],
    ['#work', { fontSize: '24px' }],
    ['.designs', { marginTop: '6px' }],
    ['.designs legend', { fontSize: '16px', marginBottom: '6px' }],
    ['.design', { padding: '8px 0' }],
    ['.design b', { fontSize: '20px' }],
    ['.slip > .field', { marginBottom: '8px' }],
    ['#slip .title', { fontSize: '40px', marginBottom: '6px' }],
    ['#slip thead td', { width: '29%' }],
    ['#slip thead th, #slip td', { paddingLeft: '4px' }],
    ['#slip thead th', { fontSize: '16px', paddingBottom: '10px' }],
    ['#slip tbody th', { fontSize: '17px' }],
    ['#slip tbody th small', { fontSize: '15px' }],
    ['#slip tbody td', { fontSize: '22px' }],
    ['#slip tbody tr:not(.sum) > *', { paddingTop: '11px', paddingBottom: '11px' }],
    ['#slip .sum > *', { paddingTop: '18px', paddingBottom: '18px' }],
    ['#slip .sum td', { fontSize: '54px' }],
  ]);
  await sleep(500);
  const [bill, lowest, wide, furthest, over, sum, other] = await browser.evaluate(`(() => {
    const box = (e) => e.getBoundingClientRect(), range = document.createRange();
    // A part is what is seen: an element with text of its own, a control, or the receipt's paper.
    const parts = [...document.querySelectorAll('#top *, #bill *')].filter((e) => e.checkVisibility() && box(e).width
      && (e.matches('input, #slip') || [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim())));
    const spills = [...document.querySelectorAll('#slip td[data-setup]')].filter((cell) => {
      range.selectNodeContents(cell);
      return box(range).left < box(cell).left - 0.5 || box(range).right > box(cell).right + 0.5;
    });
    const size = (e) => parseFloat(getComputedStyle(e).fontSize), sums = [...document.querySelectorAll('#slip .sum td')];
    return [Math.ceil(box(document.querySelector('#slip')).bottom), Math.ceil(Math.max(...parts.map((e) => box(e).bottom))),
      Math.ceil(box(document.querySelector('#slip table')).right), Math.ceil(Math.max(...parts.map((e) => box(e).right))),
      spills.map((cell) => cell.textContent), Math.min(...sums.map(size)), Math.max(...parts.filter((e) => !sums.includes(e)).map(size))];
  })()`);
  await browser.screenshot(fileURLToPath(new URL('./card.png', import.meta.url)));
  console.log(`card.png: the bill ends at ${bill} of ${HEIGHT} px, the lowest part at ${lowest}, the bill's table at ${wide} of ${WIDTH} px across, the furthest part at ${furthest}, the sums at ${sum} px type, the next largest at ${other}${over.length ? `; past their columns: ${over.join(', ')}` : ''}`);
  if (lowest > HEIGHT || furthest > WIDTH || over.length || sum <= other) process.exitCode = 1;
} finally { await browser.close(); }
