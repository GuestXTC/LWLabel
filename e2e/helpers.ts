import { expect, type Page } from '@playwright/test';

/**
 * Loads the app and leaves the editor open.
 *
 * A fresh profile starts on the "No label open" start page, which covers the
 * canvas, so drags, rulers and the palette-to-canvas drop helpers time out.
 * Specs that work on the canvas call this instead of `page.goto('/')`; specs
 * that import a design through the File menu keep the plain goto.
 *
 * A blank document is not persisted, so every navigation lands on the start
 * page again and the click below always has to happen.
 */
export async function openBlankLabel(page: Page): Promise<void> {
  await page.goto('/');
  const welcome = page.getByRole('heading', { name: 'No label open' });
  if (await welcome.isVisible().catch(() => false)) {
    // "New label" opens the guided size dialog; "Create label" accepts its
    // defaults and is what actually mounts the canvas.
    await page.getByRole('button', { name: /New label/ }).click();
    await page.getByRole('button', { name: 'Create label' }).click();
    await expect(welcome).toBeHidden();
  }
  // The canvas is the thing every caller needs. The File button is not usable
  // as a readiness probe: at narrow viewports the ribbon collapses it into the
  // Menu overflow.
  await expect(page.locator('.konvajs-content')).toBeVisible();
}