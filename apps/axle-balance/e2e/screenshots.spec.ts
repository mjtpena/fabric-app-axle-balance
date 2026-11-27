/**
 * Redesign screenshots (6 high-signal PNGs).
 * Run: SCREENSHOTS=1 npx playwright test e2e/screenshots.spec.ts
 */
import { test } from '@playwright/test';
import { openApp } from '@x10/shared/e2e';

const ADMIN = 'Maren Lind';

test.describe('light', () => {
  test.use({ colorScheme: 'light' });

  test('stage light', async ({ page }, info) => {
    test.skip(!process.env.SCREENSHOTS, 'Set SCREENSHOTS=1 to capture screenshots');
    const phone = info.project.name === 'phone';
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openApp(page, '/', ADMIN);
    await page.getByTestId('demo-banner').getByRole('button').first().click().catch(() => undefined);
    await page.waitForTimeout(500);
    await page.screenshot({ path: `docs/redesign/${phone ? 'phone' : 'desktop'}-light-stage.png` });
  });

  test('lens digout desktop', async ({ page }, info) => {
    test.skip(!process.env.SCREENSHOTS || info.project.name === 'phone', 'Desktop only');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openApp(page, '/', ADMIN);
    await page.getByTestId('demo-banner').getByRole('button').first().click().catch(() => undefined);
    const tripSelect = page.getByRole('combobox', { name: 'Active trip' });
    const options = await tripSelect.locator('option').allTextContents();
    const idx = options.findIndex((o) => o.includes('TRP-403'));
    if (idx >= 0) await tripSelect.selectOption({ index: idx });
    await page.getByRole('radiogroup', { name: 'Lens' }).getByRole('radio', { name: 'Dig-out' }).click();
    await page.waitForTimeout(500);
    await page.screenshot({ path: 'docs/redesign/desktop-lens.png' });
  });

  test('tool weighbridge desktop', async ({ page }, info) => {
    test.skip(!process.env.SCREENSHOTS || info.project.name === 'phone', 'Desktop only');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openApp(page, '/weighbridge', ADMIN);
    await page.getByTestId('demo-banner').getByRole('button').first().click().catch(() => undefined);
    await page.waitForTimeout(500);
    await page.screenshot({ path: 'docs/redesign/desktop-tool.png' });
  });
});

test.describe('dark', () => {
  test.use({ colorScheme: 'dark' });

  test('stage dark', async ({ page }, info) => {
    test.skip(!process.env.SCREENSHOTS, 'Set SCREENSHOTS=1 to capture screenshots');
    const phone = info.project.name === 'phone';
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openApp(page, '/', ADMIN);
    await page.getByTestId('demo-banner').getByRole('button').first().click().catch(() => undefined);
    await page.waitForTimeout(500);
    await page.screenshot({ path: `docs/redesign/${phone ? 'phone' : 'desktop'}-dark-stage.png` });
  });
});
