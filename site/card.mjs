#!/usr/bin/env node
// card.mjs: writes site/card.png, 1200 x 630, the picture of the page for the README and for a link's preview.
// It is the first screen of index.html in an installed Edge or Chrome: the headline, the two sliders and the bill,
// with larger type and without the small print and the bars under the sum, so that the bill stands in it whole.
// It exits 1 when the bill reaches past the lower edge. Run it after a change of that screen.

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
    set('.top nav, .top button, #bill .lead, #size-more, #bill .at, #bill th small, #pair, .pairkey, .copyrow', { display: 'none' });
    set('.top', { padding: '16px 28px 10px' });
    set('.top .name', { fontSize: '28px' });
    set('.top .name small', { fontSize: '18px' });
    set('#bill', { paddingTop: '0' });
    set('.till', { alignItems: 'center', paddingInline: '28px' });
    set('#bill h1', { fontSize: '96px', marginBottom: '0' });
    set('.order', { gap: '40px', marginTop: '46px' });
    set('.field label', { fontSize: '23px' });
    set('.field output', { fontSize: '40px' });
    set('.slip', { position: 'static' });
    set('#slip', { padding: '18px 34px 30px' });
    set('#slip .title', { fontSize: '40px', marginBottom: '6px' });
    set('#slip table', { fontSize: '20px' });
    set('#slip thead th', { fontSize: '17px' });
    set('#slip th, #slip td', { paddingBlock: '3px' });
    set('#slip tbody tr:first-child > *', { paddingTop: '9px' });
    set('#slip tbody tr:last-child > *', { paddingBottom: '9px' });
    set('#verdict', { fontSize: '43px', paddingTop: '12px' });
    set('#verdict-more', { fontSize: '18px', marginTop: '8px' });
  })()`);
  await sleep(1000);
  const bottom = await browser.evaluate(`Math.ceil(document.querySelector('#slip').getBoundingClientRect().bottom)`);
  await browser.screenshot(fileURLToPath(new URL('./card.png', import.meta.url)));
  console.log(`card.png: the bill ends at ${bottom} of ${HEIGHT} px`);
  if (bottom > HEIGHT) process.exitCode = 1;
} finally { await browser.close(); }
