#!/usr/bin/env node
// card.mjs: writes site/card.png, 1200 x 630, the picture of the page for the README and for a link's preview.
// It is the first block of index.html in an installed Edge or Chrome, laid out for that size: on the left the
// headline, the pay, the job and the five switches, on the right the bill of the four columns and its verdict,
// with larger type and without the small print and the bars.
// It exits 1 when the bill, the verdict or the switches reach past the lower edge, or the bill's table past the
// right edge. Run it after a change of that block.

import { fileURLToPath } from 'node:url';
import { launch, sleep } from './tests/cdp.mjs';

const WIDTH = 1200, HEIGHT = 630;
const browser = await launch();
try {
  await browser.viewport(WIDTH, HEIGHT);
  await browser.open(new URL('./index.html', import.meta.url).href);
  await browser.waitFor('document.body.dataset.ready === "true"');
  // The page's own rule refuses a new style sheet, so each element is set by itself.
  await browser.evaluate(`(() => {
    const set = (sel, css) => { for (const e of document.querySelectorAll(sel)) Object.assign(e.style, css); };
    set('html', { scrollbarWidth: 'none' });
    set('.top nav, .top button, #bill .lead, #bill .there, #work-more, #bill details, .designs .note, .designs .lines, .designs .loses, #links, #loss, #bill .at, #bill thead th small, #bill tbody tr:not(.sum):not(:first-child) th small, .bars, #slip-note, .copyrow', { display: 'none' });
    set('.top', { padding: '16px 28px 12px' });
    set('.top .name', { fontSize: '28px' });
    set('.top .name small', { fontSize: '18px', display: 'inline' });
    set('#bill', { padding: '0' });
    set('#bill .wrap', { display: 'grid', gridTemplateColumns: '352px minmax(0, 1fr)', gridTemplateRows: 'auto 1fr', columnGap: '32px', width: 'auto', paddingInline: '48px' });
    set('#bill .head', { display: 'block', gridArea: '1 / 1' });
    set('#bill h1', { fontSize: '66px', marginBottom: '0' });
    set('.order', { gridArea: '2 / 1', marginTop: '22px' });
    set('.jobs', { gridTemplateColumns: 'minmax(0, 1fr)', gap: '10px' });
    set('.field label', { fontSize: '19px' });
    set('.field output', { fontSize: '32px' });
    set('#work', { fontSize: '24px' });
    set('.designs', { marginTop: '18px' });
    set('.designs legend', { fontSize: '18px', marginBottom: '6px' });
    set('#designs', { display: 'block' });
    set('.design', { paddingBlock: '6px', alignItems: 'center' });
    set('.design b', { fontSize: '17px' });
    set('.till', { display: 'block', gridArea: '1 / 2 / span 2', marginTop: '0' });
    set('#slip', { padding: '12px 20px 22px' });
    set('#slip .title', { fontSize: '32px', marginBottom: '6px' });
    set('#slip table', { fontSize: '19px' });
    set('#slip thead td', { width: '34%' });
    set('#slip thead th', { fontSize: '18px' });
    set('#slip .sum td', { fontSize: '44px' });
    set('#slip th, #slip td', { paddingBlock: '4px' });
    set('#slip tbody tr:first-child > *', { paddingTop: '8px' });
    set('#slip tbody tr:last-child > *', { paddingBottom: '8px' });
    set('#verdict', { fontSize: '36px', marginTop: '12px' });
    set('#verdict-more', { fontSize: '18px', marginTop: '6px' });
  })()`);
  await sleep(1000);
  const [bill, lowest, wide] = await browser.evaluate(`[
    Math.ceil(document.querySelector('#slip').getBoundingClientRect().bottom),
    Math.ceil(Math.max(...[...document.querySelectorAll('#slip, #verdict-more, #designs')].map((e) => e.getBoundingClientRect().bottom))),
    Math.ceil(document.querySelector('#slip table').getBoundingClientRect().right)]`);
  await browser.screenshot(fileURLToPath(new URL('./card.png', import.meta.url)));
  console.log(`card.png: the bill ends at ${bill} of ${HEIGHT} px, the lowest part at ${lowest}, the bill's table at ${wide} of ${WIDTH} px across`);
  if (lowest > HEIGHT || wide > WIDTH) process.exitCode = 1;
} finally { await browser.close(); }
