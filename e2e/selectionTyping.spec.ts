import { test, expect, type Page } from '@playwright/test';
import { openBlankLabel } from './helpers';

async function dropOnCanvas(page: Page, entry: string) {
  const row = page.getByText(entry, { exact: true }).first();
  // The palette scrolls: shapes fill the panel, so Text and the code groups sit
  // below the fold until the row is brought into view.
  await row.scrollIntoViewIfNeeded();
  await expect(row).toBeVisible();
  const from = await row.boundingBox();
  const canvas = await page.locator('.konvajs-content').boundingBox();
  if (!from || !canvas) throw new Error('Palette row or canvas is missing');
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(canvas.x + canvas.width / 2, canvas.y + canvas.height / 2, { steps: 15 });
  await page.mouse.up();
}

function nodeCenter(page: Page, type: 'Text' | 'Image', text?: string) {
  return page.locator('.konvajs-content').evaluate((canvas, wanted) => {
    interface Node {
      text?: () => string;
      getClientRect: () => { x: number; y: number; width: number; height: number };
    }
    const stage = (window as unknown as { Konva?: { stages: { find: (type: string) => Node[] }[] } }).Konva?.stages[0];
    const node = stage?.find(wanted.type).find((n) => wanted.text === undefined || n.text?.() === wanted.text);
    if (!node) throw new Error(`${wanted.type} ${wanted.text ?? ''} is missing from the canvas`);
    const { x, y, width, height } = node.getClientRect();
    const { left, top } = canvas.getBoundingClientRect();
    return { x: left + x + width / 2, y: top + y + height / 2 };
  }, { type, text });
}

function canvasHasText(page: Page, text: string) {
  return page.locator('.konvajs-content').evaluate((canvas, wanted) => {
    interface Node {
      text?: () => string;
    }
    const stage = (window as unknown as { Konva?: { stages: { find: (type: string) => Node[] }[] } }).Konva?.stages[0];
    return stage?.find('Text').some((n) => n.text?.() === wanted) ?? false;
  }, text);
}

for (const collapsed of [false, true]) {
  test(`typing immediately after a text drop works with Properties ${collapsed ? 'collapsed' : 'open'}`, async ({ page }) => {
    await page.addInitScript((closed) => localStorage.setItem('zpl-panel-right', closed ? '1' : '0'), collapsed);
    await openBlankLabel(page);
    if (!collapsed) await page.getByRole('searchbox').fill('text');
    await dropOnCanvas(page, 'Text');

    // Text drops open the in-place editor directly on the label.
    const editor = page.getByRole('textbox', { name: 'Edit text' });
    await expect(editor).toBeFocused();
    await page.keyboard.press('g');
    await expect(editor).toHaveValue('g');
    await editor.pressSequentially('Sr 123x');
    await page.keyboard.press('Backspace');
    await page.keyboard.insertText('€');
    await expect(editor).toHaveValue('gSr 123€');

    await page.keyboard.press('Enter');
    await expect(editor).toBeHidden();

    await page.getByRole('region', { name: 'Label', exact: true }).focus();
    await page.keyboard.press('Enter');
    await expect(editor).toBeFocused();
    await page.keyboard.press('Enter');

    await page.getByRole('region', { name: 'ZPL' }).getByRole('button', { name: 'Expand' }).click();
    const output = page.getByRole('region', { name: 'ZPL' }).getByRole('textbox');
    await expect(output).toContainText('^FDgSr 123');
  });
}

test('a Code 128 drop keeps the open tab, and Enter and double-click open the content field', async ({ page }) => {
  await openBlankLabel(page);
  const grid = page.getByRole('button', { name: 'Grid', exact: true });
  const gridBefore = await grid.getAttribute('aria-pressed');
  const layers = page.getByRole('tab', { name: 'Layers' });
  await layers.click();
  await dropOnCanvas(page, 'Code 128');
  await page.keyboard.press('g');
  await expect(grid).toHaveAttribute('aria-pressed', gridBefore === 'true' ? 'false' : 'true');
  await expect(layers).toHaveAttribute('aria-selected', 'true');
  const editor = page.getByRole('textbox', { name: 'Type text or insert a variable…' });

  await page.getByRole('region', { name: 'Label', exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect(editor).toBeFocused();
  await page.keyboard.type('ABC 123');
  await expect(editor).toHaveText('ABC 123');

  const point = await nodeCenter(page, 'Image');
  await page.mouse.dblclick(point.x, point.y);
  await expect(editor).toBeFocused();
  await expect.poll(() => page.evaluate(() => window.getSelection()?.toString())).toBe('ABC 123');
  await page.keyboard.press('x');
  await expect(editor).toHaveText('x');
});

test('a serial text drop selects its start value', async ({ page }) => {
  await openBlankLabel(page);
  await page.getByRole('searchbox').fill('serial');
  await dropOnCanvas(page, 'Serial');
  const seed = page.getByRole('textbox', { name: 'Edit text' });
  await expect(seed).toBeFocused();
  await expect(seed).toHaveValue('001');
  // Outlasts the window the drop shield in LabelCanvas covers.
  await page.waitForTimeout(100);
  expect(await seed.evaluate((field: HTMLTextAreaElement) => [field.selectionStart, field.selectionEnd])).toEqual([0, 3]);
});

test('Enter opens the in-place editor while the ZPL panel is expanded', async ({ page }) => {
  await openBlankLabel(page);
  await dropOnCanvas(page, 'Text');
  const editor = page.getByRole('textbox', { name: 'Edit text' });
  await expect(editor).toBeFocused();
  await page.getByRole('region', { name: 'ZPL' }).getByRole('button', { name: 'Expand' }).click();
  await expect(page.getByRole('listbox')).toBeVisible();
  await page.getByRole('region', { name: 'Label', exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect(editor).toBeFocused();
});

test('Enter stays with an open context menu', async ({ page }) => {
  await openBlankLabel(page);
  await dropOnCanvas(page, 'Text');
  const editor = page.getByRole('textbox', { name: 'Edit text' });
  await expect(editor).toBeFocused();
  await page.keyboard.type('Hello');
  await expect(editor).toHaveValue('Hello');
  await page.keyboard.press('Enter');
  await expect(editor).toBeHidden();
  const point = await nodeCenter(page, 'Text', 'Hello');
  await page.getByRole('region', { name: 'Label', exact: true }).focus();
  await page.mouse.click(point.x, point.y, { button: 'right' });
  await expect(page.getByRole('menu')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(editor).toBeHidden();
});

test('a right-click straight after a click opens only the context menu', async ({ page }) => {
  await openBlankLabel(page);
  await dropOnCanvas(page, 'Code 128');
  const layers = page.getByRole('tab', { name: 'Layers' });
  await layers.click();
  const point = await nodeCenter(page, 'Image');
  await page.mouse.click(point.x, point.y);
  await page.mouse.click(point.x, point.y, { button: 'right' });
  await expect(page.getByRole('menu')).toBeVisible();
  await expect(layers).toHaveAttribute('aria-selected', 'true');
});

test('a selected text field leaves the menu and canvas keys available', async ({ page }) => {
  await openBlankLabel(page);
  await dropOnCanvas(page, 'Text');
  const editor = page.getByRole('textbox', { name: 'Edit text' });
  await expect(editor).toBeFocused();
  await page.keyboard.type('Hello');
  await expect(editor).toHaveValue('Hello');

  // The rotation picker exists twice — the text formatting toolbar and the
  // Properties panel — so pin the toolbar copy.
  const rotation = page
    .getByRole('toolbar', { name: 'Text formatting' })
    .getByRole('button', { name: 'Rotation', exact: true });
  await rotation.click();
  await expect(page.getByRole('listbox')).toBeFocused();
  await page.keyboard.press('1');
  await page.keyboard.press('Enter');
  await expect(rotation).toHaveText('180°');
  await rotation.click();
  await expect(page.getByRole('listbox')).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Space');
  await expect(rotation).toHaveText('90°');
  await expect(editor).toBeHidden();
  expect(await canvasHasText(page, 'Hello')).toBe(true);

  await page.getByRole('button', { name: 'File', exact: true }).click();
  await expect(page.getByRole('menu')).toBeFocused();
  await page.keyboard.press('i');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();

  const canvas = page.getByRole('region', { name: 'Label', exact: true });
  await canvas.focus();
  for (const [key, name] of [['g', 'Grid'], ['s', 'Snap']]) {
    const button = page.getByRole('button', { name, exact: true });
    const pressed = await button.getAttribute('aria-pressed');
    await page.keyboard.press(key);
    await expect(button).toHaveAttribute('aria-pressed', pressed === 'true' ? 'false' : 'true');
  }
  await page.keyboard.press('r');
  await expect(page.getByRole('button', { name: 'Rotate view' })).toContainText('90°');
  await page.keyboard.down('Space');
  await expect(canvas).toHaveCSS('cursor', 'grab');
  await page.keyboard.up('Space');
  expect(await canvasHasText(page, 'Hello')).toBe(true);
  await page.keyboard.press('Backspace');
  await expect.poll(() => canvasHasText(page, 'Hello')).toBe(false);
});

test('double-click and Enter preserve an imported field binding', async ({ page }) => {
  await openBlankLabel(page);
  await page.getByRole('button', { name: 'File', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Import ZPL' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox').fill('^XA\n^FO50,50^A0N,30,0^FN1^FDJohn Doe^FS\n^XZ');
  await dialog.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(dialog).toBeHidden();

  const point = await nodeCenter(page, 'Text', 'John Doe');
  const editor = page.getByRole('textbox', { name: 'Edit text' });
  await page.mouse.dblclick(point.x, point.y);
  await expect(editor).toBeFocused();
  await expect(editor).toHaveValue('«field_1»');
  await page.keyboard.press('Escape');
  await expect(editor).toBeHidden();
  await page.mouse.click(point.x, point.y);
  await expect(page.getByRole('region', { name: 'Label', exact: true })).toBeFocused();
  await page.keyboard.press('g');
  await page.keyboard.press('Enter');
  await expect(editor).toBeFocused();
  await expect(editor).toHaveValue('«field_1»');

  await page.getByRole('region', { name: 'ZPL' }).getByRole('button', { name: 'Expand' }).click();
  const output = page.getByRole('region', { name: 'ZPL' }).getByRole('textbox');
  await expect(output).toContainText('^FN1^FDJohn Doe^FS');
});
