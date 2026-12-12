// Run with Node.js and Playwright (Chromium and WebKit).
'use strict';
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const { join } = require('node:path');
const { chromium, webkit } = require('playwright');

async function check(engine) {
  const browser = await engine.launch();
  try {
    for (const width of [320, 360, 375, 390, 428, 768, 1280]) {
      const mobile = width < 768;
      const page = await browser.newPage({ viewport: { width, height: 800 },
        isMobile: mobile, hasTouch: mobile, locale: 'ja-JP' });
      await page.route(/^https?:/, route => route.abort());
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      const open = (file, dir = '.') => page.goto(pathToFileURL(join(dir, file)).href);
      const label = engine.name() + ' ' + width;
      const measure = () => page.evaluate(() => {
        const rect = selector => document.querySelector(selector).getBoundingClientRect();
        const row = rect('.search-row'), input = rect('#townSearch'), clear = rect('#clear');
        return { total: document.documentElement.scrollWidth, over: clear.right - row.right,
          gap: clear.left - input.right, button: clear.width, input: input.width };
      });
      if (process.env.BASELINE && width === 320) {
        await open('town-search.html', process.env.BASELINE);
        console.log(label, 'before', await measure());
      }
      await open('town-search.html');
      const box = await measure();
      console.log(label, box);
      assert.ok(box.total <= width && box.over <= 0.5 && box.gap > 0);
      assert.ok(box.button >= 40 && box.input > 0);
      const input = page.locator('#townSearch');
      const clear = page.getByRole('button', {name: '検索語を消去'});
      const press = locator => mobile ? locator.tap() : locator.click();
      const map = page.locator('#map');
      const view = () => map.getAttribute('viewBox');
      const start = await view();
      for (const term of ['昆陽', 'こや', 'コヤ']) {
        await input.fill(term);
        await press(page.locator('.candidate').filter({hasText: /^昆陽（/}));
        assert.equal(await page.locator('#selectedName').textContent(), '昆陽');
        assert.notEqual(await view(), start);
        await press(clear);
        assert.equal(await input.inputValue(), '');
        assert.equal(await page.locator('.candidate').count(), 0);
        assert.ok(await input.evaluate(el => document.activeElement === el));
      }
      await press(page.locator('#reset'));
      assert.equal(await view(), start);
      await press(page.locator('#plus'));
      assert.notEqual(await view(), start);
      await press(page.locator('#reset'));
      assert.equal(await view(), start);
      assert.deepEqual(errors, []);
      await page.close();
    }
  } finally {
    await browser.close();
  }
}

(async () => {
  for (const engine of [chromium, webkit]) await check(engine);
})().catch(error => { console.error(error); process.exitCode = 1; });
