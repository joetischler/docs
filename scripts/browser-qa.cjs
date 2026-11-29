const assert = require('node:assert/strict');
const { mkdir } = require('node:fs/promises');
const { chromium } = require('playwright');

const routes = ['/', '/services', '/ventures', '/about', '/contact'];
const base = process.env.SITE_URL || 'http://localhost:3000';

async function checkContact(page) {
  const form = page.locator('form');
  const choices = form.getByRole('checkbox');
  assert.equal(await choices.count(), 9);
  await choices.first().focus();
  await page.keyboard.press('Space');
  assert.ok(await choices.first().isChecked(), 'Interest must be keyboard-selectable');

  const fields = await form.evaluate(element => {
    element.elements.namedItem('name').value = 'Healthstack QA';
    element.elements.namedItem('email').value = 'qa@example.com';
    return {
      action: element.action,
      valid: element.checkValidity(),
      interest: new FormData(element).get('AI Factory'),
    };
  });
  assert.deepEqual(fields, {
    action: 'https://formsubmit.co/joe@healthstack.co',
    valid: true,
    interest: 'Interested',
  });
  assert.ok(await page.locator('.hs-page a[href="mailto:joe@healthstack.co"]:visible').count(), 'Missing visible email fallback');
}

async function checkHeroMotion(page) {
  const artwork = page.getByRole('slider', { name: 'Rotate the architectural H' });
  await artwork.waitFor({ timeout: 10000 });
  assert.equal(await artwork.getByRole('button', { name: 'Expand image' }).count(), 0);
  await artwork.press('ArrowRight');
  assert.ok(Number(await artwork.getAttribute('aria-valuenow')) > 0, 'Artwork must turn from the keyboard');
  const pixels = await artwork.locator('canvas').evaluate(canvas => {
    const middle = Math.floor(canvas.width / 2);
    return Array.from(canvas.getContext('2d').getImageData(middle, middle, 1, 1).data);
  });
  assert.ok(pixels[1] > 140 && pixels[3] === 255, 'The moving artwork must render the lime center');
  await artwork.press('Home');
  assert.equal(await artwork.getAttribute('aria-valuenow'), '0');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await artwork.waitFor({ state: 'detached', timeout: 5000 });
  assert.equal(await page.locator('.hs-hero-art').evaluate(img => getComputedStyle(img).opacity), '1');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
}

async function run() {
  await mkdir('screenshots', { recursive: true });
  const browser = await chromium.launch({ headless: true });
  const failures = [];
  try {
    for (const width of [390, 1440]) {
      for (const colorScheme of ['light']) { // Proof is light-only (appearance.strict)
        const page = await browser.newPage({ viewport: { width, height: 900 }, colorScheme });
        await page.addInitScript(theme => localStorage.setItem('isDarkMode', theme), colorScheme);
        for (const route of routes) {
          const name = route.slice(1) || 'home';
          try {
            const response = await page.goto(base + route, { waitUntil: 'domcontentloaded' });
            assert.ok(response?.ok(), 'Page returned an HTTP error');
            await page.locator('h1').first().waitFor({ state: 'visible', timeout: 15000 });
            assert.equal(await page.locator('html').evaluate(html => html.classList.contains('dark')), colorScheme === 'dark');
            assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 2), false, 'Horizontal overflow');

            if (route === '/') {
              if (await page.locator('.hs-hero-art').count()) await page.locator('.hs-hero-art').evaluate(img => img.decode());
              if (width === 1440) {
                for (const label of ['Services', 'Ventures', 'About', 'Contact']) {
                  assert.ok(await page.getByRole('link', { name: label, exact: true }).first().isVisible(), `Missing desktop navigation link: ${label}`);
                }
              }
            }
            if (route === '/' || route === '/ventures') {
              const logos = page.locator('.hs-company-grid img');
              assert.equal(await logos.count(), 6);
              await logos.evaluateAll(images => Promise.all(images.map(img => img.decode())));
            }

            const prefix = colorScheme === 'dark' ? `${width}-dark` : width;
            await page.screenshot({ path: `screenshots/${prefix}-${name}.png`, fullPage: true });
            if (route === '/' && colorScheme === 'light' && await page.locator('.hs-hero-sculpture').count()) await checkHeroMotion(page);
            if (route === '/contact') await checkContact(page);
          } catch (error) {
            failures.push(`${width} ${colorScheme} ${route}: ${error.message}`);
          }
        }
        await page.close();
      }
    }
  } finally {
    await browser.close();
  }
  assert.equal(failures.length, 0, failures.join('\n'));
}

run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
