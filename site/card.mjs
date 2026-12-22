#!/usr/bin/env node
// card.mjs: writes site/card.png, 1200 x 630, the picture of the page for the README and for a link's preview.
// It is the first screen of index.html in an installed Edge or Chrome. Run it after a change of that screen.

import { fileURLToPath } from 'node:url';
import { launch, sleep } from './tests/cdp.mjs';

const browser = await launch();
try {
  await browser.viewport(1200, 630);
  await browser.open(new URL('./index.html', import.meta.url).href);
  await browser.waitFor('document.body.dataset.ready === "true"');
  // The page's own rule refuses a new style sheet, so each element is set by itself.
  await browser.evaluate(`(() => {
    const set = (sel, css) => { for (const e of document.querySelectorAll(sel)) Object.assign(e.style, css); };
    set('html', { scrollbarWidth: 'none' });
    set('.top nav, .top button', { display: 'none' });
    set('.start', { display: 'none' });
    set('.top', { paddingInline: '36px' });
    set('.hero .words', { paddingInline: '36px' });
    set('.hero .stage', { height: '570px', minHeight: '0' });
    set('.hero .lead', { maxWidth: '17.5em', fontSize: '20px' });
  })()`);
  await sleep(2500);                             // the bars have grown to the end
  await browser.screenshot(fileURLToPath(new URL('./card.png', import.meta.url)));
} finally { await browser.close(); }
