import { expect, test } from '@playwright/test';
import { openApp } from '@x10/shared/e2e';

const ADMIN = 'Maren Lind';

test.describe('Axle Balance E2E & Acceptance Criteria', () => {
  test('smoke: loads beam, switches lenses, Today focuses trip, list view & ?nowebgl work with zero console errors', async ({
    page,
  }, info) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await openApp(page, '/?nowebgl', ADMIN);
    await expect(page.getByRole('img', { name: /Trailer balance beam/ })).toBeVisible();

    // Switch lens
    await page.getByRole('radiogroup', { name: 'Lens' }).getByRole('radio', { name: 'Dig-out' }).click();
    await expect(page.getByRole('radiogroup', { name: 'Lens' }).getByRole('radio', { name: 'Dig-out' })).toBeChecked();

    // Today item focuses TRP-402
    if (info.project.name === 'phone') {
      await page.getByRole('button', { name: /^Today/ }).click();
    }
    await page.getByRole('button', { name: /TRP-402 axle over limit/ }).click();
    await expect(page.getByRole('combobox', { name: 'Active trip' })).toHaveValue(/.+/);

    // List view shows the same pallets
    await page.getByRole('radio', { name: 'List' }).click();
    await expect(page.getByRole('table')).toBeVisible();
    await expect(page.getByText('EST-01')).toBeVisible();

    expect(errors).toEqual([]);
  });

  test('AC2 & AC3: Optimise load brings over-limit TRP-402 within limits with 0 LIFO violations', async ({ page }) => {
    await openApp(page, '/', ADMIN);
    // Select TRP-402 (over limit)
    const tripSelect = page.getByRole('combobox', { name: 'Active trip' });
    const options = await tripSelect.locator('option').allTextContents();
    const t2Index = options.findIndex((o) => o.includes('TRP-402'));
    expect(t2Index).toBeGreaterThanOrEqual(0);
    await tripSelect.selectOption({ index: t2Index });

    await expect(page.getByText(/Over limit/)).toBeVisible();
    await page.getByRole('button', { name: 'Optimise load' }).click();
    await expect(page.getByText(/Within limits · 0 LIFO/)).toBeVisible();
  });

  test('AC4: Loader mode steps through pallets in ascending slot order', async ({ page }) => {
    await openApp(page, '/', ADMIN);
    await page.getByRole('radio', { name: 'Loader' }).click();
    const stepper = page.getByTestId('loader-stepper');
    await expect(stepper).toBeVisible();
    await expect(stepper).toContainText('Load step 1 of');
    await stepper.getByRole('button', { name: 'Next pallet' }).click();
    await expect(stepper).toContainText('Load step 2 of');
  });

  test('AC5: Weighbridge flags seeded 4% off reading as suspect and verifies a 2% reading', async ({ page }) => {
    await openApp(page, '/weighbridge', ADMIN);
    // TRP-402 departs soonest (2h) so it is selected first and has a 4.2% weighing -> Suspect
    await expect(page.getByText(/Suspect weights/)).toBeVisible();

    // Switch to TRP-401 (departs in 6h) which has a ~1.8% weighing -> Verified
    const tripSelect = page.getByRole('combobox', { name: 'Trip' });
    const options = await tripSelect.locator('option').allTextContents();
    const t1Index = options.findIndex((o) => o.includes('TRP-401'));
    expect(t1Index).toBeGreaterThanOrEqual(0);
    await tripSelect.selectOption({ index: t1Index });
    await expect(page.getByText('Verified')).toBeVisible();
  });
});
