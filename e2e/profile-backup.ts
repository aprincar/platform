import { expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

export async function exportData(page: Page) {
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Exportar cópia dos dados' }).click();
  const file = await (await download).path();
  expect(file).toBeTruthy();
  const data = JSON.parse(await readFile(file!, 'utf8'));
  for (const privateKey of ['settings', 'parentPin', 'parentPinLock', 'mutationReceipts', 'extensionCache'])
    expect(data).not.toHaveProperty(privateKey);
  expect(JSON.stringify(data)).not.toMatch(/PBKDF2|parentPin|usageClock:|fixture-private-receipt/);
  return data;
}
