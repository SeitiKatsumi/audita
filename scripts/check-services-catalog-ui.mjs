import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const base = process.env.AUDITA_BASE_URL || 'http://localhost:3000';
assert.ok(['localhost', '127.0.0.1'].includes(new URL(base).hostname));

const browser = await chromium.launch();
try {
  for (const [width, height, route] of [[390, 844, '/'], [320, 568, '/chat'], [1366, 768, '/']]) {
    const mobile = width <= 960;
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: mobile, reducedMotion: 'reduce' });
    await page.goto(base + route + '#central-servicos', { waitUntil: 'domcontentloaded' });
    const filters = page.locator('.services-categories');
    const heading = page.locator('.services-heading');
    const back = heading.locator('.services-back-to-filters');
    await filters.locator('[data-service-category=licitacoes]').waitFor();
    await page.waitForFunction(() => !document.documentElement.classList.contains('app-booting'));
    assert.equal(await back.isVisible(), mobile);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    if (mobile) {
      const sizes = await filters.locator('button:not([data-service-category=all])').evaluateAll(buttons =>
        buttons.map(button => [button.offsetWidth, button.offsetHeight]));
      assert.ok(sizes.every(([w, h]) => Math.abs(w - sizes[0][0]) <= 1 && h >= 44));
    }

    const initialScroll = await page.evaluate(() => scrollY);
    const total = await page.locator('[data-service-card]').count();
    for (const [category, count] of [['bancario', 2], ['licitacoes', 1], ['all', total]]) {
      const button = filters.locator(`[data-service-category="${category}"]`);
      if (mobile) await button.tap();
      else await button.click();
      assert.equal(await button.getAttribute('aria-pressed'), 'true');
      assert.equal(await page.locator('[data-service-card]:visible').count(), count);
      assert.equal(new URL(page.url()).hash, '#central-servicos');
      if (mobile) {
        const { y } = await heading.boundingBox();
        assert.ok(y >= 0 && y < 32, `Results at ${y}px for ${category} on ${width}px`);
        assert.ok(await heading.locator('h2').evaluate(el => el === document.activeElement));
        await back.tap();
        assert.ok(await button.evaluate(el => el === document.activeElement));
      } else {
        assert.equal(await page.evaluate(() => scrollY), initialScroll);
      }
    }
    await page.close();
    console.log('Filtros OK', width, route);
  }
} finally {
  await browser.close();
}
