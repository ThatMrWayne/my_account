const { test, expect } = require('./browser.cjs');
const base = { date: '2025-02-01', merchant: '示範店家', item: '示範品項', category: '餐飲', payment: '現金', amount: 60, note: '' };
const rows = [
  ...Array.from({ length: 20 }, () => ({ ...base })),
  { ...base, category: '購物', payment: '信用卡', amount: 300 },
  { ...base, category: '購物', payment: '信用卡', amount: -100 },
  { ...base, category: '  ', payment: '', amount: 100 },
  { ...base, date: '2025-01-15', category: '購物', amount: 2000 },
  { ...base, date: '2025-01-15', amount: 100 }
];
const group = (page, name) => page.locator('#group-list button').filter({ hasText: name });

test('全月統計、退款、未分類及群組分頁保持一致', async ({ page, ledger }) => {
  await ledger.success(rows);
  await expect(page.locator('#chart-total')).toHaveText('$1,600');
  await expect(page.locator('#month-total')).toHaveText('$1,500');
  await expect(page.locator('#stats-period')).toHaveText('2025 年 2 月 · 全月 23 筆');
  await expect(page.locator('#stats-foot')).toBeHidden();
  await expect(group(page, '未分類')).toContainText('6.3%');
  await expect(page.locator('#refund-note')).toContainText('購物 退款 $100');
  await group(page, '餐飲').click();
  await expect(page.locator('#filter-text')).toHaveText('餐飲 · 20 筆 · 淨支出 $1,200');
  await expect(page.locator('#transactions tr')).toHaveCount(15);
  await page.getByRole('button', { name: '下一頁' }).click();
  await expect(page.locator('#transactions tr')).toHaveCount(5);
  await expect(page.locator('#chart-total')).toHaveText('$1,600');
  await expect(page.locator('#month-total')).toHaveText('$1,500');
  await page.getByRole('button', { name: '依付款方式' }).click();
  await expect(page.locator('#stats-foot')).toBeHidden();
  await expect(page.locator('#filter-summary')).toBeHidden();
  await expect(page.locator('#page-info')).toHaveText('第 1 / 2 頁');
  await group(page, '信用卡').click();
  await expect(page.locator('#filter-text')).toHaveText('信用卡 · 2 筆 · 淨支出 $200');
  await expect(page.locator('#transactions tr')).toHaveCount(2);
  await page.getByRole('button', { name: '清除篩選' }).click();
  await expect(page.locator('#transactions tr')).toHaveCount(15);
});

test('圓餅圖滑鼠、鍵盤與點選顯示正確提示', async ({ page, ledger }, testInfo) => {
  await ledger.success(rows);
  const target = page.locator('#donut').getByRole('button', { name: /^餐飲 / });
  await target.focus();
  await expect(page.getByRole('tooltip')).toHaveText('餐飲75.0% ($1200)');
  await target.press('Escape');
  await expect(page.getByRole('tooltip')).toBeHidden();
  // The ring's hollow center is not part of the hit area; choose a point on its right edge.
  const box = await page.locator('#donut').boundingBox();
  await page.mouse.move(box.x + box.width * 0.92, box.y + box.height * 0.5);
  await expect(page.getByRole('tooltip')).toHaveText('餐飲75.0% ($1200)');
  await page.mouse.click(box.x + box.width * 0.92, box.y + box.height * 0.5);
  await expect(target).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#filter-text')).toContainText('餐飲 · 20 筆');
  await page.screenshot({ path: testInfo.outputPath('statistics.png'), fullPage: true });
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await expect(page.getByRole('tooltip')).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);
});

test('月份與日期切換重設篩選，配色不隨排名改變', async ({ page, ledger }) => {
  await ledger.success(rows);
  const target = page.locator('#donut').getByRole('button', { name: /^餐飲 / });
  const color = await target.getAttribute('fill');
  await group(page, '餐飲').click();
  await page.getByLabel('選擇月份').selectOption('2025-01');
  await expect(page.locator('#filter-summary')).toBeHidden();
  await expect(target).toHaveAttribute('fill', color);
  await expect(page.locator('#chart-total')).toHaveText('$2,100');
  await group(page, '餐飲').click();
  await page.getByRole('radio', { name: '依日期' }).check();
  await expect(page.locator('#stats')).toBeHidden();
  await expect(page.locator('#filter-summary')).toBeHidden();
  await page.getByRole('radio', { name: '依月份' }).check();
  await expect(page.locator('#chart-total')).toHaveText('$2,100');
});

test('重新整理保留群組並更新統計，空資料及全退款不畫負數扇形', async ({ page, ledger }) => {
  await ledger.success(rows);
  await group(page, '餐飲').click();
  await page.getByRole('button', { name: '重新整理' }).click();
  await ledger.success([{ ...base, amount: -300 }]);
  await expect(page.locator('#chart-total')).toHaveText('$0');
  await expect(page.locator('#month-total')).toHaveText('-$300');
  await expect(page.locator('#stats-foot')).toBeVisible();
  await expect(page.locator('#donut path')).toHaveCount(0);
  await expect(page.locator('#filter-text')).toHaveText('餐飲 · 1 筆 · 淨支出 -$300');
  await expect(page.locator('#refund-note')).toContainText('餐飲 退款 $300');
  await page.getByRole('button', { name: '重新整理' }).click();
  await ledger.success([]);
  await expect(page.locator('#chart-total')).toHaveText('$0');
  await expect(page.locator('#transactions tr')).toHaveCount(0);
  await expect(page.locator('#donut path')).toHaveCount(0);
});

test('長名稱以文字顯示，提示不超出手機寬度', async ({ page, ledger }) => {
  const name = '<img src=x onerror=alert(1)>' + '超長分類名稱'.repeat(8);
  await ledger.success([{ ...base, category: name }]);
  await expect(page.locator('#group-list img')).toHaveCount(0);
  await page.locator('#donut [role=button]').focus();
  await expect(page.getByRole('tooltip')).toContainText(name);
  const box = await page.getByRole('tooltip').boundingBox();
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize().width);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);
});

test('窄螢幕可查看數字分類及付款方式，提示不遮住切換按鈕', async ({ page, ledger }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await ledger.success([{ ...base, category: 123, payment: 456, amount: 1234567.89 }]);
  await expect(page.locator('.group-name')).toHaveText('123');
  const slice = page.locator('#donut .slice');
  await slice.focus();
  await slice.press('Enter');
  await expect(page.locator('#filter-text')).toContainText('123 · 1 筆');
  const tip = await page.getByRole('tooltip').boundingBox();
  const tabs = await page.locator('.stat-tabs').boundingBox();
  expect(tip.y).toBeGreaterThanOrEqual(tabs.y + tabs.height);
  await page.locator('#by-payment').click();
  await expect(page.locator('.group-name')).toHaveText('456');
  await expect(page.locator('#chart-total')).toHaveText('$1,234,567.89');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});
