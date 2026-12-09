import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';

const artifactRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const viteConfig = path.join(artifactRoot, 'vite.config.ts');
const chromiumPath = process.env.CHROMIUM_PATH
  || (existsSync('/repl/tools/bin/chromium') ? '/repl/tools/bin/chromium' : undefined);

async function getAvailablePort() {
  const listener = net.createServer();
  await new Promise((resolve, reject) => {
    listener.once('error', reject);
    listener.listen(0, '127.0.0.1', resolve);
  });
  const { port } = listener.address();
  await new Promise((resolve, reject) => listener.close((error) => error ? reject(error) : resolve()));
  return port;
}

function readBox(element) {
  const bounds = element.getBoundingClientRect();
  return {
    left: bounds.left,
    right: bounds.right,
    top: bounds.top,
    bottom: bounds.bottom,
    width: bounds.width,
    height: bounds.height,
  };
}

function assertInsideViewport(box, width, label) {
  assert.ok(box.width > 0 && box.height > 0, `${label} has no visible size`);
  assert.ok(box.left >= 0, `${label} is clipped off the left edge`);
  assert.ok(box.right <= width, `${label} is clipped off the right edge`);
}

function assertNoOverlap(first, second, label) {
  const overlaps = first.left < second.right
    && first.right > second.left
    && first.top < second.bottom
    && first.bottom > second.top;
  assert.ok(!overlaps, `${label} overlap`);
}

let server;
let browser;

try {
  const port = await getAvailablePort();
  process.env.PORT = String(port);
  process.env.BASE_PATH = '/';
  server = await createServer({
    configFile: viteConfig,
    server: { host: '127.0.0.1', port, strictPort: true },
  });
  await server.listen();

  browser = await chromium.launch({
    headless: true,
    executablePath: chromiumPath,
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });

  const page = await browser.newPage({ viewport: { width: 360, height: 900 } });
  const appUrl = `http://127.0.0.1:${port}/`;
  await page.goto(appUrl, { waitUntil: 'domcontentloaded' });
  await page.locator('.home-nav').waitFor({ state: 'visible' });

  for (const width of [360, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.evaluate(() => document.fonts.ready);

    const header = page.locator('.home-nav');
    const lockup = page.locator('[data-testid="link-brand-home"]');
    const logo = lockup.locator('.home-brand-logo');
    const wordmark = lockup.locator('.home-brand-wordmark');
    const brandText = wordmark.locator('strong');
    const brandSubtext = wordmark.locator('small');
    const mobileToggle = page.locator('[data-testid="button-mobile-menu"]');
    const desktopNav = page.locator('.home-nav-links');

    assert.equal(await page.locator('[data-testid="page-home-dashboard"]').count(), 1, 'home page did not render');
    assert.equal(await brandText.textContent(), 'SuiBets', 'brand name changed or is missing');
    assert.equal(await brandSubtext.textContent(), 'ROYALE', 'brand descriptor changed or is missing');
    assert.match(await logo.getAttribute('src'), /suibets-royale-logo\.png$/, 'the existing logo asset is not used');
    assert.equal(await logo.evaluate((image) => image.complete && image.naturalWidth > 0), true, 'logo image did not load');

    const lockupBox = await lockup.evaluate(readBox);
    const headerBox = await header.evaluate(readBox);
    assertInsideViewport(lockupBox, width, `Brand lockup at ${width}px`);
    assert.ok(
      lockupBox.left >= headerBox.left
        && lockupBox.right <= headerBox.right
        && lockupBox.top >= headerBox.top
        && lockupBox.bottom <= headerBox.bottom,
      `Brand lockup is clipped by the header at ${width}px`,
    );

    for (const [label, locator, minimumFontSize] of [
      ['Wordmark', brandText, 12],
      ['Brand descriptor', brandSubtext, 7],
    ]) {
      const details = await locator.evaluate((element) => {
        const style = getComputedStyle(element);
        const bounds = element.getBoundingClientRect();
        return {
          box: {
            left: bounds.left,
            right: bounds.right,
            top: bounds.top,
            bottom: bounds.bottom,
            width: bounds.width,
            height: bounds.height,
          },
          fontSize: Number.parseFloat(style.fontSize),
          visibility: style.visibility,
          opacity: Number.parseFloat(style.opacity),
          scrollWidth: element.scrollWidth,
          clientWidth: element.clientWidth,
        };
      });
      assertInsideViewport(details.box, width, `${label} at ${width}px`);
      assert.ok(details.fontSize >= minimumFontSize, `${label} is too small to read at ${width}px`);
      assert.equal(details.visibility, 'visible', `${label} is hidden at ${width}px`);
      assert.ok(details.opacity > 0, `${label} is transparent at ${width}px`);
      assert.ok(details.scrollWidth <= details.clientWidth + 1, `${label} is clipped at ${width}px`);
    }

    if (width < 768) {
      assert.equal(await mobileToggle.isVisible(), true, `mobile menu control is missing at ${width}px`);
      assert.equal(await desktopNav.isVisible(), false, `desktop navigation is visible at ${width}px`);
      const toggleBox = await mobileToggle.evaluate(readBox);
      assertInsideViewport(toggleBox, width, `Mobile menu control at ${width}px`);
      assertNoOverlap(lockupBox, toggleBox, `Brand and mobile menu at ${width}px`);

      await mobileToggle.click();
      const mobileMenu = page.locator('.home-mobile-menu');
      await mobileMenu.waitFor({ state: 'visible' });
      assert.ok(await mobileMenu.locator('a').count() > 0, 'opening the mobile menu showed no navigation links');
      for (const link of await mobileMenu.locator('a').all()) {
        const linkBox = await link.evaluate(readBox);
        assertInsideViewport(linkBox, width, `Mobile navigation link at ${width}px`);
      }
      await mobileToggle.click();
      await mobileMenu.waitFor({ state: 'hidden' });
    } else {
      assert.equal(await desktopNav.isVisible(), true, `desktop navigation is missing at ${width}px`);
      const toggleVisible = await mobileToggle.isVisible();
      const toggleBox = toggleVisible ? await mobileToggle.evaluate(readBox) : null;
      if (toggleBox) assertInsideViewport(toggleBox, width, `Menu control at ${width}px`);

      const links = await desktopNav.locator('a').all();
      assert.ok(links.length > 0, `desktop navigation has no links at ${width}px`);
      let previousLinkBox;
      for (const link of links) {
        const linkBox = await link.evaluate(readBox);
        assertInsideViewport(linkBox, width, `Desktop navigation link at ${width}px`);
        assertNoOverlap(lockupBox, linkBox, `Brand and navigation at ${width}px`);
        if (toggleBox) assertNoOverlap(toggleBox, linkBox, `Menu control and navigation at ${width}px`);
        if (previousLinkBox) {
          assertNoOverlap(previousLinkBox, linkBox, `Navigation links at ${width}px`);
        }
        previousLinkBox = linkBox;
      }
    }

    console.log(`Home header passed at ${width}px`);
  }
} finally {
  await browser?.close();
  await server?.close();
}
