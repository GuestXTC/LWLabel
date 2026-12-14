import { test, expect, type Page } from '@playwright/test';

/** Guards the document-tab model through the real bundle: the tab strip is
 *  plain DOM, so these cases need no canvas drawing. */

const tablist = (page: Page) => page.getByRole('tablist', { name: 'Open documents' });

const openFileMenu = async (page: Page) => {
  await page.getByRole('button', { name: 'File', exact: true }).click();
};

const openStarterLibrary = async (page: Page) => {
  await page.getByRole('button', { name: 'Menu', exact: true }).click();
  await page.getByRole('menuitem', { name: /New from template/i }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
};

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'File', exact: true })).toBeVisible();
});

test('File > New on an empty canvas leaves one clean tab', async ({ page }) => {
  await openFileMenu(page);
  await page.getByRole('menuitem', { name: 'New design' }).click();
  const tabs = tablist(page).getByRole('tab');
  await expect(tabs).toHaveCount(1);
  // No dirty marker: creating a document is not an edit.
  await expect(tabs.first().getByLabel('Unsaved')).toHaveCount(0);
  await expect(tabs.first()).toHaveAttribute('aria-selected', 'true');
});

test('a starter template opens as its own tab and keeps the open one', async ({ page }) => {
  await openFileMenu(page);
  await page.getByRole('menuitem', { name: 'New design' }).click();
  await expect(tablist(page).getByRole('tab')).toHaveCount(1);

  await openStarterLibrary(page);
  await page.getByRole('dialog').locator('button.group').first().click();
  await expect(page.getByRole('dialog')).toBeHidden();
  const tabs = tablist(page).getByRole('tab');
  await expect(tabs).toHaveCount(2);
  await expect(tabs.last()).toHaveAttribute('aria-selected', 'true');
});

test('Enter while an IME is composing does not open a template', async ({ page }) => {
  await openStarterLibrary(page);
  const search = page.getByRole('dialog').getByPlaceholder(/Search/i);
  // Opening the browser must not park focus on the header × button.
  await expect(search).toBeFocused();
  await search.fill('label');
  await expect(page.getByRole('dialog').locator('button.group').first()).toBeVisible();
  // A pinyin/kana Enter carries isComposing; it must not fire the shortcut.
  await search.dispatchEvent('keydown', { key: 'Enter', isComposing: true });
  await expect(page.getByRole('dialog')).toBeVisible();
  // Once the IME is done, a plain Enter still opens the first hit.
  await search.press('Enter');
  await expect(page.getByRole('dialog')).toBeHidden();
});

test('closing a dirty tab asks before discarding it', async ({ page }) => {
  await openFileMenu(page);
  await page.getByRole('menuitem', { name: 'New design' }).click();
  const tabs = tablist(page).getByRole('tab');
  await expect(tabs).toHaveCount(1);

  // Adding a page is an edit: the tab must turn dirty.
  await openFileMenu(page);
  await page.getByRole('menuitem', { name: 'Add page' }).click();
  const tab = tabs.first();
  await expect(tab.getByLabel('Unsaved')).toHaveCount(1);

  let asked = 0;
  page.on('dialog', (d) => {
    asked += 1;
    void d.accept();
  });
  await tablist(page).getByRole('button', { name: /^Close/ }).first().click();
  expect(asked).toBe(1);
  await expect(tablist(page).getByRole('tab')).toHaveCount(0);
});

test('declining the discard keeps the dirty tab', async ({ page }) => {
  await openFileMenu(page);
  await page.getByRole('menuitem', { name: 'New design' }).click();
  await openFileMenu(page);
  await page.getByRole('menuitem', { name: 'Add page' }).click();
  const tab = tablist(page).getByRole('tab').first();
  await expect(tab.getByLabel('Unsaved')).toHaveCount(1);

  page.on('dialog', (d) => void d.dismiss());
  await tablist(page).getByRole('button', { name: /^Close/ }).first().click();
  await expect(tablist(page).getByRole('tab')).toHaveCount(1);
  await expect(tablist(page).getByRole('tab').first()).toHaveAttribute('aria-selected', 'true');
});
