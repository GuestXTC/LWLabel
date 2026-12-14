import { test, expect, type Page } from '@playwright/test';
import { openBlankLabel } from './helpers';

// jsdom loads no stylesheet, so only the browser shows whether a class produced a rule.

const accentDim = async (page: Page) => {
  const colour = await page.evaluate(() => {
    const probe = document.createElement('div');
    probe.style.backgroundColor = 'var(--color-accent-dim)';
    document.body.append(probe);
    const resolved = getComputedStyle(probe).backgroundColor;
    probe.remove();
    return resolved;
  });
  expect(colour).not.toBe('rgba(0, 0, 0, 0)');
  return colour;
};

test('a pressed view toggle gets the accent underline', async ({ page }) => {
  await openBlankLabel(page);
  const favorites = page
    .getByRole('group', { name: 'Palette view' })
    .getByRole('button', { name: 'Favorites', exact: true });
  await favorites.click();
  await expect(favorites).toHaveAttribute('aria-pressed', 'true');
  const accent = await page.evaluate(() => {
    const probe = document.createElement('div');
    probe.style.color = 'var(--color-accent)';
    document.body.append(probe);
    const resolved = getComputedStyle(probe).color;
    probe.remove();
    return resolved;
  });
  expect(accent).not.toBe('rgba(0, 0, 0, 0)');
  await expect(favorites).toHaveCSS('color', accent);
});

test('the data mode badge gets the dim accent background in preview mode', async ({ page }) => {
  await openBlankLabel(page);
  await page.getByRole('tab', { name: 'Variables' }).click();
  await page.getByRole('button', { name: 'Add variable' }).click();
  const sidebar = page.locator('aside').filter({ has: page.getByRole('tablist') });
  const badge = sidebar.getByRole('button', { name: 'Preview', exact: true });
  await expect(badge).toHaveCSS('background-color', await accentDim(page));
});
