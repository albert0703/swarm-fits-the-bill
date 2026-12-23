// Screenshots of the page, to look at it. Run `node site/tests/shoot.mjs --help`.
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { findBrowser, launch, sleep } from './cdp.mjs';

const HELP = `node site/tests/shoot.mjs [options]
  --out <folder>     where the PNG files go (default: site-shots in the temp folder)
  --page <path|url>  the page (default: site/index.html)
  --width <list>     window widths (default: 390,1440)
  --scheme <list>    light, dark or both (default: light,dark)
  --selector <css>   one element instead of the whole page
  --window           the first window of the page instead of the whole page
  --log <path>       a log for #folder, may be given several times
  --eval <js>        run in the page before the shot
  --wait <ms>        wait before the shot (default: 300)`;

const { values } = parseArgs({
  options: {
    out: { type: 'string', default: join(tmpdir(), 'site-shots') },
    page: { type: 'string', default: fileURLToPath(new URL('../index.html', import.meta.url)) },
    width: { type: 'string', default: '390,1440' },
    scheme: { type: 'string', default: 'light,dark' },
    selector: { type: 'string' },
    window: { type: 'boolean', default: false },
    log: { type: 'string', multiple: true, default: [] },
    eval: { type: 'string' },
    wait: { type: 'string', default: '300' },
    help: { type: 'boolean', default: false },
  },
});

if (values.help) {
  console.log(HELP);
  process.exit(0);
}
if (!findBrowser()) {
  console.error('no Edge, Chrome or Chromium found; set SITE_BROWSER to its path');
  process.exit(1);
}

const url = /^(https?|file):/.test(values.page) ? values.page : pathToFileURL(resolve(values.page)).href;
if (url.startsWith('file:') && !existsSync(fileURLToPath(url))) {
  console.error(`no page at ${fileURLToPath(url)}`);
  process.exit(1);
}

const HEIGHTS = (width) => (width < 700 ? 844 : 900);
const browser = await launch();
try {
  for (const width of values.width.split(',').map(Number)) {
    for (const scheme of values.scheme.split(',')) {
      const seen = browser.errors.length;
      await browser.viewport(width, HEIGHTS(width), { mobile: width < 700, dark: scheme === 'dark' });
      await browser.open('about:blank');
      await browser.open(url);
      await browser.waitFor('document.body.dataset.ready === "true"', { timeout: 10_000 })
        .catch(() => console.log('body[data-ready] did not appear in 10 s; the shot shows the page as it is'));
      if (values.log.length) {
        await browser.evaluate('document.querySelector("#folder").removeAttribute("webkitdirectory")'); await browser.setFiles('#folder', values.log);
        await sleep(100);
        await browser.waitFor('!document.body.hasAttribute("data-loading")', { timeout: 120_000 });
      }
      if (values.eval) await browser.evaluate(values.eval);
      await sleep(Number(values.wait));
      const path = join(resolve(values.out), `page-${width}-${scheme}.png`);
      await browser.screenshot(path, { full: !values.window && !values.selector, selector: values.selector });
      const sideways = await browser.evaluate('document.documentElement.scrollWidth - document.documentElement.clientWidth');
      console.log(path + (sideways > 0 ? `  (the page scrolls sideways by ${sideways} px)` : ''));
      for (const error of browser.errors.slice(seen)) console.log(`  console error: ${error}`);
    }
  }
} finally {
  await browser.close();
}
