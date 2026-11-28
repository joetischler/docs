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

async function run() {
  await mkdir('screenshots', { recursive: true });
  const browser = await chromium.launch({ headless: true });
  const failures = [];
  try {
    for (const width of [390, 1440]) {
      for (const colorScheme of ['light', 'dark']) {
        const page = await browser.newPage({ viewport: { width, height: 900 }, colorScheme });
        for (const route of routes) {
          const name = route.slice(1) || 'home';
          try {
            const response = await page.goto(base + route, { waitUntil: 'domcontentloaded' });
            assert.ok(response?.ok(), 'Page returned an HTTP error');
            await page.locator('h1').first().waitFor({ state: 'visible', timeout: 15000 });
            assert.equal(await page.locator('html').evaluate(html => html.classList.contains('dark')), colorScheme === 'dark');
            assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 2), false, 'Horizontal overflow');

            if (route === '/') {
              await page.locator('.hs-hero-art').evaluate(img => img.decode());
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
