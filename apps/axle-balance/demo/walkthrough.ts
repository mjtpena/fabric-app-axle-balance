import type { DemoScript } from '@x10/shared/demo';

export const script: DemoScript = {
  title: 'Axle Balance — Trailer Load Plan',
  scenes: [
    {
      name: 'The balance beam',
      say: 'When the winter rush hits the loading bay, heavy pallets end up at the rear and bury the first drop.',
      run: async ({ page }) => {
        await page.goto('/');
        await page.getByRole('img', { name: /Trailer balance beam/ }).waitFor();
      },
    },
    {
      name: 'Today alerts',
      say: 'Axle Balance flags trips leaving within four hours that are over their legal axle limit or out of LIFO order.',
      run: async ({ page }) => {
        await page.getByRole('button', { name: /TRP-402 axle over limit/ }).click();
      },
    },
    {
      name: 'Lens switch',
      say: 'Switch to the Dig-out lens to see which pallets would have to come off the trailer first.',
      run: async ({ page }) => {
        await page.getByRole('radiogroup', { name: 'Lens' }).getByRole('radio', { name: 'Dig-out' }).click();
      },
    },
    {
      name: 'Optimise load',
      say: 'One click re-slots every stop from nose to doors, moves weight inside the legal ticks, and keeps fragile freight unstacked.',
      run: async ({ page }) => {
        await page.getByRole('button', { name: 'Optimise load' }).click();
      },
    },
    {
      name: 'Loader mode',
      say: 'Switch to Loader view to step through the bay sequence in ascending slot order.',
      run: async ({ page }) => {
        await page.getByRole('radio', { name: 'Loader' }).click();
        await page.getByRole('button', { name: 'Next pallet' }).click();
      },
    },
    {
      name: 'Weighbridge check',
      say: 'At the gate, the weighbridge compares actual axle loads against the prediction and flags any variance over three percent.',
      run: async ({ page }) => {
        await page.getByRole('link', { name: 'Weighbridge' }).click();
        await page.getByRole('heading', { name: 'Weighbridge' }).waitFor();
      },
    },
  ],
};
